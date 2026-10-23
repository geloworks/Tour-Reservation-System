async function refundRejectedBookingPayment(
  stripe,
  paymentIntent,
  reason = "booking_capacity_exceeded",
) {
  return stripe.refunds.create(
    {
      payment_intent: paymentIntent.id,
      metadata: {
        reason,
      },
    },
    {
      idempotencyKey: reason === "booking_capacity_exceeded"
        ? `capacity-refund-${paymentIntent.id}`
        : `${reason}-refund-${paymentIntent.id}`,
    },
  );
}

module.exports = refundRejectedBookingPayment;
