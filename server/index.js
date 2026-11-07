const path = require("path");
const cors = require("cors");
const dotenv = require("dotenv");
const express = require("express");

dotenv.config({ path: path.join(__dirname, ".env") });

const { admin, db } = require("./config/firebase");
const stripe = require("./config/stripe");
const verifyFirebaseUser = require("./middleware/verifyFirebaseUser");
const createPaymentRouter = require("./routes/payment");
const createStripeWebhookRouter = require("./routes/stripeWebhook");
const createOperatorApplicationsRouter = require("./routes/operatorApplications");
const createOperatorToursRouter = require("./routes/operatorTours");
const createAdminOperationsRouter = require("./routes/adminOperations");
const createBookingModificationsRouter = require("./routes/bookingModifications");

const app = express();
const port = process.env.PORT || 4242;
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

const allowedOrigin = (origin, callback) => {
  if (!origin || origin === frontendUrl) {
    callback(null, true);
    return;
  }

  try {
    const requestUrl = new URL(origin);
    const isLocalDevelopment =
      process.env.NODE_ENV !== "production" &&
      ["localhost", "127.0.0.1"].includes(requestUrl.hostname);
    callback(null, isLocalDevelopment);
  } catch (error) {
    callback(error);
  }
};

app.use(cors({ origin: allowedOrigin }));
app.use(createStripeWebhookRouter({ admin, db, stripe }));
app.use(express.json({ limit: "1mb" }));
app.use(
  createPaymentRouter({
    admin,
    db,
    stripe,
    verifyFirebaseUser: verifyFirebaseUser(admin),
  }),
);
app.use(
  createBookingModificationsRouter({
    admin,
    db,
    stripe,
    verifyFirebaseUser: verifyFirebaseUser(admin),
  }),
);
app.use(
  createOperatorApplicationsRouter({
    admin,
    db,
    verifyFirebaseUser: verifyFirebaseUser(admin),
  }),
);
app.use(
  createOperatorToursRouter({
    admin,
    db,
    verifyFirebaseUser: verifyFirebaseUser(admin),
  }),
);
app.use(
  createAdminOperationsRouter({
    admin,
    db,
    stripe,
    verifyFirebaseUser: verifyFirebaseUser(admin),
  }),
);

app.get("/", (request, response) => {
  response.json({
    status: "ok",
    message: "Stripe server is running.",
  });
});

app.use((request, response) => {
  response.status(404).json({
    error: `No route found for ${request.method} ${request.path}.`,
  });
});

app.listen(port, () => {
  console.log(`Stripe server running at http://localhost:${port}`);
});
