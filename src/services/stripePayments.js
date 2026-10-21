export const stripeServerUrl =
  import.meta.env.VITE_STRIPE_SERVER_URL
  || (import.meta.env.DEV ? "http://localhost:4242" : "");

export async function recordSuccessfulPayment(user, paymentIntentId) {
  if (!stripeServerUrl) {
    throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
  }
  const idToken = await user.getIdToken();
  let response;
  try {
    response = await fetch(`${stripeServerUrl}/api/confirm-payment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paymentIntentId }),
    });
  } catch (error) {
    throw new Error(
      `Payment succeeded, but we could not reach the booking server at ${stripeServerUrl}. Verify VITE_STRIPE_SERVER_URL, the server is running, and its FRONTEND_URL allows this site. The Stripe webhook may still record the booking.`,
      { cause: error },
    );
  }
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      data?.error || "Payment succeeded, but the booking could not be recorded yet.",
    );
  }
}
