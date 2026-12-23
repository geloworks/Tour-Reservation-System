# Elsewhere Architecture

This document describes the current Elsewhere application, its runtime boundaries, and the main booking, payment, and administration flows.

## System overview

Elsewhere is a client-server tour booking application:

- A React/Vite single-page application provides customer, tour operator, and administrator experiences.
- Firebase Authentication verifies identities and Firebase Cloud Firestore stores application data.
- An Express API performs privileged operations with Firebase Admin and Stripe.
- Stripe handles hosted checkout and sends signed webhook events for payment and refund state changes.
- OpenTripMap provides place and meeting-point search data in package management flows.
- Leaflet and React Leaflet provide customer, admin, and package-location map views using OpenStreetMap tiles.
- Nominatim reverse geocoding converts a selected map pin into place and country fields.

```text
Browser (React/Vite)
  |-- Firebase Auth
  |-- Firestore reads/writes
  |-- Stripe.js / Stripe Elements
  |-- Leaflet / OpenStreetMap
  `-- HTTP + Firebase ID bearer token --> Express API
                                            |-- Firebase Admin
                                            |-- Firestore
                                            `-- Stripe
                                                   |
                                                   `-- signed webhooks --> Express API
```

For local development, Vite proxies `/api` to `http://127.0.0.1:4242`. In deployed environments, `VITE_STRIPE_SERVER_URL` points the browser to the public Express API, and `FRONTEND_URL` configures the API CORS allowlist.

## Frontend

The frontend entry point is [src/main.jsx](./src/main.jsx). [src/App.jsx](./src/App.jsx) creates the application router and resolves Firebase authentication state, account roles, email verification, account suspension, and profile changes.

The UI is organized by responsibility:

- `src/pages/` contains customer, staff/operator, administrator, and authentication-action pages.
- `src/components/` contains shared UI and role-specific dashboards.
- `src/services/firebase/` contains Firebase initialization and direct Firestore/authentication operations.
- `src/services/stripePayments.js` communicates with privileged payment, review, and voting endpoints.
- `src/services/places/opentripmap.js` integrates place search.
- `src/components/customer/AllTrips.jsx` combines list and Philippines-bounded map views.
- `src/components/admin/AdminPackageWizard.jsx` and the shared operator wizard use place search and map pin selection.
- `src/utils/` contains booking, pricing, formatting, itinerary, notification, and cancellation helpers.

Routing uses lazy-loaded pages. Administrative and staff routes require the corresponding authenticated role; unauthorized users are redirected to the customer area.

### Roles

| Role | Primary responsibilities |
| --- | --- |
| Customer | Browse tours, book departures, pay, review trips, modify requests, and manage profile |
| Tour operator / staff | Manage assigned packages, departures, customers, and modification requests |
| Admin | Manage users, operators, packages, bookings, refunds, cancellations, reviews, categories, and reports |

The browser checks Firebase custom claims and the `users/{uid}` profile document. The API independently checks ID tokens and server-side role data before allowing privileged operations.

## Backend

The Express application starts in [server/index.js](./server/index.js). It loads environment configuration, initializes Firebase Admin, enables CORS, mounts the Stripe webhook with raw request data, and registers authenticated API routers.

Backend modules:

- `config/firebase.js` initializes Firebase Admin from a service-account file, base64 value, or JSON environment value.
- `config/stripe.js` initializes the Stripe SDK.
- `middleware/verifyFirebaseUser.js` verifies Firebase bearer ID tokens.
- `routes/payment.js` creates and confirms payment flows and review/voting operations.
- `routes/stripeWebhook.js` validates Stripe signatures and reconciles payment/refund events.
- `routes/operatorApplications.js` manages operator applications and approvals.
- `routes/operatorTours.js` manages operator package and departure operations.
- `routes/adminOperations.js` performs administrator user, booking, refund, and package operations.
- `routes/bookingModifications.js` processes operator decisions on reschedule requests.
- `services/` contains capacity, booking, notification, modification, and refund domain logic.

Protected endpoints require `Authorization: Bearer <Firebase-ID-token>`. Operator and admin routers perform an additional role check instead of trusting the client alone.

## Firestore data model

The main application collections are:

| Collection | Purpose |
| --- | --- |
| `users` | User profile, role, status, and account details |
| `tourPackages` | Tour package details, pricing, itinerary, capacity, and operator assignment |
| `bookings` | Customer booking, payment, status, cancellation, refund, and notification state |
| `bookingReservations` | Capacity reservations associated with a payment attempt |
| `bookingCapacityLocks` | Departure/package capacity lock state |
| `operatorApplications` | Tour operator application and review status |
| `reviews` | Submitted booking reviews and rating aggregates |
| `helpfulVotes` / `notHelpfulVotes` | Per-user review vote subcollections |
| `activities` | Authentication, profile, package, booking, review, refund, operator, and administrative audit records |
| `contactMessages` | Messages submitted through the footer contact form |
| `reviewReports` | Customer reports for reviews awaiting moderator action |
| Nested fields on `bookings` and `users` | Notification history, modification notices, and departure notices |

Booking and package fields are used in their existing, backward-compatible forms. Some package references use `packageId` and others use `tourId`; the backend and capacity services account for both forms.

Transactions, batched writes, and capacity locks are used where concurrent updates can affect capacity or refund state.

## Booking and payment flow

1. The browser loads package and departure data from Firestore.
2. The customer starts checkout. The API creates a Stripe PaymentIntent with the signed-in UID and booking metadata.
3. Stripe.js confirms the payment in the browser.
4. The browser calls `/api/confirm-payment` with the PaymentIntent ID and Firebase ID token.
5. The API retrieves the PaymentIntent from Stripe, verifies it belongs to the signed-in UID, and validates status.
6. The booking service reserves capacity and writes an idempotent booking record.
7. The Stripe webhook independently reconciles `payment_intent.succeeded` and refund events.

The webhook is a reconciliation mechanism, not merely a redirect handler. Capacity checks and booking writes protect against duplicate or over-capacity confirmations.

If a payment is rejected due to duplicate active booking or exhausted capacity, the API attempts to refund the rejected payment and returns a conflict response.

## Refund and cancellation flow

Refund decisions are initiated through operator or administrator privileged endpoints. The backend:

1. Loads the booking and computes eligible refund amounts.
2. Calls Stripe Refund APIs with booking metadata.
3. Records pending refund state and notification history in Firestore.
4. Processes Stripe `refund.created`, `refund.updated`, and `refund.failed` webhook events.
5. Updates aggregate status to `Refund pending`, `Refunded`, `Partially refunded`, `Paid`, or a restoreable pre-cancellation status.

Modification balances and modification refunds follow similar metadata-based reconciliation.

## Package and departure management

Tour operators manage packages assigned to them through `/api/operator/tours`. The server verifies package ownership or assignment before edits. Operators can:

- Submit package changes
- Schedule and update departures
- Mark departures complete
- View eligible customers
- Review booking reschedules

Completing a departure updates active bookings and appends completion notifications. A reschedule approval updates the package schedule and must not be assumed to cancel or refund existing bookings.

Package creation uses a five-step wizard for package details, itinerary, policies, pricing, and images.

The destination step supports two coordinate sources:

1. OpenTripMap place search, with matching place IDs and coordinates.
2. A Leaflet map pin inside the Philippines viewport, followed by Nominatim reverse geocoding.

The selected place is written into `place`, `placeName`, `country`, `placeId`, `latitude`, `longitude`, `lat`, and `lng` package fields.

Explore Trips and the administrator package workspace use the same Leaflet/OpenStreetMap stack and Philippines bounds.

## Activity and audit flow

The `activities` collection records meaningful actions from customers, operators, and administrators.

Frontend and server activity writers cover:

- Account creation, login, logout, password change, and profile update
- Booking checkout start and cancellation
- Payment booking creation
- Cancellation and modification requests
- Tour package creation and updates
- Departure scheduling and status changes
- Operator application submission and decisions
- Review submission and helpful/not-helpful votes
- Review reports and moderation
- Contact messages
- User, category, refund, and package administration actions

The admin dashboard listens to the `activities` collection and displays the newest entries in reverse chronological order.

## Security boundaries

- Never expose Firebase service-account credentials or Stripe secret keys to the browser.
- Keep `.env.local` and `server/.env` out of source control.
- Stripe webhook signatures must be validated with `STRIPE_WEBHOOK_SECRET`.
- Firebase ID tokens must be verified for protected API calls.
- Admin and operator roles must be checked by the API, not only by React route state.
- CORS should allow the deployed frontend origin and only local development origins while in development.
- Stripe public keys and Firebase client configuration are browser-safe public configuration; Stripe and Firebase Admin secrets remain server-only.

## Deployment topology

Deploy the Vite frontend and Express API as separate services:

1. Build the frontend with `npm run build`.
2. Configure Firebase and Stripe public variables on the frontend host.
3. Configure `VITE_STRIPE_SERVER_URL` with the public HTTPS API origin.
4. Configure Firebase Admin and Stripe secrets on the API host.
5. Set `FRONTEND_URL` to the exact frontend origin.
6. Register `/api/stripe-webhook` in Stripe as an HTTPS endpoint with the required events.

The frontend and API do not share a server process in production; the API must remain reachable by both the browser and Stripe.

## Validation

Run frontend lint/build and server lint from the repository root:

```powershell
npm run lint
npm run build
npm run lint --prefix server
```
