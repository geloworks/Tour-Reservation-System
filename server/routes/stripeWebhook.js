const express = require("express");
const recordPaidBooking = require("../services/recordPaidBooking");
const refundOverCapacityPayment = require("../services/refundOverCapacityPayment");

function createStripeWebhookRouter({ admin, db, stripe }) {
  const router = express.Router();

  router.post(
    "/api/stripe-webhook",
    express.raw({ type: "application/json" }),
    async (request, response) => {
      if (!process.env.STRIPE_WEBHOOK_SECRET) {
        return response.status(503).send("Webhook secret is not configured.");
      }

      let event;
      try {
        event = stripe.webhooks.constructEvent(
          request.body,
          request.headers["stripe-signature"],
          process.env.STRIPE_WEBHOOK_SECRET,
        );
      } catch (error) {
        console.error("Invalid Stripe webhook signature:", error.message);
        return response.status(400).send("Invalid webhook signature.");
      }

      if (
        ["refund.created", "refund.updated", "refund.failed"].includes(
          event.type,
        )
      ) {
        const refund = event.data.object;
        const paymentIntentId =
          typeof refund.payment_intent === "string"
            ? refund.payment_intent
            : refund.payment_intent?.id;
        if (!paymentIntentId) return response.json({ received: true });

        try {
          const matchingBookings = await db
            .collection("bookings")
            .where("paymentIntentId", "==", paymentIntentId)
            .limit(1)
            .get();
          if (!matchingBookings.empty) {
            const bookingDocument = matchingBookings.docs[0];
            const refundStatus = String(refund.status || "pending");
            const booking = bookingDocument.data();
            await bookingDocument.ref.update({
              refundId: refund.id,
              refundStatus,
              paymentStatus:
                refundStatus === "succeeded"
                  ? Number(refund.amount || 0) < Number(booking.amount || 0) * 100
                    ? "Partially refunded"
                    : "Refunded"
                  : refundStatus === "failed"
                    ? "Paid"
                    : "Refund pending",
              ...(refundStatus === "succeeded"
                ? {
                    refundedAt: admin.firestore.FieldValue.serverTimestamp(),
                    refundedAmount: Number(refund.amount || 0) / 100,
                  }
                : {}),
              ...(refundStatus === "failed" &&
              booking.bookingStatusBeforeCancellation
                ? { status: booking.bookingStatusBeforeCancellation }
                : {}),
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          }
          return response.json({ received: true });
        } catch (error) {
          console.error("Unable to update booking refund status:", error);
          return response.status(500).send("Unable to update refund status.");
        }
      }

      if (event.type !== "payment_intent.succeeded") {
        return response.json({ received: true });
      }

      const paymentIntent = event.data.object;
      try {
        await recordPaidBooking({ admin, db, paymentIntent });
        return response.json({ received: true });
      } catch (error) {
        if (error.code === "BOOKING_CAPACITY_EXCEEDED") {
          try {
            await refundOverCapacityPayment(stripe, paymentIntent);
            return response.json({ received: true, refunded: true });
          } catch (refundError) {
            console.error(
              "Unable to refund over-capacity payment:",
              refundError,
            );
            return response
              .status(500)
              .send("Unable to refund over-capacity payment.");
          }
        }
        console.error("Unable to record paid booking:", error);
        return response
          .status(error.code === "INVALID_PAYMENT_BOOKING" ? 400 : 500)
          .send("Unable to record paid booking.");
      }
    },
  );

  return router;
}

module.exports = createStripeWebhookRouter;
