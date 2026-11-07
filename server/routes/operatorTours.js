const express = require("express");
const { randomUUID } = require("node:crypto");
const {
  appendBookingNotifications,
  createBookingNotificationEvent,
} = require("../services/bookingNotificationHistory");

const EDITABLE_PACKAGE_FIELDS = [
  "place",
  "placeName",
  "country",
  "placeId",
  "placeXid",
  "latitude",
  "longitude",
  "lat",
  "lng",
  "name",
  "category",
  "categoryId",
  "description",
  "price",
  "days",
  "capacity",
  "itineraries",
  "inclusions",
  "exclusions",
  "rules",
  "cancellationPolicy",
  "cancellationRefundPercentage",
  "bookingDeadlineDays",
  "adultPrice",
  "childPrice",
  "fees",
  "discount",
  "meetingPoint",
  "image",
  "imageAlt",
  "imageSource",
  "gallery",
];
const OPERATOR_ROLES = new Set([
  "staff",
  "operator",
  "tour operator",
  "tour_operator",
]);

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

function validDepartureDate(value) {
  if (value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
    && date >= today;
}

async function notifyCustomersOfCompletedDeparture({ admin, db, tourId, tour }) {
  const snapshots = await Promise.all(
    ["packageId", "tourId"].map((field) =>
      db.collection("bookings").where(field, "==", tourId).get(),
    ),
  );
  const activeBookings = new Map();
  snapshots.flatMap((snapshot) => snapshot.docs).forEach((booking) => {
    const data = booking.data();
    const status = String(data.status || "").toLowerCase();
    const paymentStatus = String(data.paymentStatus || "").toLowerCase();
    if (
      ["cancelled", "declined"].includes(status)
      || data.cancellationStatus === "Approved"
      || ["refunded", "partially refunded", "refund pending"].includes(paymentStatus)
      || (paymentStatus && paymentStatus !== "paid")
      || (!paymentStatus && status !== "confirmed")
    ) {
      return;
    }
    activeBookings.set(booking.id, { reference: booking.ref, data });
  });

  const timestamp = admin.firestore.FieldValue.serverTimestamp();
  const bookings = [...activeBookings.values()];
  for (let index = 0; index < bookings.length; index += 450) {
    const batch = db.batch();
    let updates = 0;
    bookings.slice(index, index + 450).forEach(({ reference, data }) => {
      if (
        String(data.status || "").toLowerCase() === "completed"
        && data.departureNotification?.status === "Completed"
      ) {
        return;
      }
      updates += 1;
      const notification = {
        status: "Completed",
        title: "Your tour is complete",
        message: `Your trip for ${tour.name || "this tour"} is marked complete. We hope you enjoyed it. Please share a review and rating to help other travelers.`,
        updatedAt: timestamp,
      };
      batch.update(reference, {
        status: "Completed",
        departureNotification: notification,
        ...appendBookingNotifications(
          admin,
          createBookingNotificationEvent(admin, {
            eventId: `departure-completed-${tourId}-${reference.id}`,
            type: "departure",
            ...notification,
          }),
        ),
        updatedAt: timestamp,
      });
    });
    if (updates) await batch.commit();
  }
  return bookings.length;
}

function createOperatorToursRouter({ admin, db, verifyFirebaseUser }) {
  const router = express.Router();

  async function requireOperator(request, response, next) {
    try {
      const tokenRole = normalizeRole(request.firebaseUser.role);
      let role = tokenRole;
      if (!OPERATOR_ROLES.has(role)) {
        const profile = await db
          .collection("users")
          .doc(request.firebaseUser.uid)
          .get();
        role = normalizeRole(profile.data()?.role);
      }
      if (!OPERATOR_ROLES.has(role)) {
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

  async function loadOwnedPackage(transaction, reference, userId) {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists) {
      throw Object.assign(new Error("This tour package was not found."), {
        status: 404,
      });
    }
    const tour = snapshot.data();
    if (tour.createdBy !== userId && tour.assignedOperatorId !== userId) {
      throw Object.assign(
        new Error("You can only manage packages assigned to you."),
        { status: 403 },
      );
    }
    return tour;
  }

  router.patch(
    "/api/operator/tours/:tourId",
    verifyFirebaseUser,
    requireOperator,
    async (request, response) => {
      const { action } = request.body || {};
      const reference = db.collection("tourPackages").doc(request.params.tourId);
      try {
        if (action === "submitChanges") {
          const suppliedPackage = request.body?.packageData;
          if (
            !suppliedPackage
            || typeof suppliedPackage !== "object"
            || Array.isArray(suppliedPackage)
          ) {
            return response.status(400).json({ error: "Invalid package details." });
          }
          const packageData = Object.fromEntries(
            EDITABLE_PACKAGE_FIELDS
              .filter((field) =>
                Object.prototype.hasOwnProperty.call(suppliedPackage, field),
              )
              .map((field) => [field, suppliedPackage[field]]),
          );
          if (
            typeof packageData.name !== "string"
            || !packageData.name.trim()
            || !Number.isFinite(Number(packageData.price))
            || Number(packageData.price) < 0
            || !Number.isInteger(Number(packageData.days))
            || Number(packageData.days) < 1
            || !Number.isInteger(Number(packageData.capacity))
            || Number(packageData.capacity) < 1
            || Number(packageData.capacity) > 500
            || !Array.isArray(packageData.itineraries)
            || (
              Object.prototype.hasOwnProperty.call(packageData, "meetingPoint")
              && (
                !packageData.meetingPoint
                || typeof packageData.meetingPoint !== "object"
                || Array.isArray(packageData.meetingPoint)
                || typeof packageData.meetingPoint.name !== "string"
                || !packageData.meetingPoint.name.trim()
              )
            )
          ) {
            return response.status(400).json({ error: "Invalid package details." });
          }
          await db.runTransaction(async (transaction) => {
            const tour = await loadOwnedPackage(
              transaction,
              reference,
              request.firebaseUser.uid,
            );
            if (tour.status === "Archived") {
              throw Object.assign(new Error("Archived packages cannot be edited."), {
                status: 409,
              });
            }
            if (tour.pendingChanges) {
              throw Object.assign(
                new Error("This package already has changes awaiting admin review."),
                { status: 409 },
              );
            }
            const submittedAt = admin.firestore.FieldValue.serverTimestamp();
            transaction.update(reference, {
              pendingChanges: packageData,
              pendingChangesPreviousStatus: tour.status || "Pending",
              pendingChangesSubmittedAt: submittedAt,
              pendingChangesSubmittedBy: request.firebaseUser.uid,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          });
          return response.json({ updated: true, pendingChanges: true });
        }

        if (action === "requestDepartureChange") {
          const { type, reason, proposedDate } = request.body?.request || {};
          const trimmedReason = typeof reason === "string" ? reason.trim() : "";
          if (
            type !== "reschedule"
            || !trimmedReason
            || trimmedReason.length > 1000
            || !validDepartureDate(proposedDate)
            || !proposedDate
          ) {
            return response.status(400).json({
              error: "Provide a valid proposed departure date and reschedule reason.",
            });
          }

          await db.runTransaction(async (transaction) => {
            const tour = await loadOwnedPackage(
              transaction,
              reference,
              request.firebaseUser.uid,
            );
            if (
              !tour.date
              || ["Archived", "Rejected", "Cancelled"].includes(tour.status)
            ) {
              throw Object.assign(
                new Error("Only scheduled, active departures can be changed."),
                { status: 409 },
              );
            }
            if (tour.departureChangeRequest?.status === "Requested") {
              throw Object.assign(
                new Error("This departure already has a request in progress."),
                { status: 409 },
              );
            }
            if (proposedDate === String(tour.date).slice(0, 10)) {
              throw Object.assign(
                new Error("Choose a new date different from the current departure."),
                { status: 400 },
              );
            }
            transaction.update(reference, {
              departureChangeRequest: {
                requestId: randomUUID(),
                type,
                reason: trimmedReason,
                proposedDate,
                previousDate: String(tour.date).slice(0, 10),
                status: "Requested",
                requestedBy: request.firebaseUser.uid,
                requestedByName:
                  request.firebaseUser.name || request.firebaseUser.email || "Tour operator",
                requestedAt: admin.firestore.FieldValue.serverTimestamp(),
              },
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          });
          return response.json({ requested: true });
        }

        if (action === "schedule") {
          const date = request.body?.date;
          if (!validDepartureDate(date)) {
            return response.status(400).json({
              error: "Choose a valid departure date today or later.",
            });
          }
          await db.runTransaction(async (transaction) => {
            const tour = await loadOwnedPackage(
              transaction,
              reference,
              request.firebaseUser.uid,
            );
            if (["Archived", "Rejected"].includes(tour.status)) {
              throw Object.assign(
                new Error("This package cannot have its departure schedule changed."),
                { status: 409 },
              );
            }
            const startingNewDeparture = ["Completed", "Cancelled"].includes(
              tour.scheduleStatus,
            );
            if (
              startingNewDeparture
              && (
                !date
                || date === String(tour.date || "").slice(0, 10)
                || tour.departureChangeRequest?.status === "Requested"
              )
            ) {
              throw Object.assign(
                new Error("Choose a new future date to schedule another departure."),
                { status: 409 },
              );
            }
            const packageBookings = await transaction.get(
              db.collection("bookings").where("packageId", "==", reference.id),
            );
            const tourBookings = await transaction.get(
              db.collection("bookings").where("tourId", "==", reference.id),
            );
            if (
              !startingNewDeparture
              && (!packageBookings.empty || !tourBookings.empty)
            ) {
              throw Object.assign(
                new Error("This package has booking history. Submit a reschedule request for admin review to change its departure date."),
                { status: 409 },
              );
            }
            const completedDepartureDate = String(tour.date || "").slice(0, 10);
            const departureAlreadyArchived = (
              Array.isArray(tour.completedDepartures)
                ? tour.completedDepartures
                : []
            ).some(
              (departure) =>
                String(departure.date || "").slice(0, 10)
                === completedDepartureDate,
            );
            transaction.update(reference, {
              date,
              scheduleStatus: date ? "Scheduled" : "Unscheduled",
              ...(tour.status === "Cancelled" && startingNewDeparture
                ? { status: "Active" }
                : {}),
              ...(tour.scheduleStatus === "Completed" && !departureAlreadyArchived
                ? {
                    completedDepartures: admin.firestore.FieldValue.arrayUnion({
                      departureId: randomUUID(),
                      date: completedDepartureDate,
                      name: tour.name || "Tour package",
                      place: tour.place || "",
                      completedAt:
                        tour.scheduleUpdatedAt
                        || admin.firestore.Timestamp.now(),
                      completedBy: tour.scheduleUpdatedBy || request.firebaseUser.uid,
                    }),
                  }
                : {}),
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          });
          return response.json({ updated: true });
        }

        if (action === "setDepartureStatus") {
          const status = request.body?.status;
          if (!["Scheduled", "Ongoing", "Completed"].includes(status)) {
            return response.status(400).json({
              error: "Choose a valid departure status.",
            });
          }
          const tour = await db.runTransaction(async (transaction) => {
            const tour = await loadOwnedPackage(
              transaction,
              reference,
              request.firebaseUser.uid,
            );
            if (
              !tour.date
              || (tour.status && tour.status !== "Active")
              || ["Archived", "Rejected", "Cancelled"].includes(tour.status)
              || tour.departureChangeRequest?.status === "Requested"
              || (
                tour.scheduleStatus === "Completed"
                && status !== "Completed"
              )
            ) {
              throw Object.assign(
                new Error(
                  "This departure cannot be updated while unscheduled, cancelled, unavailable, or awaiting admin review.",
                ),
                { status: 409 },
              );
            }
            transaction.update(reference, {
              scheduleStatus: status,
              scheduleUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
              scheduleUpdatedBy: request.firebaseUser.uid,
              ...(status === "Completed" && tour.scheduleStatus !== "Completed"
                ? {
                    completedDepartures: admin.firestore.FieldValue.arrayUnion({
                      departureId: randomUUID(),
                      date: String(tour.date).slice(0, 10),
                      name: tour.name || "Tour package",
                      place: tour.place || "",
                      completedAt: admin.firestore.Timestamp.now(),
                      completedBy: request.firebaseUser.uid,
                    }),
                  }
                : {}),
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            return tour;
          });
          let notifiedBookings = 0;
          if (status === "Completed") {
            try {
              notifiedBookings = await notifyCustomersOfCompletedDeparture({
                admin,
                db,
                tourId: reference.id,
                tour,
              });
            } catch (error) {
              console.error(
                "Departure completed, but customer completion notifications could not be saved:",
                error,
              );
              return response.status(500).json({
                error: "The departure was marked completed, but customer notifications could not be saved. Please retry the status update.",
                updated: true,
                notificationsSent: false,
              });
            }
          }
          return response.json({
            updated: true,
            ...(status === "Completed" ? { notifiedBookings } : {}),
          });
        }

        return response.status(400).json({ error: "Invalid package action." });
      } catch (error) {
        if (error.status) {
          return response.status(error.status).json({ error: error.message });
        }
        console.error("Unable to update operator tour package:", error);
        return response.status(500).json({
          error: "Unable to update this package. Please try again.",
        });
      }
    },
  );

  router.delete(
    "/api/operator/tours/:tourId",
    verifyFirebaseUser,
    requireOperator,
    async (request, response) => {
      const reference = db.collection("tourPackages").doc(request.params.tourId);
      try {
        await db.runTransaction(async (transaction) => {
          await loadOwnedPackage(
            transaction,
            reference,
            request.firebaseUser.uid,
          );
          const packageBookings = await transaction.get(
            db.collection("bookings").where("packageId", "==", reference.id),
          );
          const tourBookings = await transaction.get(
            db.collection("bookings").where("tourId", "==", reference.id),
          );
          if (!packageBookings.empty || !tourBookings.empty) {
            throw Object.assign(
              new Error("This package has booking history and cannot be deleted."),
              { status: 409 },
            );
          }
          transaction.delete(reference);
        });
        return response.json({ deleted: true });
      } catch (error) {
        if (error.status) {
          return response.status(error.status).json({ error: error.message });
        }
        console.error("Unable to delete operator tour package:", error);
        return response.status(500).json({
          error: "Unable to delete this package. Please try again.",
        });
      }
    },
  );

  return router;
}

module.exports = createOperatorToursRouter;
