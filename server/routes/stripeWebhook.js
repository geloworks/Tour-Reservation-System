const express = require("express");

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
                  ? "Refunded"
                  : refundStatus === "failed"
                    ? "Paid"
                    : "Refund pending",
              ...(refundStatus === "succeeded"
                ? { refundedAt: admin.firestore.FieldValue.serverTimestamp() }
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
      const metadata = paymentIntent.metadata || {};
      const guests = Number(metadata.guests);
      const currency = String(paymentIntent.currency || "").toLowerCase();
      if (
        paymentIntent.status !== "succeeded" ||
        currency !== "php" ||
        !metadata.userId ||
        !metadata.tourId ||
        !Number.isInteger(guests) ||
        guests < 1 ||
        guests > 20
      ) {
        console.error("Stripe payment intent has invalid booking metadata.", {
          paymentIntentId: paymentIntent.id,
        });
        return response.status(400).send("Invalid payment metadata.");
      }

      try {
        const bookingReference = db
          .collection("bookings")
          .doc(paymentIntent.id);
        await db.runTransaction(async (transaction) => {
          const bookingSnapshot = await transaction.get(bookingReference);
          if (bookingSnapshot.exists) return;

          transaction.create(bookingReference, {
            userId: metadata.userId,
            customerName: metadata.customerName || "Customer",
            customerEmail: metadata.customerEmail || "",
            tourId: metadata.tourId,
            packageId: metadata.tourId,
            tourName: metadata.tourName || "Tour package",
            place: metadata.place || "",
            tourDate: metadata.tourDate || "",
            guests,
            amount: paymentIntent.amount_received / 100,
            notes: metadata.notes || "",
            status: "Pending",
            paymentStatus: "Paid",
            paymentProvider: "stripe",
            paymentIntentId: paymentIntent.id,
            paidAt: admin.firestore.FieldValue.serverTimestamp(),
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        });
        return response.json({ received: true });
      } catch (error) {
        console.error("Unable to record paid booking:", error);
        return response.status(500).send("Unable to record paid booking.");
      }
    },
  );

  return router;
}

module.exports = createStripeWebhookRouter;
