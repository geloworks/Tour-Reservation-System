const {
  bookingReservationReference,
  recordBookingWithinCapacity,
} = require("./bookingCapacity");
const {
  appendBookingNotifications,
  createBookingNotificationEvent,
} = require("./bookingNotificationHistory");

function recordPaidBooking({ admin, db, paymentIntent }) {
  const metadata = paymentIntent.metadata || {};
  const guests = Number(metadata.guests);
  const adults = Number(metadata.adults || 0);
  const children = Number(metadata.children || 0);
  const amount = Number(paymentIntent.amount_received) / 100;
  const savedRefundPercentage =
    metadata.cancellationRefundPercentage === undefined
    || metadata.cancellationRefundPercentage === ""
      ? Number.NaN
      : Number(metadata.cancellationRefundPercentage);
  const policyRefundPercentage = {
    flexible: 100,
    moderate: 75,
    strict: 50,
  }[String(metadata.cancellationPolicy || "").trim().toLowerCase()];
  const cancellationRefundPercentage = Number.isFinite(savedRefundPercentage)
    ? Math.min(Math.max(savedRefundPercentage, 0), 100)
    : policyRefundPercentage ?? 100;

  if (
    paymentIntent.status !== "succeeded"
    || String(paymentIntent.currency || "").toLowerCase() !== "php"
    || !metadata.userId
    || !metadata.tourId
    || !Number.isInteger(guests)
    || guests < 1
    || guests > 20
    || !Number.isFinite(amount)
    || amount <= 0
  ) {
    throw Object.assign(
      new Error("Stripe payment intent has invalid booking data."),
      { code: "INVALID_PAYMENT_BOOKING" },
    );
  }

  const bookingReference = db.collection("bookings").doc(paymentIntent.id);
  const reservationReference = bookingReservationReference(
    db,
    metadata.reservationId,
  );
  const activityReference = db
    .collection("activities")
    .doc(`booking_${paymentIntent.id}`);

  return db.runTransaction(async (transaction) => {
    const [bookingSnapshot, reservationSnapshot] = await Promise.all([
      transaction.get(bookingReference),
      reservationReference
        ? transaction.get(reservationReference)
        : Promise.resolve(null),
    ]);
    if (bookingSnapshot.exists) return paymentIntent.id;

    if (
      metadata.reservationId
      && (
        !reservationSnapshot?.exists
        || reservationSnapshot.data().userId !== metadata.userId
        || reservationSnapshot.data().tourId !== metadata.tourId
        || Number(reservationSnapshot.data().guests) !== guests
      )
    ) {
      throw Object.assign(
        new Error("Stripe payment intent has no matching booking reservation."),
        { code: "INVALID_PAYMENT_BOOKING" },
      );
    }

    await recordBookingWithinCapacity({
      admin,
      db,
      transaction,
      tourId: metadata.tourId,
      guests,
      reservationId: metadata.reservationId,
      userId: metadata.userId,
      departureDate: String(metadata.tourDate || "").slice(0, 10),
    });

    const createdAt = admin.firestore.FieldValue.serverTimestamp();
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
      ...(adults > 0 ? { adults, children } : {}),
      amount,
      cancellationPolicy: metadata.cancellationPolicy || "",
      cancellationRefundPercentage,
      notes: metadata.notes || "",
      status: "Pending",
      paymentStatus: "Paid",
      paymentProvider: "stripe",
      paymentIntentId: paymentIntent.id,
      paidAt: createdAt,
      createdAt,
      ...appendBookingNotifications(
        admin,
        createBookingNotificationEvent(admin, {
          eventId: `payment-${paymentIntent.id}`,
          type: "payment",
          title: "Payment received",
          message: `Your payment for ${metadata.tourName || "your tour"} was successful and your booking was received.`,
          status: "Paid",
        }),
      ),
    });
    transaction.create(activityReference, {
      userId: metadata.userId,
      userName: metadata.customerName || metadata.customerEmail || "Customer",
      userEmail: metadata.customerEmail || "",
      type: "booking_paid",
      description: `Booked ${metadata.tourName || "a tour package"}`,
      createdAt,
    });
    if (reservationReference) {
      transaction.set(
        reservationReference,
        {
          status: "confirmed",
          confirmedAt: createdAt,
          updatedAt: createdAt,
        },
        { merge: true },
      );
    }
    return paymentIntent.id;
  });
}

module.exports = recordPaidBooking;
