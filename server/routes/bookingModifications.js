const express = require("express");
const { randomUUID } = require("crypto");
const {
  appendBookingNotifications,
} = require("../services/bookingNotificationHistory");
const {
  activeBooking,
  applyModificationPayment,
  createModificationNotification,
  finalizeModificationRefund,
  getBookingAmount,
} = require("../services/bookingModification");

function createBookingModificationsRouter({
  admin,
  db,
  stripe,
  verifyFirebaseUser,
}) {
  const router = express.Router();

  async function requireOperator(request, response, next) {
    try {
      const tokenRole = String(request.firebaseUser.role || "")
        .trim()
        .toLowerCase();
      let role = tokenRole;
      if (!["staff", "operator", "tour operator", "tour_operator"].includes(role)) {
        const userSnapshot = await db
          .collection("users")
          .doc(request.firebaseUser.uid)
          .get();
        role = String(userSnapshot.data()?.role || "").trim().toLowerCase();
      }
      if (!["staff", "operator", "tour operator", "tour_operator"].includes(role)) {
        return response.status(403).json({
          error: "Tour operator access is required.",
        });
      }
      return next();
    } catch (error) {
      console.error("Unable to verify tour operator access:", error);
      return response.status(500).json({
        error: "Unable to verify tour operator access.",
      });
    }
  }

  router.post(
    "/api/operator/bookings/:bookingId/modification",
    verifyFirebaseUser,
    requireOperator,
    async (request, response) => {
      const { decision } = request.body || {};
      if (
        !/^[A-Za-z0-9_-]{1,128}$/.test(request.params.bookingId)
        || !["Approved", "Declined"].includes(decision)
      ) {
        return response.status(400).json({
          error: "Provide a valid booking and modification decision.",
        });
      }

      const bookingReference = db
        .collection("bookings")
        .doc(request.params.bookingId);
      try {
        const outcome = await db.runTransaction(async (transaction) => {
          const bookingSnapshot = await transaction.get(bookingReference);
          if (!bookingSnapshot.exists) {
            throw Object.assign(new Error("Booking not found."), { status: 404 });
          }
          const booking = bookingSnapshot.data();
          const modificationRequest = booking.modificationRequest || {};
          const isRefundRetry =
            decision === "Approved"
            && modificationRequest.status === "Approved"
            && modificationRequest.paymentAdjustmentStatus === "Refund processing";
          if (!isRefundRetry && modificationRequest.status !== "Requested") {
            throw Object.assign(
              new Error("This modification request is no longer pending."),
              { status: 409 },
            );
          }
          const packageId = booking.packageId || booking.tourId;
          if (!packageId) {
            throw Object.assign(new Error("The booking has no linked tour."), {
              status: 409,
            });
          }
          const tourReference = db.collection("tourPackages").doc(packageId);
          const lockReference = db
            .collection("bookingCapacityLocks")
            .doc(packageId);
          const [tourSnapshot, lockSnapshot] = await Promise.all([
            transaction.get(tourReference),
            transaction.get(lockReference),
          ]);
          if (!tourSnapshot.exists) {
            throw Object.assign(new Error("The tour package was not found."), {
              status: 404,
            });
          }
          const tour = tourSnapshot.data();
          if (
            tour.createdBy !== request.firebaseUser.uid
            && tour.assignedOperatorId !== request.firebaseUser.uid
          ) {
            throw Object.assign(
              new Error("You can only review requests for tours assigned to you."),
              { status: 403 },
            );
          }
          if (isRefundRetry) {
            return {
              decision,
              requestId: modificationRequest.requestId,
              paymentDifference: Number(modificationRequest.paymentDifference),
              revisedAmount: Number(modificationRequest.revisedAmount),
              message: "The refund request was retried. Its status will update when Stripe confirms it.",
            };
          }

          const timestamp = admin.firestore.FieldValue.serverTimestamp();
          const notify = (title, message, status) =>
            createModificationNotification(admin, booking, title, message, status);
          if (decision === "Declined") {
            const event = notify(
              "Booking modification request declined",
              `Your modification request for ${booking.tourName || "your tour"} was declined. Contact the tour operator if you need more information.`,
              "Declined",
            );
            transaction.update(bookingReference, {
              "modificationRequest.status": "Declined",
              "modificationRequest.reviewedAt": timestamp,
              "modificationRequest.reviewedBy": request.firebaseUser.uid,
              "modificationRequest.reviewedByName":
                request.firebaseUser.name || request.firebaseUser.email || "Tour operator",
              "modificationRequest.notification": {
                status: "Declined",
                title: event.title,
                message: event.message,
                updatedAt: timestamp,
              },
              ...appendBookingNotifications(admin, event),
              updatedAt: timestamp,
            });
            return { decision, message: event.message };
          }

          const changes = modificationRequest.changes;
          const departureDate = String(changes?.tourDate || "");
          const parsedDate = new Date(`${departureDate}T00:00:00.000Z`);
          if (
            !changes
            || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)
            || Number.isNaN(parsedDate.getTime())
            || parsedDate.toISOString().slice(0, 10) !== departureDate
            || departureDate < new Date().toISOString().slice(0, 10)
            || !activeBooking(booking)
            || booking.paymentStatus !== "Paid"
          ) {
            throw Object.assign(
              new Error("This booking or its requested departure is no longer eligible for modification."),
              { status: 409 },
            );
          }
          const revisedAmount = getBookingAmount(tour, changes);
          const paymentDifference = Math.round(
            (revisedAmount - Number(booking.amount || 0)) * 100,
          ) / 100;

          let capacityLockUpdate = null;
          if (Number.isInteger(Number(tour.capacity)) && Number(tour.capacity) > 0) {
            const bookingQueries = [
              db.collection("bookings").where("packageId", "==", packageId),
              db.collection("bookings").where("tourId", "==", packageId),
            ];
            const reservationQuery = db
              .collection("bookingReservations")
              .where("tourId", "==", packageId);
            const snapshots = await Promise.all([
              ...bookingQueries.map((query) => transaction.get(query)),
              transaction.get(reservationQuery),
            ]);
            const activeBookings = new Map();
            snapshots.slice(0, 2).flatMap((snapshot) => snapshot.docs).forEach((item) => {
              activeBookings.set(item.id, { id: item.id, ...item.data() });
            });
            const bookedGuests = [...activeBookings.values()].reduce((total, item) => {
              if (
                item.id === bookingReference.id
                || !activeBooking(item)
                || String(item.tourDate || "").slice(0, 10) !== departureDate
              ) return total;
              const count = Number(item.guests);
              return total + (Number.isInteger(count) && count > 0 ? count : 1);
            }, 0);
            const now = Date.now();
            const reservedGuests = snapshots[2].docs.reduce((total, item) => {
              const reservation = item.data();
              const expiresAt = typeof reservation.expiresAt?.toMillis === "function"
                ? reservation.expiresAt.toMillis()
                : Number.NaN;
              if (
                reservation.status !== "reserved"
                || expiresAt <= now
                || String(reservation.departureDate || "").slice(0, 10) !== departureDate
              ) return total;
              const count = Number(reservation.guests);
              return total + (Number.isInteger(count) && count > 0 ? count : 1);
            }, 0);
            if (bookedGuests + reservedGuests + Number(changes.guests) > Number(tour.capacity)) {
              throw Object.assign(
                new Error("The requested departure does not have enough remaining capacity."),
                { status: 409 },
              );
            }
            capacityLockUpdate = {
              version: Number(lockSnapshot.data()?.version || 0) + 1,
              updatedAt: timestamp,
            };
          }

          const requestId = modificationRequest.requestId || randomUUID();
          const baseUpdate = {
            "modificationRequest.requestId": requestId,
            "modificationRequest.status": "Approved",
            "modificationRequest.reviewedAt": timestamp,
            "modificationRequest.reviewedBy": request.firebaseUser.uid,
            "modificationRequest.reviewedByName":
              request.firebaseUser.name || request.firebaseUser.email || "Tour operator",
            "modificationRequest.revisedAmount": revisedAmount,
            "modificationRequest.paymentDifference": paymentDifference,
            "modificationRequest.previousValues": {
              tourDate: booking.tourDate || "",
              guests: Number(booking.guests || 1),
              adults: booking.adults ?? null,
              children: booking.children ?? null,
              notes: booking.notes || "",
            },
            updatedAt: timestamp,
          };
          if (paymentDifference > 0) {
            const event = notify(
              "Modification approved — payment required",
              `Your requested changes for ${booking.tourName || "your tour"} were approved. Pay the remaining balance of PHP ${paymentDifference.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} to confirm the updated booking.`,
              "Payment due",
            );
            transaction.update(bookingReference, {
              ...baseUpdate,
              "modificationRequest.changes": changes,
              "modificationRequest.paymentAdjustmentStatus": "Payment due",
              "modificationRequest.notification": {
                status: "Payment due",
                title: event.title,
                message: event.message,
                updatedAt: timestamp,
              },
              ...appendBookingNotifications(admin, event),
            });
          } else if (paymentDifference === 0) {
            const event = notify(
              "Booking modification accepted",
              `Your requested changes for ${booking.tourName || "your tour"} were approved and applied. Your payment total is unchanged.`,
              "Approved",
            );
            transaction.update(bookingReference, {
              ...baseUpdate,
              "modificationRequest.changes": changes,
              tourDate: changes.tourDate,
              guests: Number(changes.guests),
              ...(changes.adults !== undefined
                ? { adults: Number(changes.adults), children: Number(changes.children || 0) }
                : {}),
              notes: String(changes.notes || ""),
              amount: revisedAmount,
              "modificationRequest.paymentAdjustmentStatus": "No price difference",
              "modificationRequest.appliedChanges": changes,
              "modificationRequest.notification": {
                status: "Approved",
                title: event.title,
                message: event.message,
                updatedAt: timestamp,
              },
              ...appendBookingNotifications(admin, event),
            });
          } else {
            const paymentIntentId = booking.paymentIntentId;
            if (!paymentIntentId) {
              throw Object.assign(
                new Error("The paid booking has no Stripe payment to refund."),
                { status: 409 },
              );
            }
            const event = notify(
              "Modification approved — refund processing",
              `Your requested changes for ${booking.tourName || "your tour"} were approved. A refund of PHP ${Math.abs(paymentDifference).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} is being processed.`,
              "Refund processing",
            );
            transaction.update(bookingReference, {
              ...baseUpdate,
              "modificationRequest.changes": changes,
              "modificationRequest.paymentAdjustmentStatus": "Refund processing",
              "modificationRequest.notification": {
                status: "Refund processing",
                title: event.title,
                message: event.message,
                updatedAt: timestamp,
              },
              ...appendBookingNotifications(admin, event),
            });
          }
          if (capacityLockUpdate) transaction.set(lockReference, capacityLockUpdate);
          return {
            decision,
            requestId,
            paymentDifference,
            revisedAmount,
            message: paymentDifference > 0
              ? "The request was approved. The customer must pay the remaining balance."
              : paymentDifference < 0
                ? "The request was approved. The refund is being processed."
                : "The request was approved and applied.",
          };
        });
        let responseOutcome = outcome;

        if (outcome.paymentDifference < 0) {
          const bookingSnapshot = await bookingReference.get();
          const booking = bookingSnapshot.data();
          let refund;
          try {
            refund = await stripe.refunds.create(
              {
                payment_intent: booking.paymentIntentId,
                amount: Math.round(Math.abs(outcome.paymentDifference) * 100),
                reason: "requested_by_customer",
                metadata: {
                  type: "booking_modification_refund",
                  bookingId: request.params.bookingId,
                  modificationRequestId: outcome.requestId || "",
                },
              },
              {
                idempotencyKey:
                  `modification-refund-${request.params.bookingId}-${outcome.requestId}`,
              },
            );
          } catch (refundError) {
            await bookingReference.update({
              "modificationRequest.paymentAdjustmentStatus": "Refund failed",
            });
            throw refundError;
          }
          await bookingReference.update({
            "modificationRequest.refundId": refund.id,
          });
          if (["succeeded", "failed"].includes(refund.status)) {
            await finalizeModificationRefund({
              admin,
              db,
              bookingReference,
              refund,
            });
            responseOutcome = {
              ...outcome,
              message: refund.status === "succeeded"
                ? "The refund was processed and the approved changes were applied."
                : "The request was approved, but Stripe could not process the refund. The original booking details remain unchanged.",
            };
          }
        }
        return response.json(responseOutcome);
      } catch (error) {
        if (error.status) {
          return response.status(error.status).json({ error: error.message });
        }
        console.error("Unable to review booking modification:", error);
        return response.status(500).json({
          error: "Unable to process this booking modification.",
        });
      }
    },
  );

  router.post(
    "/api/customer/bookings/:bookingId/modification-payment-intent",
    verifyFirebaseUser,
    async (request, response) => {
      const bookingId = request.params.bookingId;
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(bookingId)) {
        return response.status(400).json({ error: "Invalid booking." });
      }
      const bookingReference = db.collection("bookings").doc(bookingId);
      try {
        const bookingSnapshot = await bookingReference.get();
        if (!bookingSnapshot.exists) {
          return response.status(404).json({ error: "Booking not found." });
        }
        const booking = bookingSnapshot.data();
        const modificationRequest = booking.modificationRequest || {};
        if (booking.userId !== request.firebaseUser.uid) {
          return response.status(403).json({ error: "This booking belongs to another account." });
        }
        if (
          modificationRequest.status !== "Approved"
          || modificationRequest.paymentAdjustmentStatus !== "Payment due"
          || !(Number(modificationRequest.paymentDifference) > 0)
        ) {
          return response.status(409).json({
            error: "There is no approved modification balance due for this booking.",
          });
        }
        if (modificationRequest.paymentIntentId) {
          const previous = await stripe.paymentIntents.retrieve(
            modificationRequest.paymentIntentId,
          );
          if (previous.status === "succeeded") {
            await applyModificationPayment({ admin, db, paymentIntent: previous });
            return response.json({
              confirmed: true,
              amount: Number(modificationRequest.paymentDifference),
            });
          }
          if (
            ["requires_payment_method", "requires_confirmation", "requires_action"]
              .includes(previous.status)
          ) {
            return response.json({
              clientSecret: previous.client_secret,
              amount: Number(modificationRequest.paymentDifference),
            });
          }
        }
        const paymentIntent = await stripe.paymentIntents.create(
          {
            amount: Math.round(Number(modificationRequest.paymentDifference) * 100),
            currency: "php",
            automatic_payment_methods: { enabled: true },
            receipt_email: booking.customerEmail || request.firebaseUser.email || undefined,
            metadata: {
              kind: "modification_balance",
              bookingId,
              modificationRequestId: modificationRequest.requestId,
              userId: booking.userId,
            },
          },
          {
            idempotencyKey:
              `modification-payment-${bookingId}-${modificationRequest.requestId}`,
          },
        );
        await bookingReference.update({
          "modificationRequest.paymentIntentId": paymentIntent.id,
        });
        return response.json({
          clientSecret: paymentIntent.client_secret,
          amount: Number(modificationRequest.paymentDifference),
        });
      } catch (error) {
        console.error("Unable to prepare modification balance payment:", error);
        return response.status(500).json({
          error: "Unable to prepare the remaining balance payment.",
        });
      }
    },
  );

  return router;
}

module.exports = createBookingModificationsRouter;
