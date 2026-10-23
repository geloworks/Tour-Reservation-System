const {
  appendBookingNotifications,
  createBookingNotificationEvent,
} = require("./bookingNotificationHistory");

function modificationError(message, code = "INVALID_MODIFICATION") {
  return Object.assign(new Error(message), { code });
}

function activeBooking(booking) {
  return !["cancelled", "declined", "completed"].includes(
    String(booking.status || "").toLowerCase(),
  )
    && booking.cancellationStatus !== "Approved"
    && !["refunded", "partially refunded", "refund pending"].includes(
      String(booking.paymentStatus || "").toLowerCase(),
    );
}

function getBookingAmount(tour, changes) {
  const guests = Number(changes.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
    throw modificationError("The requested guest count is invalid.");
  }
  const adults = Number(changes.adults);
  const children = Number(changes.children || 0);
  if (
    changes.adults !== undefined
    && (
      !Number.isInteger(adults)
      || adults < 1
      || !Number.isInteger(children)
      || children < 0
      || adults + children !== guests
    )
  ) {
    throw modificationError("The requested adult and child counts are invalid.");
  }

  let subtotal;
  if (Number.isFinite(Number(tour.adultPrice))) {
    const childPrice = Number.isFinite(Number(tour.childPrice))
      ? Number(tour.childPrice)
      : Number(tour.adultPrice);
    const fees = Array.isArray(tour.fees) ? tour.fees : [];
    const feePerGuest = fees.reduce(
      (total, fee) => total + Number(fee.amount || 0),
      0,
    );
    subtotal =
      Number(tour.adultPrice) * (changes.adults === undefined ? guests : adults)
      + childPrice * (changes.adults === undefined ? 0 : children)
      + feePerGuest * guests;
  } else {
    subtotal = Number(tour.price) * guests;
  }
  const discountValue = Number(tour.discount?.value || 0);
  const total = tour.discount?.type === "percent"
    ? subtotal * (1 - Math.min(Math.max(discountValue, 0), 100) / 100)
    : subtotal - discountValue;
  if (!Number.isFinite(total) || total <= 0) {
    throw modificationError("The updated booking price is invalid.");
  }
  return Math.round(total * 100) / 100;
}

function formatPeso(amount) {
  return Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function createModificationNotification(admin, booking, title, message, status) {
  return createBookingNotificationEvent(admin, {
    type: "modification",
    title,
    message,
    status,
  });
}

async function applyModificationPayment({
  admin,
  db,
  paymentIntent,
}) {
  const metadata = paymentIntent.metadata || {};
  if (
    paymentIntent.status !== "succeeded"
    || String(paymentIntent.currency || "").toLowerCase() !== "php"
    || metadata.kind !== "modification_balance"
    || !metadata.bookingId
    || !metadata.modificationRequestId
    || !metadata.userId
  ) {
    throw modificationError(
      "The modification payment has invalid booking data.",
      "INVALID_MODIFICATION_PAYMENT",
    );
  }

  const bookingReference = db.collection("bookings").doc(metadata.bookingId);
  return db.runTransaction(async (transaction) => {
    const bookingSnapshot = await transaction.get(bookingReference);
    if (!bookingSnapshot.exists) {
      throw modificationError("The booking was not found.", "BOOKING_NOT_FOUND");
    }
    const booking = bookingSnapshot.data();
    const request = booking.modificationRequest || {};
    if (booking.userId !== metadata.userId) {
      throw modificationError("This payment belongs to another account.", "FORBIDDEN");
    }
    if (
      request.requestId !== metadata.modificationRequestId
      || request.status !== "Approved"
      || request.paymentAdjustmentStatus !== "Payment due"
    ) {
      if (request.paymentIntentId === paymentIntent.id) return metadata.bookingId;
      throw modificationError(
        "This modification payment is no longer due.",
        "MODIFICATION_NOT_PAYABLE",
      );
    }
    if (Number(paymentIntent.amount_received) !== Math.round(
      Number(request.paymentDifference || 0) * 100,
    )) {
      throw modificationError(
        "The payment amount does not match the remaining balance.",
        "INVALID_MODIFICATION_PAYMENT",
      );
    }

    const changes = request.changes || {};
    const timestamp = admin.firestore.FieldValue.serverTimestamp();
    const event = createModificationNotification(
      admin,
      booking,
      "Modification payment received",
      `Your remaining balance of PHP ${formatPeso(request.paymentDifference)} for ${booking.tourName || "your tour"} was paid. Your updated booking is confirmed.`,
      "Paid",
    );
    const paymentIntentIds = Array.isArray(booking.paymentIntentIds)
      ? booking.paymentIntentIds
      : booking.paymentIntentId ? [booking.paymentIntentId] : [];
    if (!paymentIntentIds.includes(paymentIntent.id)) {
      paymentIntentIds.push(paymentIntent.id);
    }
    transaction.update(bookingReference, {
      tourDate: changes.tourDate,
      guests: Number(changes.guests),
      ...(changes.adults !== undefined
        ? { adults: Number(changes.adults), children: Number(changes.children || 0) }
        : {}),
      notes: String(changes.notes || ""),
      amount: Number(request.revisedAmount),
      paymentStatus: "Paid",
      paymentIntentIds,
      "modificationRequest.paymentAdjustmentStatus": "Paid",
      "modificationRequest.paymentIntentId": paymentIntent.id,
      "modificationRequest.paymentPaidAt": timestamp,
      "modificationRequest.appliedChanges": changes,
      "modificationRequest.notification": {
        status: "Paid",
        title: event.title,
        message: event.message,
        updatedAt: timestamp,
      },
      ...appendBookingNotifications(admin, event),
      updatedAt: timestamp,
    });
    return metadata.bookingId;
  });
}

async function finalizeModificationRefund({
  admin,
  db,
  bookingReference,
  refund,
}) {
  const bookingSnapshot = await bookingReference.get();
  if (!bookingSnapshot.exists) return;
  const booking = bookingSnapshot.data();
  const request = booking.modificationRequest || {};
  if (
    request.requestId !== refund.metadata?.modificationRequestId
    || request.paymentAdjustmentStatus !== "Refund processing"
    || !["succeeded", "failed"].includes(String(refund.status || ""))
  ) {
    return;
  }
  const refundSucceeded = refund.status === "succeeded";
  const timestamp = admin.firestore.FieldValue.serverTimestamp();
  const refundedAmount = Number(refund.amount || 0) / 100;
  const event = createModificationNotification(
    admin,
    booking,
    refundSucceeded ? "Modification refund processed" : "Modification refund failed",
    refundSucceeded
      ? `A refund of PHP ${formatPeso(refundedAmount)} for your approved booking change has been processed. Your updated booking is confirmed.`
      : `The refund for your approved booking change could not be processed. Please contact support.`,
    refundSucceeded ? "Refunded" : "Failed",
  );
  await db.runTransaction(async (transaction) => {
    const latestSnapshot = await transaction.get(bookingReference);
    if (!latestSnapshot.exists) return;
    const latest = latestSnapshot.data();
    const latestRequest = latest.modificationRequest || {};
    if (
      latestRequest.requestId !== request.requestId
      || latestRequest.paymentAdjustmentStatus !== "Refund processing"
    ) return;
    if (refundSucceeded) {
      const changes = latestRequest.changes || {};
      transaction.update(bookingReference, {
        tourDate: changes.tourDate,
        guests: Number(changes.guests),
        ...(changes.adults !== undefined
          ? { adults: Number(changes.adults), children: Number(changes.children || 0) }
          : {}),
        notes: String(changes.notes || ""),
        amount: Number(latestRequest.revisedAmount),
        paymentStatus: "Paid",
        refundedAmount: Number(latest.refundedAmount || 0) + refundedAmount,
        "modificationRequest.paymentAdjustmentStatus": "Refunded",
        "modificationRequest.refundId": refund.id,
        "modificationRequest.refundStatus": refund.status,
        "modificationRequest.refundedAt": timestamp,
        "modificationRequest.appliedChanges": changes,
        "modificationRequest.notification": {
          status: "Refunded",
          title: event.title,
          message: event.message,
          updatedAt: timestamp,
        },
        ...appendBookingNotifications(admin, event),
        updatedAt: timestamp,
      });
    } else {
      transaction.update(bookingReference, {
        "modificationRequest.paymentAdjustmentStatus": "Refund failed",
        "modificationRequest.notification": {
          status: "Failed",
          title: event.title,
          message: event.message,
          updatedAt: timestamp,
        },
        ...appendBookingNotifications(admin, event),
        updatedAt: timestamp,
      });
    }
  });
}

module.exports = {
  activeBooking,
  applyModificationPayment,
  createModificationNotification,
  finalizeModificationRefund,
  formatPeso,
  getBookingAmount,
  modificationError,
};
