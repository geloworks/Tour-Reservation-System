const express = require("express");

const MAX_LENGTHS = {
  businessName: 120,
  phone: 40,
  location: 160,
  experience: 120,
  description: 2000,
};
const DOCUMENT_RULES = {
  validIdDocument: {
    folder: "valid-id",
    maxBytes: 1 * 1024 * 1024,
    label: "a valid ID image",
  },
  businessPermitDocument: {
    folder: "business-permit",
    maxBytes: 1 * 1024 * 1024,
    label: "a business permit image",
  },
};
const MAX_INLINE_DOCUMENT_URL_LENGTH = 140000;

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function isAllowedDocumentType(documentType, type) {
  const normalizedType = String(type || "").toLowerCase();
  return ["validIdDocument", "businessPermitDocument"].includes(documentType)
    && normalizedType.startsWith("image/");
}

function parseInlineDocumentUrl(url) {
  if (!url || url.length > MAX_INLINE_DOCUMENT_URL_LENGTH) return null;
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(url);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    size: Buffer.from(match[2], "base64").length,
  };
}

function cleanDocument(value, userId, documentType) {
  const rule = DOCUMENT_RULES[documentType];
  if (!rule || !value || typeof value !== "object" || Array.isArray(value)) return null;

  const name = cleanText(value.name, 160);
  const path = cleanText(value.path, 512);
  const type = cleanText(value.type, 120).toLowerCase();
  const url = typeof value.url === "string" ? value.url.trim() : "";
  const size = Number(value.size);
  const inlineDocument = parseInlineDocumentUrl(url);
  if (
    !name
    || !path.startsWith(`operatorApplications/${userId}/${rule.folder}/`)
    || !inlineDocument
    || inlineDocument.mimeType !== type
    || inlineDocument.size !== size
    || !Number.isFinite(size)
    || size <= 0
    || size >= rule.maxBytes
    || !isAllowedDocumentType(documentType, type)
  ) {
    return null;
  }

  return { name, path, size, type, url };
}

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

function serializeTimestamp(timestamp) {
  return timestamp?.toDate?.().toISOString() || null;
}

function createOperatorApplicationsRouter({
  admin,
  db,
  verifyFirebaseUser,
}) {
  const router = express.Router();

  router.get("/api/public/operators", async (request, response) => {
    const operatorIds = String(request.query.ids || "")
      .split(",")
      .filter(Boolean);
    if (
      !operatorIds.length
      || operatorIds.length > 100
      || operatorIds.some((userId) => !/^[A-Za-z0-9_-]{1,128}$/.test(userId))
    ) {
      return response.status(400).json({ error: "Invalid operator list." });
    }

    try {
      const entries = await Promise.all(
        [...new Set(operatorIds)].map(async (userId) => {
          const profile = await db.collection("users").doc(userId).get();
          if (!profile.exists) return [userId, ""];

          const data = profile.data();
          const role = normalizeRole(data.role);
          if (!["staff", "operator", "tour operator", "tour_operator"].includes(role)) {
            return [userId, ""];
          }

          const structuredName = [data.firstName, data.lastName]
            .map((part) => String(part || "").trim())
            .filter(Boolean)
            .join(" ");
          const fallbackName = String(data.name || data.displayName || "").trim();
          const name = structuredName || fallbackName;
          return [userId, name.includes("@") ? "" : name];
        }),
      );
      return response.json({ operators: Object.fromEntries(entries) });
    } catch (error) {
      console.error("Unable to load public operator names:", error);
      return response.status(500).json({
        error: "Unable to load tour operator names.",
      });
    }
  });

  async function requireAdmin(request, response, next) {
    try {
      const tokenRole = normalizeRole(request.firebaseUser.role);
      if (tokenRole === "admin") return next();

      const userSnapshot = await db
        .collection("users")
        .doc(request.firebaseUser.uid)
        .get();
      let role = userSnapshot.data()?.role;
      if (!role && request.firebaseUser.email) {
        const matchingProfiles = await db
          .collection("users")
          .where("email", "==", request.firebaseUser.email)
          .limit(10)
          .get();
        role = matchingProfiles.docs.find((profile) => profile.data().role)
          ?.data().role;
      }

      if (
        normalizeRole(role) !== "admin" &&
        request.firebaseUser.email?.toLowerCase() !== "admin@elsewhere.com"
      ) {
        return response.status(403).json({ error: "Administrator access is required." });
      }
      return next();
    } catch (error) {
      console.error("Unable to verify operator application administrator:", error);
      return response.status(500).json({ error: "Unable to verify administrator access." });
    }
  }

  router.post(
    "/api/operator-applications",
    verifyFirebaseUser,
    async (request, response) => {
      const userId = request.firebaseUser.uid;
      const application = Object.fromEntries(
        Object.entries(MAX_LENGTHS).map(([field, maxLength]) => [
          field,
          cleanText(request.body?.[field], maxLength),
        ]),
      );
      const documents = Object.fromEntries(
        Object.keys(DOCUMENT_RULES).map((field) => [
          field,
          cleanDocument(request.body?.[field], userId, field),
        ]),
      );
      const missingField = Object.keys(MAX_LENGTHS).find(
        (field) => !application[field],
      );
      const missingDocumentField = Object.keys(DOCUMENT_RULES).find(
        (field) => !documents[field],
      );
      if (missingField || missingDocumentField) {
        return response.status(400).json({
          error: missingField
            ? `Please provide ${missingField.replace(/([A-Z])/g, " $1").toLowerCase()}.`
            : `Please upload ${DOCUMENT_RULES[missingDocumentField].label}.`,
        });
      }

      try {
        const userReference = db.collection("users").doc(userId);
        const applicationReference = db
          .collection("operatorApplications")
          .doc(userId);
        const activityReference = db.collection("activities").doc();
        await db.runTransaction(async (transaction) => {
          const [userSnapshot, applicationSnapshot] = await Promise.all([
            transaction.get(userReference),
            transaction.get(applicationReference),
          ]);
          if (!userSnapshot.exists) {
            throw Object.assign(new Error("Your customer profile could not be found."), {
              statusCode: 404,
            });
          }
          const role = normalizeRole(userSnapshot.data().role);
          if (["admin", "staff", "tour operator", "tour_operator", "operator"].includes(role)) {
            throw Object.assign(new Error("This account cannot submit a tour operator application."), {
              statusCode: 409,
            });
          }
          const currentStatus = applicationSnapshot.data()?.status;
          if (currentStatus === "Pending" || currentStatus === "Approved") {
            throw Object.assign(new Error("An application is already pending or approved for this account."), {
              statusCode: 409,
            });
          }

          transaction.set(applicationReference, {
            userId,
            applicantName: cleanText(
              request.firebaseUser.name || userSnapshot.data().name || "",
              120,
            ),
            email: request.firebaseUser.email || userSnapshot.data().email || "",
            ...application,
            ...documents,
            status: "Pending",
            submittedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          transaction.set(
            userReference,
            {
              operatorApplicationStatus: "Pending",
              operatorApplicationSubmittedAt:
                admin.firestore.FieldValue.serverTimestamp(),
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
          transaction.create(activityReference, {
            userId,
            userName:
              request.firebaseUser.name ||
              userSnapshot.data().name ||
              request.firebaseUser.email ||
              "Unknown user",
            userEmail:
              request.firebaseUser.email || userSnapshot.data().email || "",
            type: "operator_application_submitted",
            description: `Submitted a tour operator application for ${application.businessName}`,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        });

        return response.status(201).json({
          status: "Pending",
          message: "Your application was submitted for administrator review.",
        });
      } catch (error) {
        if (error.statusCode) {
          return response.status(error.statusCode).json({ error: error.message });
        }
        console.error("Unable to submit tour operator application:", error);
        return response.status(500).json({ error: "Unable to submit your application." });
      }
    },
  );

  router.get(
    "/api/admin/operator-applications",
    verifyFirebaseUser,
    requireAdmin,
    async (request, response) => {
      try {
        const snapshot = await db
          .collection("operatorApplications")
          .orderBy("submittedAt", "desc")
          .get();
        return response.json({
          applications: snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
            submittedAt: serializeTimestamp(item.data().submittedAt),
            reviewedAt: serializeTimestamp(item.data().reviewedAt),
          })),
        });
      } catch (error) {
        console.error("Unable to load tour operator applications:", error);
        return response.status(500).json({ error: "Unable to load applications." });
      }
    },
  );

  router.patch(
    "/api/operator-applications/documents",
    verifyFirebaseUser,
    async (request, response) => {
      const userId = request.firebaseUser.uid;
      const documents = Object.fromEntries(
        Object.keys(DOCUMENT_RULES).map((field) => [
          field,
          cleanDocument(request.body?.[field], userId, field),
        ]),
      );
      const missingDocumentField = Object.keys(DOCUMENT_RULES).find(
        (field) => !documents[field],
      );
      if (missingDocumentField) {
        return response.status(400).json({
          error: `Please upload ${DOCUMENT_RULES[missingDocumentField].label}.`,
        });
      }

      try {
        const userReference = db.collection("users").doc(userId);
        const applicationReference = db
          .collection("operatorApplications")
          .doc(userId);
        const activityReference = db.collection("activities").doc();
        await db.runTransaction(async (transaction) => {
          const [userSnapshot, applicationSnapshot] = await Promise.all([
            transaction.get(userReference),
            transaction.get(applicationReference),
          ]);
          if (!userSnapshot.exists || !applicationSnapshot.exists) {
            throw Object.assign(new Error("Your operator application could not be found."), {
              statusCode: 404,
            });
          }
          if (applicationSnapshot.data()?.status !== "Pending") {
            throw Object.assign(new Error("Only a pending application can update its attachments."), {
              statusCode: 409,
            });
          }

          transaction.update(applicationReference, {
            ...documents,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          transaction.create(activityReference, {
            userId,
            userName:
              request.firebaseUser.name
              || userSnapshot.data().name
              || request.firebaseUser.email
              || "Unknown user",
            userEmail:
              request.firebaseUser.email || userSnapshot.data().email || "",
            type: "operator_application_documents_updated",
            description: "Updated the attachments for a tour operator application.",
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        });

        return response.json({ status: "Pending", updated: true });
      } catch (error) {
        if (error.statusCode) {
          return response.status(error.statusCode).json({ error: error.message });
        }
        console.error("Unable to update operator application documents:", error);
        return response.status(500).json({ error: "Unable to update your attachments." });
      }
    },
  );

  router.patch(
    "/api/admin/operator-applications/:userId",
    verifyFirebaseUser,
    requireAdmin,
    async (request, response) => {
      const userId = request.params.userId;
      const decision = request.body?.decision;
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
        return response.status(400).json({ error: "Invalid applicant account." });
      }
      if (!["Approved", "Rejected"].includes(decision)) {
        return response.status(400).json({ error: "Choose approve or reject." });
      }

      try {
        const applicationReference = db
          .collection("operatorApplications")
          .doc(userId);
        const userReference = db.collection("users").doc(userId);
        await db.runTransaction(async (transaction) => {
          const [applicationSnapshot, userSnapshot] = await Promise.all([
            transaction.get(applicationReference),
            transaction.get(userReference),
          ]);
          if (!applicationSnapshot.exists || !userSnapshot.exists) {
            throw Object.assign(new Error("The application or customer profile could not be found."), {
              statusCode: 404,
            });
          }
          if (applicationSnapshot.data().status !== "Pending") {
            throw Object.assign(new Error("This application has already been reviewed."), {
              statusCode: 409,
            });
          }

          const reviewedAt = admin.firestore.FieldValue.serverTimestamp();
          const decisionNote = cleanText(request.body?.decisionNote, 1000);
          const businessName = applicationSnapshot.data().businessName
            || "your tour operator";
          const notificationMessage = decision === "Approved"
            ? `Your application for ${businessName} was approved. You can now access your operator workspace.`
            : `Your application for ${businessName} was not approved.${decisionNote ? ` Reviewer note: ${decisionNote}` : ""}`;
          const notification = {
            type: "operator_application",
            status: decision,
            title: decision === "Approved"
              ? "Operator application approved"
              : "Operator application update",
            message: notificationMessage,
            businessName: applicationSnapshot.data().businessName || "",
            decisionNote,
            createdAt: admin.firestore.Timestamp.now(),
          };
          transaction.update(applicationReference, {
            status: decision,
            decisionNote,
            reviewedAt,
            reviewedBy: request.firebaseUser.uid,
            updatedAt: reviewedAt,
          });
          transaction.set(
            userReference,
            {
              ...(decision === "Approved" ? { role: "Tour Operator" } : {}),
              operatorApplicationStatus: decision,
              operatorApplicationReviewedAt: reviewedAt,
              operatorApplicationNotifications:
                admin.firestore.FieldValue.arrayUnion(notification),
              updatedAt: reviewedAt,
            },
            { merge: true },
          );
        });

        return response.json({
          status: decision,
          ...(decision === "Approved" ? { role: "Tour Operator" } : {}),
        });
      } catch (error) {
        if (error.statusCode) {
          return response.status(error.statusCode).json({ error: error.message });
        }
        console.error("Unable to review tour operator application:", error);
        return response.status(500).json({ error: "Unable to review application." });
      }
    },
  );

  return router;
}

module.exports = createOperatorApplicationsRouter;
