# Tour and Travel Booking System Architecture

## Overview

The application is a React/Vite client backed by Firebase Authentication and
Firestore. A separate Express service handles privileged Stripe operations.
Firebase Cloud Functions are not part of this deployment design.

```mermaid
flowchart LR
    Browser[Customer, staff, admin browser]
    React[React + Vite]
    Auth[Firebase Authentication]
    Firestore[(Cloud Firestore)]
    Express[Express API server]
    Stripe[Stripe]

    Browser --> React
    React <--> Auth
    React <--> Firestore
    React -->|Firebase ID token + tour/guest details| Express
    Express -->|Verify token and read tour price| Auth
    Express -->|Reserve capacity and record paid booking| Firestore
    Express -->|Create PaymentIntent| Stripe
    Stripe -->|PaymentIntent client secret| React
    Stripe -->|Signed payment_intent.succeeded event| Express
```

## Repository layout

```text
src/
  app/                 Application shell and React Router route definitions
  main.jsx             Browser entry point
  pages/
    customer/          Customer tours, bookings, and payment
    admin/             Admin dashboard and section pages
    staff/             Staff page
    AuthAction.jsx     Firebase email/action route
  components/
    common/            Shared UI, including the admin/staff workspace header
    admin/             Admin UI
    customer/          Customer UI
    staff/             Staff UI
  services/
    firebase/          Firebase client, config, auth/activity helpers
    admin/              Admin domain actions
    places/            OpenTripMap client
    media/             Wikimedia Commons client
  utils/               Shared formatting/validation helpers
  assets/              Bundled images
server/
  config/              Firebase Admin and Stripe SDK initialization
  middleware/          Firebase ID-token verification
  routes/              Payment, webhook, operator, and admin routes
  services/             Booking capacity and paid-booking services
  index.js             Express app setup and listener
```

### Frontend loading

- `src/App.jsx` lazy-loads route pages so admin, staff, and payment code is
  not bundled into the customer page.
- Admin and staff pages share `src/components/common/WorkspaceHeader.jsx`;
  workspace-specific labels and initials remain configured by each page.
- Admin section pages are composed in `src/pages/admin/AdminPage.jsx`;
  Firestore subscriptions and admin mutations are separated into the admin
  page data hook and `src/services/admin/`.
- `src/main.jsx` mounts the app inside `BrowserRouter`; internal navigation
  uses React Router so page changes do not reload the application.
- Build output separates React and Firebase into stable vendor chunks for
  browser caching. Customer-facing hero and logo assets are kept at display
  size and resolution where practical.

## Responsibilities and trust boundaries

### React client

- Renders customer, staff, and admin pages.
- Uses Firebase client SDK for authentication and Firestore operations allowed
  by Firestore Security Rules.
- Stores the in-progress booking draft in `sessionStorage`. The draft is
  temporary UI state and is not trusted for the final price or payment status.
- Customers can submit a free-text modification request for a paid booking.
  The assigned operator can approve or decline it from the staff workspace;
  reviewing the request does not automatically change booking or payment data.
- Operators can view revenue charts and per-package booking and traveler
  totals. The report includes only confirmed, paid bookings for their own
  packages and does not represent commissions or payout adjustments.
- Admin departure cancellations and restorations write a notice to each
  affected active booking. Customer notifications and the unread badge use
  that notice; booking status and payment/refund data are not changed.
- Uses Stripe Elements to collect payment details directly through Stripe.
- Sends the Firebase ID token to the Express service for payment setup.

### Express service

- Verifies Firebase ID tokens with Firebase Admin.
- Reads tour price and details from Firestore; it does not trust a client amount.
- Creates Stripe PaymentIntents and returns the client secret to the customer.
- Reserves guest capacity transactionally for 30 minutes before creating a
  PaymentIntent, then checks capacity again before recording a paid booking.
  If a payment succeeds after capacity has been consumed, it issues an
  idempotent full refund.
- Verifies operator ownership on server-side tour edit, schedule, and delete
  requests. Operators may only mutate packages they created or that are
  assigned to their account.
- Validates Stripe webhook signatures using `STRIPE_WEBHOOK_SECRET`.
- Creates a Firestore booking only after a verified
  `payment_intent.succeeded` event.
- Uses the PaymentIntent ID as the Firestore booking document ID and a
  transaction to make webhook retries idempotent.

### Firebase

- Authentication identifies customers and staff/admin users.
- Firestore stores users, tour packages, reviews, and bookings.
- The server uses a Firebase service-account credential. This credential has
  privileged access and must remain server-side.
- Spark Firebase hosting remains usable for Auth and Firestore; the Express
  server is hosted separately.

### Stripe

- The browser uses the publishable key (`pk_test_...`) with Stripe.js.
- The Express server uses the secret key (`sk_test_...`) to create
  PaymentIntents.
- Stripe CLI forwards webhook events to the local server during development.
- The webhook signing key (`whsec_...`) verifies that requests originate from
  Stripe.

## Embedded payment flow

```mermaid
sequenceDiagram
    actor Customer
    participant React as React payment page
    participant Auth as Firebase Auth
    participant API as Express API
    participant DB as Firestore
    participant Stripe

    Customer->>React: Select tour and guest count
    React->>Auth: Get Firebase ID token
    React->>API: POST /api/create-payment-intent
    API->>Auth: Verify ID token
    API->>DB: Read authoritative tour price
    API->>Stripe: Create PaymentIntent
    Stripe-->>API: Return client secret
    API-->>React: Return client secret
    React->>Stripe: Render Payment Element and confirm
    Stripe->>API: payment_intent.succeeded webhook
    API->>Stripe: Verify webhook signature
    API->>DB: Create paid booking idempotently
    React->>DB: Observe customer booking collection
```

## API endpoints

| Method | Path | Responsibility |
| --- | --- | --- |
| `GET` | `/` | Server health check |
| `POST` | `/api/create-payment-intent` | Verify user, load price, create PaymentIntent |
| `POST` | `/api/confirm-payment` | Verify a signed-in user's successful PaymentIntent and record the booking |
| `POST` | `/api/stripe-webhook` | Verify Stripe event and create paid booking |
| `PATCH` | `/api/operator/tours/:tourId` | Edit an owned package or change its departure date |
| `DELETE` | `/api/operator/tours/:tourId` | Delete an owned package with no booking history |

## Local development

Run the frontend from the repository root:

```powershell
npm run dev
```

Run the API in another terminal:

```powershell
cd server
npm start
```

For webhook testing:

```powershell
stripe listen --events payment_intent.succeeded --forward-to localhost:4242/api/stripe-webhook
```

Put the CLI-generated signing secret into `server/.env` and restart the API.
Keep the Stripe CLI process running for as long as local webhook testing is
needed.

## Environment and secrets

Frontend `.env.local` contains browser-safe settings:

```env
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
VITE_STRIPE_SERVER_URL=
```

In development, the Vite server proxies `/api` requests to the local Express
server on port `4242`. The frontend therefore uses its own origin for API
requests, working both on localhost and through a forwarded frontend port.
Set `VITE_STRIPE_SERVER_URL` to the deployed API origin only for production.

Server `server/.env` contains server-only credentials:

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
FIREBASE_SERVICE_ACCOUNT_PATH=C:\private\path\service-account.json
FRONTEND_URL=http://localhost:5173
PORT=4242
```

Never commit environment files or the Firebase service-account JSON. For
production, store credentials in the server host's environment/secrets system;
the local Windows file path is not valid on a hosted server.

## Deployment

Deploy the Vite frontend and Express server separately. Set the frontend's
`VITE_STRIPE_SERVER_URL` and the server's `FRONTEND_URL` to their deployed
origins. Configure a Stripe HTTPS webhook endpoint at
`/api/stripe-webhook` and store its signing secret on the server host.

Payment status and booking approval are distinct: a verified payment is stored
as `paymentStatus: "Paid"`, while booking `status` remains `"Pending"` for staff
review. The client confirms successful payments with the API; the webhook also
records them idempotently as a fallback.

The repository does not contain a Firebase project configuration or
Firestore Security Rules. Operator mutations made through the application now
go through ownership-checked server routes, but direct Firestore SDK writes
remain governed by the rules deployed in the Firebase project. Those rules
must also restrict `tourPackages` updates and deletes to administrators or the
package's `createdBy`/`assignedOperatorId`; the server routes do not replace
that database-level protection.
