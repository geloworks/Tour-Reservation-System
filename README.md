# Elsewhere

Elsewhere is a responsive tour and travel booking platform. Travelers browse published packages, filter and locate departures on a map, compare itineraries and prices, submit bookings, complete Stripe payments, and manage cancellations or modifications. Tour operators manage assigned packages and departures. Administrators oversee users, applications, packages, bookings, refunds, reviews, and system activity.

The application uses React and Vite, Firebase Authentication and Cloud Firestore, Leaflet and OpenStreetMap, Stripe, and a separate Express API for privileged operations.

## Technology stack

- React 19 and React Router 7
- Vite 8 and Tailwind CSS 4
- Firebase Authentication and Cloud Firestore
- Express 5 with Firebase Admin
- Stripe Payment Element, PaymentIntents, Refunds, and webhooks
- Leaflet 1.9 and React Leaflet 5
- OpenTripMap place search
- Nominatim reverse geocoding for package map selection
- jsPDF ticket generation
- MUI icons and Emotion
- OxcLinter for frontend and backend linting

For system design, runtime boundaries, data collections, and payment trust boundaries, see [ARCHITECTURE.md](./ARCHITECTURE.md).

For the visual system, typography, palette, and component patterns, see [DESIGN.md](./DESIGN.md).

## Features

- Customer tour discovery with destination, date, category, and price filters
- Interactive Leaflet map with Philippines bounds and OpenStreetMap tiles
- Package details with gallery, itinerary, meeting point, policies, inclusions, exclusions, and reviews
- Tour capacity display and capacity-aware reservations
- Stripe Payment Element checkout
- Customer booking history, notifications, and modification requests
- Operator package management with map-based destination selection
- Departure scheduling, status updates, and customer lists
- Customer lists for active and completed departures
- Admin management for packages, users, operators, booking requests, and refunds
- Staff earnings and booking reports
- Operator application submission and administrator review
- Recent activity logging for authentication, profile, booking, package, review, refund, and administrative actions
- Printable and downloadable booking tickets
- Public About, Booking Guide, Cancellation Policy, and contact pages

## Repository structure

- `src/App.jsx` configures the application shell and routes
- `src/main.jsx` bootstraps the React application
- `src/pages/` contains customer, staff, admin, and authentication screens
- `src/components/` contains shared and role-specific interface components
- `src/services/` contains Firebase, OpenTripMap, Stripe, and domain services
- `src/utils/` contains shared formatting and booking helpers
- `server/` contains the Express API, Firebase Admin setup, and Stripe flows
- `DESIGN.md` defines the visual direction, palette, typography, and component patterns
- `ARCHITECTURE.md` describes system design and payment trust boundaries

## Requirements

- Node.js `^20.19.0` or `>=22.12.0` (required by Vite 8)
- npm
- A Firebase project with Authentication and Cloud Firestore enabled
- Stripe test-mode API keys for local payment testing
- Firebase service-account credentials for the Express server
- Stripe CLI for local webhook testing
- An OpenTripMap API key for place search in package management

## Environment setup

Create a root `.env.local` based on `.env.example`:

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

`VITE_OPENTRIPMAP_API_KEY` is used for place search. The Firebase values configure the client SDK. `VITE_STRIPE_PUBLISHABLE_KEY` is used by Stripe.js and Elements. Leave `VITE_STRIPE_SERVER_URL` empty during local development; in production, set it to the deployed Express API base URL.

The tour operator application accepts images for valid IDs and business permits. Images are compressed in the browser and saved as small inline attachments; the original image can be up to 5 MB.

Create `server/.env` for local backend development:

```env
STRIPE_SECRET_KEY=sk_test_your-secret-key
STRIPE_WEBHOOK_SECRET=whsec_your-webhook-signing-secret
FIREBASE_SERVICE_ACCOUNT_PATH=C:\path\to\service-account.json
FRONTEND_URL=http://localhost:5173
PORT=4242
```

The server can load Firebase service-account credentials from `FIREBASE_SERVICE_ACCOUNT_PATH`, `FIREBASE_SERVICE_ACCOUNT_BASE64`, or `FIREBASE_SERVICE_ACCOUNT_JSON`. For local use, prefer a service-account file stored outside the repository. Configure the base64 or JSON form only in a secure server environment when appropriate.

Never expose `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, or Firebase service-account credentials to the browser or commit them to source control. `.env.local` and `server/.env` are ignored by Git. The `VITE_` prefix makes values available to frontend code; only use it for public client configuration.
Do not store administrator or operator passwords in this README or other version-controlled files. Create and manage those accounts in Firebase Authentication and share credentials through a secure channel.

## Local account setup

Create separate Firebase Authentication accounts for local testing. Use the appropriate Firebase custom claim or `users/{uid}.role` value for administrator or tour-operator access. Keep passwords, private keys, and service-account data out of the repository.

## Main routes

### Customer

- `/` - Homepage and featured departures
- `/trips` - Search, filter, list, and map tour departures
- `/tour/:tourId` - Tour details, itinerary, reviews, and booking summary
- `/bookings` - Booking history and cancellations
- `/notifications` - Booking and application notifications
- `/profile` - Customer profile settings
- `/operator-application` - Tour operator application
- `/payment` - Stripe checkout
- `/about` - About Elsewhere and the booking guide
- `/cancellation-policy` - Cancellation and refund information

### Workspaces

- `/admin/*` - Administrator workspace
- `/staff/*` - Tour operator workspace


## Local development

Install and start the frontend from the repository root:

```powershell
npm install
npm run dev
```

In a second terminal, install and start the Express API:

```powershell
cd server
npm install
npm start
```

The frontend is available at `http://localhost:5173`; the API defaults to `http://localhost:4242`. Vite proxies `/api` requests to the local API, so the browser can use the frontend origin. Forward port `5173` for browser access; the API port does not need to be publicly forwarded.
Run `npm start` from the `server` directory, not the repository root. The root package starts the frontend with `npm run dev` and does not define an `npm start` script. Use `npm run dev` in `server` instead of `npm start` if you want Node's watch mode.

The API requires valid Stripe keys and Firebase Admin service-account credentials in `server/.env` before it can start. Keep the service-account file outside the repository. When the API is running, visit `http://localhost:4242/`; it should return a JSON status response.

If Vite reports that a forwarded host is not allowed, allow only that specific hostname in Vite's `server.allowedHosts` configuration rather than allowing every host.

## Operator workflow

- Create and manage tour packages in **My Packages**.
- Schedule package departures and update their statuses in **Departures**.
- Use **View customers** on a departure to see its eligible customer bookings. Completed departures remain in the archive and retain their customer lists.
- Handle new booking requests and modification requests in their respective sections.
- Approving a reschedule updates the package schedule; it does not automatically cancel or refund existing bookings.

There is no separate **Pending Tours** page. Booking and departure management are available in the sections above.

## Stripe webhook testing

Sign in to the Stripe CLI and forward the events used by the application to the local API:

```powershell
stripe login
stripe listen --events payment_intent.succeeded,refund.created,refund.updated,refund.failed --forward-to localhost:4242/api/stripe-webhook
```

Copy the signing secret printed by the CLI into `STRIPE_WEBHOOK_SECRET` in `server/.env`, restart the API, and keep the listener running while testing payments. Use Stripe test card numbers during local development. A completed booking is recorded from the verified webhook event, not from a browser redirect.

## Validation

Run the frontend checks from the repository root:

```powershell
npm run lint
npm run build
```

Run the backend linter from the repository root:

```powershell
npm run lint --prefix server
```

## Deployment notes

- Deploy the Vite frontend and Express API separately.
- Set the frontend environment variables in the frontend host and server-only variables in the API host.
- Set `VITE_STRIPE_SERVER_URL` to the deployed API URL and configure `FRONTEND_URL` to the deployed frontend origin.
- Register the HTTPS Stripe webhook endpoint `/api/stripe-webhook` in the Stripe dashboard.
- Keep Firebase service-account credentials and Stripe secret keys exclusively on the server.

## Additional documentation

- [DESIGN.md](./DESIGN.md) documents the visual system and UI components.
- [ARCHITECTURE.md](./ARCHITECTURE.md) documents the system design and payment flow.
