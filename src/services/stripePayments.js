export const stripeServerUrl = import.meta.env.DEV
  ? window.location.origin
  : import.meta.env.VITE_STRIPE_SERVER_URL || "";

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
  return data;
}

export async function submitTourReview(user, bookingId, rating, comment) {
  if (!stripeServerUrl) {
    throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
  }
  const idToken = await user.getIdToken();
  let response;
  try {
    response = await fetch(`${stripeServerUrl}/api/customer/reviews`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ bookingId, rating, comment }),
    });
  } catch (error) {
    throw new Error(
      `Unable to reach the application server at ${stripeServerUrl}. Check that the Express server is running and VITE_STRIPE_SERVER_URL points to it.`,
      { cause: error },
    );
  }
  const data = await response.json();
  if (!response.ok || data?.submitted !== true) {
    throw new Error(data?.error || "Unable to submit your review.");
  }
  return data;
}

export async function getReviewVotes(user, reviewIds) {
  if (!stripeServerUrl) {
    throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
  }
  if (!reviewIds.length) return {};
  const idToken = await user.getIdToken();
  let response;
  try {
    response = await fetch(`${stripeServerUrl}/api/customer/reviews/helpful-votes`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ reviewIds }),
    });
  } catch (error) {
    throw new Error(
      `Unable to reach the application server at ${stripeServerUrl}. Check that the Express server is running and VITE_STRIPE_SERVER_URL points to it.`,
      { cause: error },
    );
  }
  const data = await response.json();
  if (!response.ok || !data?.votes) {
    throw new Error(data?.error || "Unable to load helpful votes.");
  }
  return data.votes;
}

export async function toggleReviewVote(user, reviewId, vote) {
  if (!stripeServerUrl) {
    throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
  }
  const idToken = await user.getIdToken();
  let response;
  try {
    response = await fetch(
      `${stripeServerUrl}/api/customer/reviews/${encodeURIComponent(reviewId)}/vote`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ vote }),
      },
    );
  } catch (error) {
    throw new Error(
      `Unable to reach the application server at ${stripeServerUrl}. Check that the Express server is running and VITE_STRIPE_SERVER_URL points to it.`,
      { cause: error },
    );
  }
  const data = await response.json();
  if (!response.ok || data?.updated !== true) {
    throw new Error(data?.error || "Unable to update your review vote.");
  }
  return data;
}
