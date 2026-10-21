const express = require("express");

function createAdminOperationsRouter({
  admin,
  db,
  stripe,
  verifyFirebaseUser,
}) {
  const router = express.Router();

  async function requireAdmin(request, response, next) {
    try {
      const tokenRole = String(request.firebaseUser.role || "")
        .trim()
        .toLowerCase();
      if (tokenRole === "admin") return next();

      const profile = await db
        .collection("users")
        .doc(request.firebaseUser.uid)
        .get();
      let profileRole = String(profile.data()?.role || "")
        .trim()
        .toLowerCase();
      if (!profileRole && request.firebaseUser.email) {
        const profilesByEmail = await db
          .collection("users")
          .where("email", "==", request.firebaseUser.email)
          .limit(10)
          .get();
        profileRole = String(
          profilesByEmail.docs.find((item) => item.data().role)?.data().role ||
            "",
        )
          .trim()
          .toLowerCase();
      }
      if (
        profileRole !== "admin" &&
        request.firebaseUser.email?.toLowerCase() !== "admin@elsewhere.com"
      ) {
        return response
          .status(403)
          .json({ error: "Administrator access is required." });
      }
      return next();
    } catch (error) {
      console.error("Unable to verify admin access:", error);
      return response
        .status(500)
        .json({ error: "Unable to verify administrator access." });
    }
  }

  router.post(
    "/api/admin/bookings/:bookingId/refund",
    verifyFirebaseUser,
    requireAdmin,
    async (request, response) => {
      const bookingId = request.params.bookingId;
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(bookingId)) {
        return response.status(400).json({ error: "Invalid booking." });
      }

      try {
        const bookingReference = db.collection("bookings").doc(bookingId);
        const bookingSnapshot = await bookingReference.get();
        if (!bookingSnapshot.exists) {
          return response.status(404).json({ error: "Booking not found." });
        }

        const booking = bookingSnapshot.data();
        if (booking.cancellationStatus !== "Requested") {
          return response
            .status(409)
            .json({ error: "This booking has no pending cancellation request." });
        }
        if (booking.paymentStatus !== "Paid" || !booking.paymentIntentId) {
          return response.status(409).json({
            error: "A full refund cannot be issued because the booking has no paid Stripe payment.",
          });
        }
        if (
          booking.refundStatus === "succeeded" ||
          booking.paymentStatus === "Refunded" ||
          booking.paymentStatus === "Partially refunded"
        ) {
          return response.status(409).json({ error: "This payment was already refunded." });
        }

        const requestedRefundPercentage = Number(
          booking.cancellationRefundPercentage,
        );
        const refundPercentage = Number.isFinite(requestedRefundPercentage)
          ? Math.min(Math.max(requestedRefundPercentage, 0), 100)
          : 100;
        const refundAmount = Math.round(
          Number(booking.amount) * 100 * refundPercentage / 100,
        );
        if (refundAmount < 1) {
          return response.status(409).json({
            error: "The booking policy does not provide a refundable amount.",
          });
        }
        const refund = await stripe.refunds.create(
          {
            payment_intent: booking.paymentIntentId,
            ...(refundPercentage < 100 ? { amount: refundAmount } : {}),
            reason: "requested_by_customer",
            metadata: {
              bookingId,
              reviewedBy: request.firebaseUser.uid,
              refundPercentage: String(refundPercentage),
            },
          },
          { idempotencyKey: `booking-refund-${bookingId}` },
        );
        const timestamp = admin.firestore.FieldValue.serverTimestamp();
        await bookingReference.update({
          status: "Cancelled",
          cancellationStatus: "Approved",
          bookingStatusBeforeCancellation: booking.status || "Pending",
          cancellationReviewedAt: timestamp,
          cancellationReviewedBy: request.firebaseUser.uid,
          refundId: refund.id,
          refundStatus: refund.status,
          refundPercentage,
          refundedAmount: refundAmount / 100,
          paymentStatus:
            refund.status === "succeeded"
              ? refundPercentage < 100
                ? "Partially refunded"
                : "Refunded"
              : "Refund pending",
          refundedAt: refund.status === "succeeded" ? timestamp : null,
          updatedAt: timestamp,
        });
        return response.json({
          bookingId,
          refundId: refund.id,
          refundStatus: refund.status,
          refundPercentage,
          refundedAmount: refundAmount / 100,
          paymentStatus:
            refund.status === "succeeded"
              ? refundPercentage < 100
                ? "Partially refunded"
                : "Refunded"
              : "Refund pending",
        });
      } catch (error) {
        console.error("Unable to process booking refund:", error);
        return response
          .status(500)
          .json({ error: "Unable to process the Stripe refund. Please try again." });
      }
    },
  );

  return router;
}

module.exports = createAdminOperationsRouter;
