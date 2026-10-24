# Elsewhere

Elsewhere is a tour and travel booking platform for browsing trips, booking reservations, managing customer requests, and handling payments with Stripe. The app uses a React + Vite frontend, Firebase Authentication and Firestore for identity and data, and a separate Express API for secure payment and webhook processing.

## Features

- Customer trip browsing and booking flow
- Secure checkout using Stripe Payment Elements
- Firebase-authenticated staff/admin access
- Booking modification requests from customers
- Admin management for tours, departures, refunds, operators, and users
- Staff earnings and reporting views for paid bookings
- Notification updates for cancellations/restorations

## Repository structure

- `src/App.jsx` sets up the app shell and router
- `src/main.jsx` bootstraps the React app
- `src/pages/` contains customer, staff, admin, and auth screens
- `src/components/` contains shared and role-specific UI
- `src/services/` contains Firebase, OpenTripMap, and payment integrations
- `src/utils/` contains formatters and shared helper logic
- `server/` contains the Express backend and Stripe/Firebase server-side flow
- `ARCHITECTURE.md` contains the broader system design and payment architecture

## Requirements

- Node.js 20+
- npm
- Firebase project with Authentication and Firestore enabled
- Stripe test-mode API keys
- Firebase service-account credentials for the local backend
- Stripe CLI for local webhook testing

## Environment setup

Create a root `.env.local` file based on the example values in `.env.example`:

```env
VITE_OPENTRIPMAP_API_KEY=your-opentripmap-api-key
VITE_STRIPE_PUBLISHABLE_KEY=your-stripe-publishable-key
VITE_STRIPE_SERVER_URL=
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
VITE_FIREBASE_MEASUREMENT_ID=your-measurement-id
```

Create a backend environment file at `server/.env`:

```env
STRIPE_SECRET_KEY=your-stripe-secret-key
STRIPE_WEBHOOK_SECRET=your-stripe-webhook-signing-secret
FIREBASE_SERVICE_ACCOUNT_PATH=/absolute/path/to/service-account.json
FRONTEND_URL=http://localhost:5173
PORT=4242
```

Important:

- Do not commit secret keys or Firebase service-account JSON files.
- Keep the service-account credential outside the repository.
- `.env.local` and `server/.env` are ignored by Git.

## Local development

Install frontend dependencies:

```powershell
npm install
npm run dev
```

In a separate terminal, start the Express server:

```powershell
cd server
npm install
npm start
```

The frontend runs on port `5173` and the Express server runs on port `4242` by
default. During development, Vite proxies `/api` requests to the local Express
server, so the frontend uses its own origin for API requests. This works both
at `http://localhost:5173` and through a forwarded frontend port. Forward port
`5173` for browser access; the API port does not need to be publicly forwarded.

`VITE_STRIPE_SERVER_URL` is for production deployments. Leave it empty for
local development. If Vite reports that the forwarded host is not allowed,
allow that specific forwarded hostname in Vite's `server.allowedHosts`
configuration rather than allowing every host.

## Stripe webhook testing

Use Stripe CLI to forward relevant events to the local backend:

```powershell
stripe login
stripe listen --events payment_intent.succeeded,refund.created,refund.updated,refund.failed --forward-to localhost:4242/api/stripe-webhook
```

Copy the signing secret printed by the CLI into `STRIPE_WEBHOOK_SECRET` in `server/.env`, restart the Express server, and leave the Stripe listener running while testing payments.

Use Stripe test card numbers during local development. The app records completed bookings from the verified webhook, not from trusting a browser redirect.

## Validation

```powershell
npm run lint
npm run build
cd server
npm run lint
```

## Deployment notes

- Deploy the Vite app and Express server separately.
- Configure production environment variables on the server host.
- Register the HTTPS Stripe webhook URL in your Stripe dashboard.
- Keep Firebase Authentication and Firestore as the application data backend.

## Additional documentation

- `ARCHITECTURE.md` documents the payment flow and system design.
