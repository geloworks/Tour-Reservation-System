const operatorApiUrl =
  import.meta.env.VITE_STRIPE_SERVER_URL || "http://localhost:4242";
const OPERATOR_REQUEST_TIMEOUT_MS = 30000;

async function operatorRequest(user, path, options = {}) {
  const controller = new AbortController();
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = window.setTimeout(() => {
      controller.abort();
      reject(
        new Error(
          "Submitting is taking longer than expected. Check your connection and try again. If it continues, the application server may be unable to reach Firebase.",
        ),
      );
    }, OPERATOR_REQUEST_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      (async () => {
        const idToken = await user.getIdToken();
        if (controller.signal.aborted) {
          throw new Error("The request timed out.");
        }
        const response = await fetch(`${operatorApiUrl}${path}`, {
          ...options,
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
            ...options.headers,
          },
        });
        const responseText = await response.text();
        let data;
        try {
          data = responseText ? JSON.parse(responseText) : {};
        } catch {
          throw new Error(
            `The application server returned an unexpected response (HTTP ${response.status}). Restart or deploy the Express server with the latest routes, and check VITE_STRIPE_SERVER_URL.`,
          );
        }
        if (!response.ok) {
          throw new Error(data?.error || "The request could not be completed.");
        }
        return data;
      })(),
      timeout,
    ]);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function submitOperatorApplication(user, application) {
  return operatorRequest(user, "/api/operator-applications", {
    method: "POST",
    body: JSON.stringify(application),
  });
}

export async function loadOperatorApplications(user) {
  const data = await operatorRequest(user, "/api/admin/operator-applications");
  return data.applications;
}

export function reviewOperatorApplication(user, userId, decision) {
  return operatorRequest(
    user,
    `/api/admin/operator-applications/${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ decision }),
    },
  );
}

export function processBookingRefund(user, bookingId) {
  return operatorRequest(
    user,
    `/api/admin/bookings/${encodeURIComponent(bookingId)}/refund`,
    { method: "POST" },
  );
}
