function recordPaidBooking({ admin, db, paymentIntent }) {
  const metadata = paymentIntent.metadata || {};
  const guests = Number(metadata.guests);
  const adults = Number(metadata.adults || 0);
  const children = Number(metadata.children || 0);
  const amount = Number(paymentIntent.amount_received) / 100;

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
  const activityReference = db
    .collection("activities")
    .doc(`booking_${paymentIntent.id}`);

  return db.runTransaction(async (transaction) => {
    const bookingSnapshot = await transaction.get(bookingReference);
    if (bookingSnapshot.exists) return paymentIntent.id;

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
      cancellationRefundPercentage:
        Number(metadata.cancellationRefundPercentage) || 100,
      notes: metadata.notes || "",
      status: "Pending",
      paymentStatus: "Paid",
      paymentProvider: "stripe",
      paymentIntentId: paymentIntent.id,
      paidAt: createdAt,
      createdAt,
    });
    transaction.create(activityReference, {
      userId: metadata.userId,
      userName: metadata.customerName || metadata.customerEmail || "Customer",
      userEmail: metadata.customerEmail || "",
      type: "booking_paid",
      description: `Booked ${metadata.tourName || "a tour package"}`,
      createdAt,
    });
    return paymentIntent.id;
  });
}

module.exports = recordPaidBooking;
