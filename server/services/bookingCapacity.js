const RESERVATION_DURATION_MS = 30 * 60 * 1000;

function bookingConsumesCapacity(booking) {
  const status = String(booking.status || "").toLowerCase();
  return !["cancelled", "declined", "completed"].includes(status)
    && booking.cancellationStatus !== "Approved"
    && !["refunded", "partially refunded"].includes(
      String(booking.paymentStatus || "").toLowerCase(),
    );
}

function getBookedGuestCount(bookings) {
  const uniqueBookings = new Map();
  bookings.forEach((booking) => uniqueBookings.set(booking.id, booking));
  return [...uniqueBookings.values()].reduce(
    (total, booking) => {
      if (!bookingConsumesCapacity(booking)) return total;
      const guests = Number(booking.guests);
      return total + (Number.isFinite(guests) && guests > 0 ? guests : 1);
    },
    0,
  );
}

function expirationMillis(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value?.toDate === "function") return value.toDate().getTime();
  if (value instanceof Date) return value.getTime();
  return Number.NaN;
}

function getReservedGuestCount(reservations, now, excludedReservationId) {
  return reservations.docs.reduce((total, reservation) => {
    if (reservation.id === excludedReservationId) return total;
    const data = reservation.data();
    if (
      data.status !== "reserved"
      || expirationMillis(data.expiresAt) <= now
    ) {
      return total;
    }
    const guests = Number(data.guests);
    return total + (Number.isFinite(guests) && guests > 0 ? guests : 1);
  }, 0);
}

function capacityError() {
  return Object.assign(
    new Error("This tour has no remaining guest capacity."),
    { code: "BOOKING_CAPACITY_EXCEEDED" },
  );
}

async function readCapacityTransaction({
  transaction,
  db,
  tourId,
}) {
  const bookingQueries = [
    db.collection("bookings").where("packageId", "==", tourId),
    db.collection("bookings").where("tourId", "==", tourId),
  ];
  const reservationQuery = db
    .collection("bookingReservations")
    .where("tourId", "==", tourId);
  const snapshots = await Promise.all([
    ...bookingQueries.map((bookingQuery) => transaction.get(bookingQuery)),
    transaction.get(reservationQuery),
  ]);
  const bookings = snapshots.slice(0, 2).flatMap((snapshot) =>
    snapshot.docs.map((item) => ({ ...item.data(), id: item.id })),
  );
  return {
    bookedGuests: getBookedGuestCount(bookings),
    reservations: snapshots[2],
    bookings,
  };
}

async function reserveBookingCapacity({
  admin,
  db,
  tourId,
  userId,
  draftId,
  guests,
}) {
  const reservationId = `${userId}_${draftId}`;
  const reservationReference = db
    .collection("bookingReservations")
    .doc(reservationId);
  const packageReference = db.collection("tourPackages").doc(tourId);
  const lockReference = db
    .collection("bookingCapacityLocks")
    .doc(tourId);

  const tour = await db.runTransaction(async (transaction) => {
    const [lockSnapshot, tourSnapshot, reservationSnapshot] =
      await Promise.all([
        transaction.get(lockReference),
        transaction.get(packageReference),
        transaction.get(reservationReference),
      ]);
    if (!tourSnapshot.exists) {
      throw Object.assign(new Error("The selected tour was not found."), {
        code: "TOUR_NOT_FOUND",
      });
    }
    const currentTour = tourSnapshot.data();
    if (currentTour.status && currentTour.status !== "Active") {
      throw Object.assign(
        new Error("This tour is not currently available for booking."),
        { code: "TOUR_UNAVAILABLE" },
      );
    }
    const departureDate = String(currentTour.date || "").slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (
      currentTour.scheduleStatus === "Completed"
      || !departureDate
      || departureDate < today
    ) {
      throw Object.assign(
        new Error("This departure is completed or has already passed and is no longer available for booking."),
        { code: "TOUR_UNAVAILABLE" },
      );
    }

    const { bookedGuests, reservations, bookings } = await readCapacityTransaction({
      transaction,
      db,
      tourId,
    });
    const now = Date.now();
    const duplicateBooking = bookings.some((booking) => {
      const bookingDate = String(booking.tourDate || "").slice(0, 10);
      return booking.userId === userId
        && bookingDate === departureDate
        && bookingConsumesCapacity(booking);
    });
    const activeReservation = reservations.docs.find((reservation) => {
      const data = reservation.data();
      return data.userId === userId
        && data.status === "reserved"
        && expirationMillis(data.expiresAt) > now
        && String(data.departureDate || departureDate).slice(0, 10)
          === departureDate;
    });
    if (duplicateBooking) {
      throw Object.assign(
        new Error("You already have an active booking for this tour departure. Check My bookings instead of booking again."),
        { code: "DUPLICATE_ACTIVE_BOOKING" },
      );
    }
    const reservationToUse = activeReservation || {
      id: reservationId,
      data: () => reservationSnapshot.data() || {},
    };
    const reservationData = reservationToUse.data();
    const reservedGuests = getReservedGuestCount(
      reservations,
      now,
      reservationToUse.id,
    );
    const reservationGuests =
      reservationData.paymentIntentId && reservationData.guests
        ? Number(reservationData.guests)
        : guests;
    const capacity = Number(currentTour.capacity);
    if (Number.isInteger(capacity)) {
      if (bookedGuests + reservedGuests + reservationGuests > capacity) {
        throw capacityError();
      }
    }

    const lockVersion = Number(lockSnapshot.data()?.version || 0);
    transaction.set(lockReference, {
      version: lockVersion + 1,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    transaction.set(
      db.collection("bookingReservations").doc(reservationToUse.id),
      {
        reservationId: reservationToUse.id,
        userId,
        tourId,
        departureDate,
        guests: reservationGuests,
        status: "reserved",
        expiresAt: admin.firestore.Timestamp.fromMillis(
          Date.now() + RESERVATION_DURATION_MS,
        ),
        ...(reservationData.status === "reserved" && reservationData.paymentIntentId
          ? { paymentIntentId: reservationData.paymentIntentId }
          : { paymentIntentId: admin.firestore.FieldValue.delete() }
        ),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return {
      tour: currentTour,
      reservationId: reservationToUse.id,
      paymentIntentId:
        reservationData.status === "reserved"
          ? reservationData.paymentIntentId || ""
          : "",
      guests: reservationGuests,
    };
  });

  return tour;
}

async function recordBookingWithinCapacity({
  admin,
  db,
  transaction,
  tourId,
  guests,
  reservationId,
  userId,
  departureDate,
}) {
  const packageReference = db.collection("tourPackages").doc(tourId);
  const lockReference = db.collection("bookingCapacityLocks").doc(tourId);
  const [lockSnapshot, tourSnapshot] = await Promise.all([
    transaction.get(lockReference),
    transaction.get(packageReference),
  ]);
  if (!tourSnapshot.exists) throw capacityError();
  const { bookedGuests, reservations, bookings } = await readCapacityTransaction({
    transaction,
    db,
    tourId,
  });
  const duplicateBooking = bookings.some((booking) =>
    booking.userId === userId
    && String(booking.tourDate || "").slice(0, 10) === departureDate
    && bookingConsumesCapacity(booking),
  );
  const duplicateReservation = reservations.docs.some((reservation) => {
    if (reservation.id === reservationId) return false;
    const data = reservation.data();
    return data.userId === userId
      && data.status === "reserved"
      && expirationMillis(data.expiresAt) > Date.now()
      && String(data.departureDate || departureDate).slice(0, 10)
        === departureDate;
  });
  if (duplicateBooking || duplicateReservation) {
    throw Object.assign(
      new Error("You already have an active booking for this tour departure."),
      { code: "DUPLICATE_ACTIVE_BOOKING" },
    );
  }
  const capacity = Number(tourSnapshot.data().capacity);
  if (Number.isInteger(capacity)) {
    const reservedGuests = getReservedGuestCount(
      reservations,
      Date.now(),
      reservationId,
    );
    if (bookedGuests + reservedGuests + guests > capacity) {
      throw capacityError();
    }
  }
  transaction.set(lockReference, {
    version: Number(lockSnapshot.data()?.version || 0) + 1,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

function bookingReservationReference(db, reservationId) {
  return reservationId
    ? db.collection("bookingReservations").doc(reservationId)
    : null;
}

module.exports = {
  RESERVATION_DURATION_MS,
  bookingReservationReference,
  getBookedGuestCount,
  getReservedGuestCount,
  readCapacityTransaction,
  recordBookingWithinCapacity,
  reserveBookingCapacity,
};
