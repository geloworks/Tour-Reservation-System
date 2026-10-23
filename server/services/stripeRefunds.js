async function planBookingRefunds(stripe, booking, amount) {
  const paymentIntentIds = [
    ...new Set([
      ...(Array.isArray(booking.paymentIntentIds)
        ? booking.paymentIntentIds
        : []),
      ...(booking.paymentIntentId ? [booking.paymentIntentId] : []),
    ]),
  ];
  let remaining = amount;
  const plan = [];

  for (const paymentIntentId of paymentIntentIds) {
    const [paymentIntent, refunds] = await Promise.all([
      stripe.paymentIntents.retrieve(paymentIntentId),
      stripe.refunds.list({ payment_intent: paymentIntentId, limit: 100 }),
    ]);
    const alreadyRefunded = refunds.data.reduce(
      (total, refund) =>
        ["failed", "canceled"].includes(refund.status)
          ? total
          : total + Number(refund.amount || 0),
      0,
    );
    const available = Math.max(
      0,
      Number(paymentIntent.amount_received || 0) - alreadyRefunded,
    );
    const refundAmount = Math.min(remaining, available);
    if (refundAmount > 0) {
      plan.push({ paymentIntentId, amount: refundAmount });
      remaining -= refundAmount;
    }
    if (remaining === 0) break;
  }

  if (remaining > 0) {
    throw Object.assign(
      new Error("The refundable balance across this booking's Stripe payments is insufficient."),
      { code: "INSUFFICIENT_REFUNDABLE_BALANCE" },
    );
  }
  return plan;
}

module.exports = planBookingRefunds;
