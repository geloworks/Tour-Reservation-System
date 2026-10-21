const express = require("express");

const EDITABLE_PACKAGE_FIELDS = [
  "destination",
  "name",
  "price",
  "days",
  "capacity",
  "itineraries",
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
        if (action === "update") {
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
            transaction.update(reference, {
              ...packageData,
              date: tour.date || "",
              scheduleStatus: tour.date ? "Scheduled" : "Unscheduled",
              status: "Pending",
              reviewedAt: admin.firestore.FieldValue.delete(),
              reviewedBy: admin.firestore.FieldValue.delete(),
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          });
          return response.json({ updated: true });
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
            const packageBookings = await transaction.get(
              db.collection("bookings").where("packageId", "==", reference.id),
            );
            const tourBookings = await transaction.get(
              db.collection("bookings").where("tourId", "==", reference.id),
            );
            if (!packageBookings.empty || !tourBookings.empty) {
              throw Object.assign(
                new Error("Departure dates cannot be changed or removed after bookings exist."),
                { status: 409 },
              );
            }
            transaction.update(reference, {
              date,
              scheduleStatus: date ? "Scheduled" : "Unscheduled",
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          });
          return response.json({ updated: true });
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
