const express = require("express");
const recordPaidBooking = require("../services/recordPaidBooking");
const refundRejectedBookingPayment = require("../services/refundRejectedBookingPayment");
const {
  applyModificationPayment,
  finalizeModificationRefund,
} = require("../services/bookingModification");
const {
  appendBookingNotifications,
  createBookingNotificationEvent,
} = require("../services/bookingNotificationHistory");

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
        if (refund.metadata?.type === "booking_modification_refund") {
          try {
            const bookingId = refund.metadata.bookingId;
            if (!bookingId) return response.json({ received: true });
            const bookingReference = db.collection("bookings").doc(bookingId);
            await finalizeModificationRefund({
              admin,
              db,
              bookingReference,
              refund,
            });
            return response.json({ received: true });
          } catch (error) {
            console.error("Unable to finalize modification refund:", error);
            return response.status(500).send("Unable to finalize modification refund.");
          }
        }
        const paymentIntentId =
          typeof refund.payment_intent === "string"
            ? refund.payment_intent
            : refund.payment_intent?.id;
        if (!paymentIntentId) return response.json({ received: true });

        try {
          let bookingReference = refund.metadata?.bookingId
            ? db.collection("bookings").doc(refund.metadata.bookingId)
            : null;
          if (!bookingReference) {
            const matchingBookings = await db
              .collection("bookings")
              .where("paymentIntentId", "==", paymentIntentId)
              .limit(1)
              .get();
            bookingReference = matchingBookings.docs[0]?.ref || null;
          }
          if (bookingReference) {
            const bookingSnapshot = await bookingReference.get();
            if (!bookingSnapshot.exists) return response.json({ received: true });
            const bookingDocument = bookingSnapshot;
            const refundStatus = String(refund.status || "pending");
            const timestamp = admin.firestore.FieldValue.serverTimestamp();
            const historyEvent = createBookingNotificationEvent(admin, {
              eventId: `${refund.id}-${refundStatus}`,
              type: "refund",
              title: refundStatus === "succeeded"
                ? "Refund processed"
                : refundStatus === "failed"
                  ? "Refund failed"
                  : "Refund processing",
              message: refundStatus === "succeeded"
                ? `A refund of PHP ${(Number(refund.amount || 0) / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} for ${bookingDocument.data().tourName || "your tour"} has been successfully processed.`
                : refundStatus === "failed"
                  ? `The refund for ${bookingDocument.data().tourName || "your tour"} could not be processed. Please contact support.`
                  : `Your refund for ${bookingDocument.data().tourName || "your tour"} is being processed.`,
              status: refundStatus,
            });
            await db.runTransaction(async (transaction) => {
              const latestSnapshot = await transaction.get(bookingReference);
              if (!latestSnapshot.exists) return;
              const booking = latestSnapshot.data();
              const existingRefundResult = booking.refundResults?.[refund.id];
              const effectiveRefundStatus =
                ["succeeded", "failed"].includes(existingRefundResult?.status)
                && refundStatus === "pending"
                  ? existingRefundResult.status
                  : refundStatus;
              const refundResults = {
                ...(booking.refundResults || {}),
                [refund.id]: {
                  status: effectiveRefundStatus,
                  amount: Number(refund.amount || 0),
                },
              };
              const refundIds = Array.isArray(booking.refundIds)
                && booking.refundIds.length
                ? booking.refundIds
                : [refund.id];
              const expectedCount = Number(
                booking.refundExpectedCount || refund.metadata?.refundCount || 1,
              );
              const hasAllRefundIds = refundIds.length >= expectedCount;
              const allRefundsSucceeded = hasAllRefundIds
                && refundIds.every(
                  (refundId) => refundResults[refundId]?.status === "succeeded",
                );
              const anyRefundFailed = refundIds.some(
                (refundId) => refundResults[refundId]?.status === "failed",
              );
              const aggregateRefundStatus = allRefundsSucceeded
                ? "succeeded"
                : anyRefundFailed
                  ? "failed"
                  : "pending";
              const refundedAmountCents = refundIds.reduce(
                (total, refundId) =>
                  refundResults[refundId]?.status === "succeeded"
                    ? total + Number(refundResults[refundId].amount || 0)
                    : total,
                0,
              );
              const refundTargetCents =
                Number(booking.refundTargetAmount
                  ?? refund.metadata?.refundTargetAmount
                  ?? booking.amount)
                * 100;
              const updatedPaymentStatus = aggregateRefundStatus === "succeeded"
                ? refundTargetCents
                    + Number(booking.cancellationRefundBaseAmount || 0) * 100
                    >= Number(booking.amount || 0) * 100
                  ? "Refunded"
                  : "Partially refunded"
                : aggregateRefundStatus === "failed"
                  ? refundedAmountCents
                      + Number(booking.cancellationRefundBaseAmount || 0) * 100 > 0
                    ? "Partially refunded"
                    : "Paid"
                  : "Refund pending";
              const aggregateRefundMessage =
                aggregateRefundStatus === "succeeded"
                  ? `A refund of PHP ${(refundedAmountCents / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} for ${booking.tourName || "your tour"} has been successfully processed.`
                  : aggregateRefundStatus === "failed"
                    ? `The refund for ${booking.tourName || "your tour"} could not be processed. Please contact support.`
                    : `Your refund for ${booking.tourName || "your tour"} is being processed.`;
              const history = Array.isArray(booking.notificationHistory)
                ? booking.notificationHistory
                : [];
              const eventAlreadyRecorded = history.some(
                (item) => item.eventId === historyEvent.eventId,
              );
              transaction.update(bookingReference, {
                refundId: refund.id,
                refundStatus: aggregateRefundStatus,
                paymentStatus: updatedPaymentStatus,
                refundResults,
                ...(allRefundsSucceeded || refundedAmountCents > 0
                  ? {
                      refundedAt: allRefundsSucceeded ? timestamp : booking.refundedAt || null,
                      refundedAmount:
                        Number(booking.cancellationRefundBaseAmount || 0)
                        + refundedAmountCents / 100,
                      refundNotification: {
                        status: aggregateRefundStatus,
                        title: aggregateRefundStatus === "succeeded"
                          ? "Refund processed"
                          : aggregateRefundStatus === "failed"
                            ? "Refund failed"
                            : "Refund processing",
                        message: aggregateRefundMessage,
                        updatedAt: timestamp,
                      },
                    }
                  : {}),
                ...(aggregateRefundStatus === "failed" &&
                !booking.departureRefundRequestId &&
                booking.bookingStatusBeforeCancellation
                  ? { status: booking.bookingStatusBeforeCancellation }
                  : {}),
                ...(!eventAlreadyRecorded
                  ? appendBookingNotifications(admin, {
                      ...historyEvent,
                      message: aggregateRefundMessage,
                      status: aggregateRefundStatus,
                    })
                  : {}),
                updatedAt: timestamp,
              });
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
        if (paymentIntent.metadata?.kind === "modification_balance") {
          await applyModificationPayment({ admin, db, paymentIntent });
          return response.json({ received: true });
        }
        await recordPaidBooking({ admin, db, paymentIntent });
        return response.json({ received: true });
      } catch (error) {
        if (
          ["BOOKING_CAPACITY_EXCEEDED", "DUPLICATE_ACTIVE_BOOKING"]
            .includes(error.code)
        ) {
          try {
            const reason = error.code === "DUPLICATE_ACTIVE_BOOKING"
              ? "duplicate_active_booking"
              : "booking_capacity_exceeded";
            await refundRejectedBookingPayment(stripe, paymentIntent, reason);
            return response.json({ received: true, refunded: true });
          } catch (refundError) {
            console.error(
              "Unable to refund rejected booking payment:",
              refundError,
            );
            return response
              .status(500)
              .send("Unable to refund rejected booking payment.");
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
