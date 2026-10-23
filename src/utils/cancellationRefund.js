const POLICY_REFUND_PERCENTAGES = {
  flexible: 100,
  moderate: 75,
  strict: 50,
};

export function getCancellationRefundPercentage(booking) {
  if (
    booking?.cancellationRefundPercentage !== null
    && booking?.cancellationRefundPercentage !== undefined
    && booking.cancellationRefundPercentage !== ""
  ) {
    const configuredPercentage = Number(booking.cancellationRefundPercentage);
    if (Number.isFinite(configuredPercentage)) {
      return Math.min(Math.max(configuredPercentage, 0), 100);
    }
  }

  const policy = String(booking?.cancellationPolicy || "").trim().toLowerCase();
  return POLICY_REFUND_PERCENTAGES[policy] ?? 100;
}

export function calculateCancellationRefund(booking) {
  const amountInCents = Math.round(Number(booking?.amount || 0) * 100);
  const percentage = getCancellationRefundPercentage(booking);
  return {
    percentage,
    amount: Math.round(amountInCents * percentage / 100) / 100,
  };
}
