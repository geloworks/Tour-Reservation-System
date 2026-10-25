import { stripeServerUrl } from "./stripePayments.js";

const operatorApiUrl = stripeServerUrl;
const OPERATOR_REQUEST_TIMEOUT_MS = 30000;
const EDITABLE_OPERATOR_TOUR_FIELDS = [
  "place",
  "placeName",
  "country",
  "placeId",
  "latitude",
  "longitude",
  "lat",
  "lng",
  "name",
  "category",
  "categoryId",
  "description",
  "price",
  "days",
  "capacity",
  "itineraries",
  "inclusions",
  "exclusions",
  "rules",
  "cancellationPolicy",
  "cancellationRefundPercentage",
  "bookingDeadlineDays",
  "adultPrice",
  "childPrice",
  "fees",
  "discount",
  "meetingPoint",
];

export async function getPublicOperatorNames(operatorIds) {
  const uniqueIds = [...new Set(operatorIds.filter(Boolean))];
  if (!uniqueIds.length) return {};
  if (!operatorApiUrl) {
    throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
  }

  const batches = [];
  for (let index = 0; index < uniqueIds.length; index += 100) {
    batches.push(uniqueIds.slice(index, index + 100));
  }
  const results = await Promise.all(
    batches.map(async (batch) => {
      const response = await fetch(
        `${operatorApiUrl}/api/public/operators?ids=${encodeURIComponent(batch.join(","))}`,
      ).catch((error) => {
        throw new Error(
          `Unable to reach the application server at ${operatorApiUrl}. Check that the Express server is running and VITE_STRIPE_SERVER_URL points to it.`,
          { cause: error },
        );
      });
      const data = await response.json();
      if (!response.ok || !data?.operators) {
        throw new Error(data?.error || "Unable to load tour operator names.");
      }
      return data.operators;
    }),
  );
  return Object.assign({}, ...results);
}

async function operatorRequest(user, path, options = {}) {
  if (!operatorApiUrl) {
    throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
  }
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
        }).catch((error) => {
          if (controller.signal.aborted) throw error;
          throw new Error(
            `Unable to reach the application server at ${operatorApiUrl}. Check that the Express server is running, VITE_STRIPE_SERVER_URL points to it, and FRONTEND_URL allows this site.`,
            { cause: error },
          );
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
          const serverMessage =
            typeof data?.error === "string"
              ? data.error
              : typeof data?.message === "string"
                ? data.message
                : "";
          if (
            response.status === 400
            && serverMessage === "Invalid package action."
          ) {
            throw new Error(
              "The application server is outdated and does not support package approval submissions. Restart it from this project's server folder or deploy the latest server code, then try again.",
            );
          }
          if (!serverMessage || serverMessage === "The request could not be completed.") {
            console.error("Operator API request failed without a server error message:", {
              path,
              status: response.status,
            });
            throw new Error(
              `The application server could not complete this request (HTTP ${response.status}). Restart or deploy the latest server code. If the error continues, check the server logs for the underlying cause.`,
            );
          }
          throw new Error(serverMessage);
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

export function updateOperatorTour(user, tourId, packageData) {
  const editablePackageData = Object.fromEntries(
    EDITABLE_OPERATOR_TOUR_FIELDS
      .filter((field) =>
        Object.prototype.hasOwnProperty.call(packageData, field),
      )
      .map((field) => [field, packageData[field]]),
  );
  return operatorRequest(
    user,
    `/api/operator/tours/${encodeURIComponent(tourId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        action: "submitChanges",
        packageData: editablePackageData,
      }),
    },
  ).then((result) => {
    if (result.pendingChanges !== true) {
      throw new Error(
        "The application server does not support package approval submissions yet. Restart or deploy the latest Express server, then try again.",
      );
    }
    return result;
  });
}

export function scheduleOperatorTour(user, tourId, date) {
  return operatorRequest(
    user,
    `/api/operator/tours/${encodeURIComponent(tourId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ action: "schedule", date }),
    },
  );
}

export function setOperatorDepartureStatus(user, tourId, status) {
  return operatorRequest(
    user,
    `/api/operator/tours/${encodeURIComponent(tourId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ action: "setDepartureStatus", status }),
    },
  ).then((result) => {
    if (result.updated !== true) {
      throw new Error("The server did not confirm the departure status update.");
    }
    return result;
  });
}

export function requestOperatorDepartureChange(user, tourId, request) {
  return operatorRequest(
    user,
    `/api/operator/tours/${encodeURIComponent(tourId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ action: "requestDepartureChange", request }),
    },
  ).then((result) => {
    if (result.requested !== true) {
      throw new Error(
        "The application server did not confirm the departure request. Restart or deploy the latest Express server, then try again.",
      );
    }
    return result;
  });
}

export function reviewBookingModification(user, bookingId, decision) {
  return operatorRequest(
    user,
    `/api/operator/bookings/${encodeURIComponent(bookingId)}/modification`,
    {
      method: "POST",
      body: JSON.stringify({ decision }),
    },
  );
}

export function deleteOperatorTour(user, tourId) {
  return operatorRequest(
    user,
    `/api/operator/tours/${encodeURIComponent(tourId)}`,
    { method: "DELETE" },
  );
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

export function updateAdminUserProfile(user, userId, profile) {
  return operatorRequest(
    user,
    `/api/admin/users/${encodeURIComponent(userId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(profile),
    },
  ).then((result) => {
    if (result.updated !== true) {
      throw new Error("The server did not confirm the user profile update.");
    }
    return result;
  });
}

export function processBookingRefund(user, bookingId) {
  return operatorRequest(
    user,
    `/api/admin/bookings/${encodeURIComponent(bookingId)}/refund`,
    { method: "POST" },
  );
}
