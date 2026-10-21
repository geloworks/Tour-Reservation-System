async function refundOverCapacityPayment(stripe, paymentIntent) {
  return stripe.refunds.create(
    {
      payment_intent: paymentIntent.id,
      metadata: {
        reason: "booking_capacity_exceeded",
      },
    },
    {
      idempotencyKey: `capacity-refund-${paymentIntent.id}`,
    },
  );
}

module.exports = refundOverCapacityPayment;
