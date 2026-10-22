# Elsewhere - Tour and Travel Booking System Architecture

A React and Vite tour-booking application with Firebase Authentication and
Firestore, plus an Express server for Stripe payments.

## Project layout

- `src/App.jsx` contains the application shell and React Router route definitions.
- `src/main.jsx` is the browser entry point and mounts the app shell.
- `src/pages/` contains customer, admin, staff, and authentication pages grouped
  by audience.
- Customers can request booking modifications from their booking history;
  operators review those requests in the staff workspace.
- When an administrator cancels or restores a departure, affected customers
  receive a notice in their notifications page and unread notification badge.
  This notice does not automatically change booking status or issue refunds.
- Operators can review revenue trends and all-time booking/traveler totals
  for their own confirmed, paid bookings under **Earnings & Reports**.
- `src/components/common/` contains shared UI; `admin/`, `customer/`, and
  `staff/` contain role-specific components.
- `src/services/firebase/` initializes the browser Firebase SDK and contains
  auth/activity helpers.
- `src/services/` contains browser-side integrations such as OpenTripMap and
  Wikimedia Commons.
- `server/` contains the Express API. It verifies Firebase ID tokens, reads
  package prices from Firestore, creates Stripe PaymentIntents, and processes
  Stripe payment webhooks.
- `ARCHITECTURE.md` documents the system structure and payment data flow.

## Requirements

- Node.js 20 or later
- npm
- A Firebase project configured for Authentication and Firestore
- Stripe test-mode API keys for local payment testing
- A Firebase service-account JSON file for the local Express server
- Stripe CLI for local webhook forwarding

## Environment configuration

Copy `.env.example` to `.env.local` in the project root and provide the
frontend values:

```env
VITE_OPENTRIPMAP_API_KEY=
VITE_STRIPE_PUBLISHABLE_KEY=
VITE_STRIPE_SERVER_URL=http://localhost:4242
```

Create `server/.env` for server-only values:

```env
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
FIREBASE_SERVICE_ACCOUNT_PATH=
FRONTEND_URL=http://localhost:5173
PORT=4242
```

Never put Stripe secret keys or Firebase service-account credentials in the
frontend, commit them, or share them. Keep the service-account JSON outside the
repository. `.env.local` and `server/.env` are ignored by Git.

## Local development

Install frontend dependencies from the repository root:

```powershell
npm install
npm run dev
```

In a separate terminal, install and start the Express server:

```powershell
cd server
npm install
npm start
```

For Stripe webhook testing, authenticate the Stripe CLI and forward successful
PaymentIntent and refund events to the local server. Refund events keep admin
refund statuses synchronized if Stripe reports a delayed or failed refund:

```powershell
stripe login
stripe listen --events payment_intent.succeeded,refund.created,refund.updated,refund.failed --forward-to localhost:4242/api/stripe-webhook
```

Copy the signing secret printed by the CLI into `STRIPE_WEBHOOK_SECRET` in
`server/.env`, restart the server, and keep the CLI forwarding process running.

Use Stripe's documented test card numbers while in test mode. A successful
payment is written to Firestore by the verified webhook, not by trusting a
browser redirect.

## Validation

```powershell
npm run lint
npm run build
cd server
npm run lint
```

The frontend uses Oxlint. The Express server has its own Oxlint script.

## Deployment

Deploy the Vite frontend and Express server separately. Configure the
production frontend URL and secrets through the server host's environment
settings, and register its HTTPS webhook URL in Stripe. Firebase Authentication
and Firestore remain the application's data backend.
