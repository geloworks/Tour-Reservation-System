import { stripeServerUrl } from "./stripePayments.js";

const operatorApiUrl = stripeServerUrl;
const OPERATOR_REQUEST_TIMEOUT_MS = 30000;
const OPERATOR_DOCUMENT_MAX_BYTES = 1 * 1024 * 1024;
const OPERATOR_IMAGE_SOURCE_MAX_BYTES = 5 * 1024 * 1024;
const OPERATOR_COMPRESSED_IMAGE_MAX_BYTES = 100 * 1024;
const OPERATOR_INLINE_IMAGE_MAX_DATA_URL_LENGTH = 140000;
const OPERATOR_DOCUMENT_RULES = {
  validIdDocument: {
    folder: "valid-id",
    label: "Valid ID image",
    maxBytes: OPERATOR_DOCUMENT_MAX_BYTES,
    accepts: (file) => String(file.type || "").toLowerCase().startsWith("image/"),
  },
  businessPermitDocument: {
    folder: "business-permit",
    label: "Business permit image",
    maxBytes: OPERATOR_DOCUMENT_MAX_BYTES,
    accepts: (file) => String(file.type || "").toLowerCase().startsWith("image/"),
  },
};

function getSafeFileExtension(file) {
  const extension = String(file.name || "")
    .split(".")
    .pop()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return extension.slice(0, 10) || "bin";
}

function getCompressedImageName(file) {
  const baseName = String(file.name || "attachment")
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-z0-9_-]/gi, "-")
    .slice(0, 80)
    || "attachment";
  return `${baseName}.jpg`;
}

function compressOperatorImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read this image."));
    reader.onload = () => {
      const source = new Image();
      source.onerror = () => reject(new Error("Unable to open this image."));
      source.onload = () => {
        const sourceWidth = source.naturalWidth || source.width;
        const sourceHeight = source.naturalHeight || source.height;
        if (!sourceWidth || !sourceHeight) {
          reject(new Error("Unable to read the image dimensions."));
          return;
        }

        const initialScale = Math.min(1, 1600 / sourceWidth, 1600 / sourceHeight);
        let width = Math.max(1, Math.round(sourceWidth * initialScale));
        let height = Math.max(1, Math.round(sourceHeight * initialScale));
        let quality = 0.82;
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Unable to process this image."));
          return;
        }

        const render = () => {
          canvas.width = width;
          canvas.height = height;
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, width, height);
          context.drawImage(source, 0, 0, width, height);
          canvas.toBlob((blob) => {
            if (!blob) {
              reject(new Error("Unable to compress this image."));
              return;
            }
            if (blob.size < OPERATOR_COMPRESSED_IMAGE_MAX_BYTES) {
              resolve(
                new File([blob], getCompressedImageName(file), {
                  type: "image/jpeg",
                  lastModified: Date.now(),
                }),
              );
              return;
            }

            if (quality > 0.3) {
              quality = Math.max(0.3, quality - 0.08);
              render();
              return;
            }

            const nextWidth = Math.max(1, Math.floor(width * 0.85));
            const nextHeight = Math.max(1, Math.floor(height * 0.85));
            if (nextWidth === width && nextHeight === height) {
              reject(
                new Error(
                  "This image is too large after compression. Choose a smaller image.",
                ),
              );
              return;
            }
            width = nextWidth;
            height = nextHeight;
            quality = 0.82;
            render();
          }, "image/jpeg", quality);
        };

        render();
      };
      source.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function readOperatorFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to prepare this image."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

export function validateOperatorApplicationDocument(
  file,
  documentType,
  { allowImageCompression = false } = {},
) {
  const rule = OPERATOR_DOCUMENT_RULES[documentType];
  if (!rule) throw new Error("Choose a valid operator application document.");
  if (!file || typeof file.size !== "number" || file.size <= 0) {
    throw new Error(`Upload a ${rule.label.toLowerCase()}.`);
  }
  const isImage = String(file.type || "").toLowerCase().startsWith("image/");
  const maxBytes = allowImageCompression && isImage
    ? OPERATOR_IMAGE_SOURCE_MAX_BYTES
    : rule.maxBytes;
  const isSourceImageLimit = allowImageCompression && isImage;
  if (isSourceImageLimit ? file.size > maxBytes : file.size >= maxBytes) {
    if (isSourceImageLimit) {
      throw new Error("Images must be 5 MB or smaller so they can be compressed.");
    }
    throw new Error(`${rule.label} must be smaller than 1 MB.`);
  }
  if (!rule.accepts(file)) {
    throw new Error(
      documentType === "validIdDocument"
        ? "The valid ID must be an image file."
        : "The business permit must be an image file.",
    );
  }
  return rule;
}

export async function prepareOperatorApplicationDocument(file, documentType) {
  validateOperatorApplicationDocument(file, documentType, {
    allowImageCompression: true,
  });
  const isImage = String(file.type || "").toLowerCase().startsWith("image/");
  if (isImage && file.size >= OPERATOR_COMPRESSED_IMAGE_MAX_BYTES) {
    const compressedFile = await compressOperatorImage(file);
    validateOperatorApplicationDocument(compressedFile, documentType);
    return compressedFile;
  }
  return file;
}

export async function uploadOperatorApplicationDocument(user, file, documentType) {
  const preparedFile = await prepareOperatorApplicationDocument(file, documentType);
  const rule = validateOperatorApplicationDocument(preparedFile, documentType);

  const randomId = globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const filePath = `operatorApplications/${user.uid}/${rule.folder}/${randomId}.${getSafeFileExtension(preparedFile)}`;

  if (preparedFile.type.toLowerCase().startsWith("image/")) {
    const imageDataUrl = await readOperatorFileAsDataUrl(preparedFile);
    if (imageDataUrl.length > OPERATOR_INLINE_IMAGE_MAX_DATA_URL_LENGTH) {
      throw new Error("This image could not be compressed small enough. Choose a smaller image.");
    }
    return {
      name: String(file.name || "document").slice(0, 160),
      path: filePath,
      size: preparedFile.size,
      type: preparedFile.type || "image/jpeg",
      url: imageDataUrl,
    };
  }

  throw new Error("The document must be an image file.");
}

const EDITABLE_OPERATOR_TOUR_FIELDS = [
  "place",
  "placeName",
  "country",
  "placeId",
  "placeXid",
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
  "image",
  "imageAlt",
  "imageSource",
  "gallery",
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

export function updateOperatorApplicationDocuments(user, documents) {
  return operatorRequest(user, "/api/operator-applications/documents", {
    method: "PATCH",
    body: JSON.stringify(documents),
  }).then((result) => {
    if (result.updated !== true) {
      throw new Error("The server did not confirm the attachment update.");
    }
    return result;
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
  if (request?.type !== "reschedule") {
    return Promise.reject(
      new Error("Tour operators can only request departure rescheduling."),
    );
  }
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
