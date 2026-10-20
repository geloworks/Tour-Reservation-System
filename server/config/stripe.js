const Stripe = require("stripe");

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("Missing required environment variable: STRIPE_SECRET_KEY");
}

module.exports = new Stripe(process.env.STRIPE_SECRET_KEY);
