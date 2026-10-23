const express = require("express");
const {
  appendBookingNotifications,
  createBookingNotificationEvent,
} = require("../services/bookingNotificationHistory");
const planBookingRefunds = require("../services/stripeRefunds");

function createAdminOperationsRouter({
  admin,
  db,
  stripe,
  verifyFirebaseUser,
}) {
  const router = express.Router();
  const policyRefundPercentages = {
    flexible: 100,
    moderate: 75,
    strict: 50,
  };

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

  router.patch(
    "/api/admin/users/:userId",
    verifyFirebaseUser,
    requireAdmin,
    async (request, response) => {
      const userId = request.params.userId;
      const { firstName, lastName, email, role, status } = request.body || {};
      const normalizedFirstName =
        typeof firstName === "string" ? firstName.trim() : "";
      const normalizedLastName =
        typeof lastName === "string" ? lastName.trim() : "";
      if (
        !/^[A-Za-z0-9:_-]{1,128}$/.test(userId)
        || !normalizedFirstName
        || normalizedFirstName.length > 100
        || !normalizedLastName
        || normalizedLastName.length > 100
        || typeof email !== "string"
        || !email.trim()
        || email.length > 320
        || ![
          "Customer",
          "Admin",
          "Staff",
          "Operator",
          "Tour Operator",
          "Tour operator",
          "tour operator",
          "tour_operator",
        ]
          .includes(role)
        || !["Active", "Inactive", "Suspended"].includes(status)
      ) {
        return response.status(400).json({
          error: "Provide valid user profile details.",
        });
      }

      const profileReference = db.collection("users").doc(userId);
      try {
        const profileSnapshot = await profileReference.get();
        if (!profileSnapshot.exists) {
          return response.status(404).json({ error: "User profile not found." });
        }
        const currentProfile = profileSnapshot.data();
        if (
          userId === request.firebaseUser.uid
          || ["admin", "administrator"].includes(
            String(currentProfile.role || "").trim().toLowerCase(),
          )
        ) {
          return response.status(403).json({
            error: "Admin accounts cannot be changed from User Management.",
          });
        }

        const fullName = `${normalizedFirstName} ${normalizedLastName}`;
        let authProfileUpdated = false;
        let previousAuthDisplayName = "";
        try {
          const authUser = await admin.auth().getUser(userId);
          previousAuthDisplayName = authUser.displayName || "";
          await admin.auth().updateUser(userId, { displayName: fullName });
          authProfileUpdated = true;
        } catch (error) {
          if (error.code !== "auth/user-not-found") throw error;
        }

        try {
          await profileReference.update({
            name: fullName,
            firstName: normalizedFirstName,
            lastName: normalizedLastName,
            email: email.trim(),
            role,
            status,
            middleName: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        } catch (error) {
          if (authProfileUpdated) {
            try {
              await admin.auth().updateUser(userId, {
                displayName: previousAuthDisplayName,
              });
            } catch (rollbackError) {
              console.error(
                "Unable to restore Firebase Auth display name after profile update failure:",
                rollbackError,
              );
            }
          }
          throw error;
        }

        return response.json({ updated: true, authProfileUpdated });
      } catch (error) {
        console.error("Unable to update admin-managed user profile:", error);
        return response.status(500).json({
          error: "Unable to update the user profile. Please try again.",
        });
      }
    },
  );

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
        const hasStripePayment =
          Boolean(booking.paymentIntentId)
          || (
            Array.isArray(booking.paymentIntentIds)
            && booking.paymentIntentIds.length > 0
          );
        if (booking.cancellationStatus !== "Requested") {
          return response
            .status(409)
            .json({ error: "This booking has no pending cancellation request." });
        }
        if (
          ["Payment due", "Refund processing"].includes(
            booking.modificationRequest?.paymentAdjustmentStatus,
          )
        ) {
          return response.status(409).json({
            error: "The booking cannot be cancelled while an approved modification payment or refund is still processing.",
          });
        }
        if (
          booking.paymentStatus !== "Paid"
          || !hasStripePayment
          || !Number.isFinite(Number(booking.amount))
          || Number(booking.amount) <= 0
        ) {
          return response.status(409).json({
            error: "A policy-based refund cannot be processed because this booking has no valid paid Stripe payment.",
          });
        }
        if (
          booking.refundStatus === "succeeded" ||
          booking.paymentStatus === "Refunded" ||
          booking.paymentStatus === "Partially refunded"
        ) {
          return response.status(409).json({ error: "This payment was already refunded." });
        }

        const hasSavedRefundPercentage =
          booking.cancellationRefundPercentage !== null
          && booking.cancellationRefundPercentage !== undefined
          && booking.cancellationRefundPercentage !== "";
        const requestedRefundPercentage = hasSavedRefundPercentage
          ? Number(booking.cancellationRefundPercentage)
          : policyRefundPercentages[
              String(booking.cancellationPolicy || "").trim().toLowerCase()
            ];
        const refundPercentage = Number.isFinite(requestedRefundPercentage)
          ? Math.min(Math.max(requestedRefundPercentage, 0), 100)
          : 100;
        const refundAmount = Math.round(
          Number(booking.amount) * 100 * refundPercentage / 100,
        );
        const expectedRefundAmount = refundAmount / 100;
        const refundBatchId = `booking-refund-${bookingId}`;
        let refundPlan = [];
        let refunds = [];
        if (refundAmount > 0) {
          const hasReusablePlan =
            booking.refundBatchId === refundBatchId
            && Number(booking.refundTargetAmount) === expectedRefundAmount
            && Array.isArray(booking.refundPlan)
            && booking.refundPlan.length > 0;
          refundPlan = hasReusablePlan
            ? booking.refundPlan
            : await planBookingRefunds(stripe, booking, refundAmount);
          if (!hasReusablePlan) {
            await bookingReference.update({
              refundBatchId,
              refundPlan,
              refundExpectedCount: refundPlan.length,
              refundTargetAmount: expectedRefundAmount,
              cancellationRefundBaseAmount: Number(booking.refundedAmount || 0),
              refundStatus: "processing",
            });
          }
          refunds = await Promise.all(
            refundPlan.map((item, index) =>
              stripe.refunds.create(
                {
                  payment_intent: item.paymentIntentId,
                  amount: item.amount,
                  reason: "requested_by_customer",
                  metadata: {
                    bookingId,
                    reviewedBy: request.firebaseUser.uid,
                    refundPercentage: String(refundPercentage),
                    refundBatchId,
                    refundTargetAmount: String(expectedRefundAmount),
                    refundCount: String(refundPlan.length),
                  },
                },
                {
                  idempotencyKey: `${refundBatchId}-${index}`,
                },
              ),
            ),
          );
        }
        const timestamp = admin.firestore.FieldValue.serverTimestamp();
        const cancellationEvent = createBookingNotificationEvent(admin, {
          eventId: `cancellation-approved-${bookingId}`,
          type: "cancellation",
          title: "Cancellation request approved",
          message: `Your cancellation request for ${booking.tourName || "your tour"} was approved.`,
          status: "Approved",
        });
        const refundEvent = refunds.length
          ? createBookingNotificationEvent(admin, {
              eventId: `${refundBatchId}-${refunds.every((item) => item.status === "succeeded") ? "succeeded" : "processing"}`,
              type: "refund",
              title: refunds.every((item) => item.status === "succeeded")
                ? "Refund processed"
                : "Refund processing",
              message: refunds.every((item) => item.status === "succeeded")
                ? `A refund of PHP ${expectedRefundAmount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} for ${booking.tourName || "your tour"} has been successfully processed.`
                : `Your refund for ${booking.tourName || "your tour"} was sent to Stripe and is being processed.`,
              status: refunds.every((item) => item.status === "succeeded")
                ? "succeeded"
                : "pending",
            })
          : null;
        let refundStatus = "Not eligible";
        let refundedAmount = 0;
        let paymentStatus = booking.paymentStatus;
        await db.runTransaction(async (transaction) => {
          const latestSnapshot = await transaction.get(bookingReference);
          if (!latestSnapshot.exists) {
            throw new Error("Booking disappeared while the cancellation was being processed.");
          }
          const latestBooking = latestSnapshot.data();
          const apiResults = Object.fromEntries(refunds.map((refund) => [
            refund.id,
            { status: refund.status, amount: Number(refund.amount || 0) },
          ]));
          const refundResults = {
            ...(latestBooking.refundResults || {}),
            ...apiResults,
          };
          Object.entries(latestBooking.refundResults || {}).forEach(
            ([refundId, result]) => {
              if (
                ["succeeded", "failed"].includes(result.status)
                && apiResults[refundId]?.status !== "succeeded"
              ) {
                refundResults[refundId] = result;
              }
            },
          );
          const refundIds = refunds.length
            ? refunds.map((refund) => refund.id)
            : [];
          const allRefundsSucceeded = refundIds.length > 0
            && refundIds.every((id) => refundResults[id]?.status === "succeeded");
          const anyRefundFailed = refundIds.some(
            (id) => refundResults[id]?.status === "failed",
          );
          refundedAmount = refundIds.reduce(
            (total, id) =>
              refundResults[id]?.status === "succeeded"
                ? total + Number(refundResults[id].amount || 0)
                : total,
            0,
          );
          refundStatus = !refundIds.length
            ? "Not eligible"
            : allRefundsSucceeded
              ? "succeeded"
              : anyRefundFailed
                ? "failed"
                : "pending";
          paymentStatus = refundStatus === "Not eligible"
            ? booking.paymentStatus
            : refundStatus === "succeeded"
              ? refundAmount >= Number(booking.amount) * 100
                ? "Refunded"
                : "Partially refunded"
              : refundStatus === "failed"
                ? refundedAmount > 0 ? "Partially refunded" : "Paid"
                : "Refund pending";
          const refundNotification = refundStatus === "succeeded"
            ? {
                status: "Refunded",
                title: "Refund processed",
                message: `A refund of PHP ${(refundedAmount / 100).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} for ${booking.tourName || "your tour"} has been successfully processed.`,
                updatedAt: timestamp,
              }
            : null;
          const existingEventIds = new Set(
            (Array.isArray(latestBooking.notificationHistory)
              ? latestBooking.notificationHistory
              : []
            ).map((event) => event.eventId),
          );
          const newEvents = [
            ...(!existingEventIds.has(cancellationEvent.eventId)
              ? [cancellationEvent]
              : []),
            ...(refundEvent && !existingEventIds.has(refundEvent.eventId)
              ? [refundEvent]
              : []),
          ];
          transaction.update(bookingReference, {
            status: "Cancelled",
            cancellationStatus: "Approved",
            bookingStatusBeforeCancellation: booking.status || "Pending",
            cancellationReviewedAt: timestamp,
            cancellationReviewedBy: request.firebaseUser.uid,
            ...(refundIds.length ? { refundId: refundIds[0], refundIds } : {}),
            refundStatus,
            refundPercentage,
            refundedAmount:
              Number(latestBooking.cancellationRefundBaseAmount || 0)
              + refundedAmount / 100,
            paymentStatus,
            refundedAt: refundStatus === "succeeded" ? timestamp : null,
            ...(refundIds.length
              ? {
                  refundResults,
                  refundTargetAmount: expectedRefundAmount,
                  refundExpectedCount: refundIds.length,
                }
              : {}),
            ...(refundNotification ? { refundNotification } : {}),
            ...(newEvents.length
              ? appendBookingNotifications(admin, ...newEvents)
              : {}),
            updatedAt: timestamp,
          });
        });
        return response.json({
          bookingId,
          ...(refunds.length ? { refundId: refunds[0].id, refundIds: refunds.map((refund) => refund.id) } : {}),
          refundStatus,
          refundPercentage,
          refundedAmount: refundedAmount / 100,
          paymentStatus,
        });
      } catch (error) {
        console.error("Unable to process booking refund:", error);
        if (error.code === "INSUFFICIENT_REFUNDABLE_BALANCE") {
          return response.status(409).json({ error: error.message });
        }
        return response
          .status(500)
          .json({ error: "Unable to process the Stripe refund. Please try again." });
      }
    },
  );

  return router;
}

module.exports = createAdminOperationsRouter;
