import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase/firebase.js";
import {
  appendBookingNotification,
  createBookingNotificationEvent,
} from "../../utils/bookingNotificationHistory.js";
import { notifySuccess } from "../../utils/notifications.js";

function splitIntoChunks(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function loadDocumentsByIds(collectionName, field, ids) {
  const groups = await Promise.all(
    splitIntoChunks(ids, 30).map((idGroup) =>
      getDocs(query(collection(db, collectionName), where(field, "in", idGroup))),
    ),
  );
  return groups.flatMap((snapshot) => snapshot.docs);
}

async function notifyCustomersOfDepartureStatus(tourPackage, status) {
  const bookingSnapshots = await Promise.all(
    ["packageId", "tourId"].map((field) =>
      getDocs(
        query(
          collection(db, "bookings"),
          where(field, "==", tourPackage.id),
        ),
      ),
    ),
  );
  const activeBookings = new Map();
  bookingSnapshots.flatMap((snapshot) => snapshot.docs).forEach((booking) => {
    const data = booking.data();
    const bookingStatus = String(data.status || "").toLowerCase();
    if (
      ["cancelled", "declined", "completed"].includes(bookingStatus)
      || data.cancellationStatus === "Approved"
    ) {
      return;
    }
    activeBookings.set(booking.id, booking);
  });

  const isCancelled = status === "Cancelled";
  const notification = {
    status,
    title: isCancelled ? "Tour departure cancelled" : "Tour departure reinstated",
    message: isCancelled
      ? `The departure for ${tourPackage.name || "your tour"}${tourPackage.date ? ` on ${tourPackage.date}` : ""} has been cancelled. Please contact the tour operator for assistance with your booking.`
      : `The departure for ${tourPackage.name || "your tour"}${tourPackage.date ? ` on ${tourPackage.date}` : ""} is available again.`,
    updatedAt: serverTimestamp(),
  };
  const historyEvent = createBookingNotificationEvent({
    type: "departure",
    ...notification,
  });

  const bookings = [...activeBookings.values()];
  for (let index = 0; index < bookings.length; index += 500) {
    const batch = writeBatch(db);
    bookings.slice(index, index + 500).forEach((booking) => {
      batch.update(doc(db, "bookings", booking.id), {
        departureNotification: notification,
        ...appendBookingNotification(historyEvent),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }
}

function categoryName(category) {
  return String(
    category.name
      || category.label
      || category.title
      || category.categoryName
      || category.category
      || "",
  ).trim();
}

export function createAdminTourActions({
  data,
  setErrorMessage,
  logAdminActivity,
}) {
  async function createAdminPackage(packageDetails) {
    setErrorMessage("");
    try {
      await addDoc(collection(db, "tourPackages"), {
        ...packageDetails,
        date: "",
        scheduleStatus: "Unscheduled",
        status: "Active",
        createdBy: auth.currentUser.uid,
        createdByName:
          auth.currentUser.displayName || auth.currentUser.email || "Admin",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "tour_package_created",
        `Created and published package: ${packageDetails.name} for ${packageDetails.assignedOperatorName}`,
      );
      notifySuccess("Tour package created successfully.");
      return true;
    } catch (error) {
      console.error("Unable to create admin tour package:", error);
      setErrorMessage(
        error?.code === "permission-denied"
          ? "Unable to create this package. Check your Firestore rules."
          : "Unable to create this package. Please try again.",
      );
      return false;
    }
  }

  async function updateAdminPackage(tourPackage, packageDetails) {
    setErrorMessage("");
    try {
      const packageRef = doc(db, "tourPackages", tourPackage.id);
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(packageRef);
        if (!snapshot.exists()) {
          throw new Error("This tour package no longer exists.");
        }
        if (snapshot.data().pendingChanges) {
          throw new Error(
            "Review the operator's pending changes before editing this package.",
          );
        }
        transaction.update(packageRef, {
          ...packageDetails,
          updatedAt: serverTimestamp(),
          lastEditedBy: auth.currentUser?.uid || "",
          lastEditedByRole: "admin",
        });
      });
      logAdminActivity(
        "tour_package_updated_by_admin",
        `Updated tour package directly: ${packageDetails.name || tourPackage.name || tourPackage.id}`,
      );
      notifySuccess("Tour package updated successfully.");
      return true;
    } catch (error) {
      console.error("Unable to update admin tour package:", error);
      const message = error?.code === "permission-denied"
        ? "Unable to update this package. Check your Firestore permissions."
        : error.message || "Unable to update this package. Please try again.";
      setErrorMessage(message);
      throw new Error(message, { cause: error });
    }
  }

  async function setTourPackageArchived(tourPackage, archived) {
    setErrorMessage("");
    try {
      const packageRef = doc(db, "tourPackages", tourPackage.id);
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(packageRef);
        if (!snapshot.exists()) {
          throw new Error("This tour package no longer exists.");
        }
        const currentPackage = snapshot.data();
        const currentStatus = currentPackage.status || "Active";
        if (
          currentPackage.pendingChanges
          || (archived && currentStatus !== "Active")
          || (!archived && currentStatus !== "Archived")
        ) {
          throw new Error("This tour package changed. Refresh the list and try again.");
        }
        transaction.update(packageRef, {
          status: archived ? "Archived" : "Active",
          ...(archived
            ? {
                archivedAt: serverTimestamp(),
                archivedBy: auth.currentUser?.uid || "",
              }
            : {
                archivedAt: deleteField(),
                archivedBy: deleteField(),
              }),
          updatedAt: serverTimestamp(),
        });
      });
      logAdminActivity(
        archived ? "tour_package_archived" : "tour_package_restored",
        `${archived ? "Archived" : "Restored"} tour package: ${tourPackage.name || tourPackage.id}`,
      );
      notifySuccess(`Tour package ${archived ? "archived" : "restored"} successfully.`);
      return true;
    } catch (error) {
      console.error("Unable to update tour package archive status:", error);
      setErrorMessage(error.message || "Unable to update this tour package.");
      return false;
    }
  }

  async function addTourCategory(name) {
    const normalizedName = name.trim().toLocaleLowerCase();
    if (
      data.categories.some(
        (category) => categoryName(category).toLocaleLowerCase() === normalizedName,
      )
    ) {
      return false;
    }
    try {
      await addDoc(collection(db, "categories"), {
        name: name.trim(),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "tour_category_created",
        `Added tour category: ${name.trim()}`,
      );
      notifySuccess("Category added successfully.");
      return true;
    } catch (error) {
      console.error("Unable to add tour category:", error);
      return false;
    }
  }

  async function updateTourCategory(category, name) {
    const normalizedName = name.trim().toLocaleLowerCase();
    if (
      data.categories.some(
        (item) =>
          item.id !== category.id &&
          categoryName(item).toLocaleLowerCase() === normalizedName,
      )
    ) {
      return false;
    }

    const oldName = categoryName(category);
    try {
      const packagesWithCategory = await Promise.all([
        getDocs(
          query(
            collection(db, "tourPackages"),
            where("categoryId", "==", category.id),
          ),
        ),
        getDocs(
          query(
            collection(db, "tourPackages"),
            where("category", "==", oldName),
          ),
        ),
      ]);
      const references = new Map();
      packagesWithCategory.forEach((snapshot) =>
        snapshot.docs.forEach((tourDocument) => {
          const tourCategoryId = tourDocument.data().categoryId;
          if (!tourCategoryId || tourCategoryId === category.id) {
            references.set(tourDocument.ref.path, tourDocument.ref);
          }
        }),
      );
      const updates = [...references.values()];
      for (const referenceGroup of splitIntoChunks(updates, 450)) {
        const batch = writeBatch(db);
        batch.update(doc(db, "categories", category.id), {
          name: name.trim(),
          updatedAt: serverTimestamp(),
        });
        referenceGroup.forEach((reference) =>
          batch.update(reference, {
            category: name.trim(),
            categoryId: category.id,
            updatedAt: serverTimestamp(),
          }),
        );
        await batch.commit();
      }
      if (!updates.length) {
        await updateDoc(doc(db, "categories", category.id), {
          name: name.trim(),
          updatedAt: serverTimestamp(),
        });
      }
      logAdminActivity(
        "tour_category_updated",
        `Renamed tour category: ${oldName} to ${name.trim()}`,
      );
      notifySuccess("Category updated successfully.");
      return true;
    } catch (error) {
      console.error("Unable to rename tour category:", error);
      return false;
    }
  }

  async function setTourCategoryActive(category, active) {
    try {
      await updateDoc(doc(db, "categories", category.id), {
        active,
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        active ? "tour_category_activated" : "tour_category_deactivated",
        `${active ? "Activated" : "Deactivated"} tour category: ${category.name || category.label || category.id}`,
      );
      notifySuccess(
        `Category ${active ? "activated" : "deactivated"} successfully.`,
      );
      return true;
    } catch (error) {
      console.error("Unable to update tour category:", error);
      return false;
    }
  }

  async function deleteTourPackage(tourPackage) {
    try {
      const linkedReviews = await getDocs(
        query(
          collection(db, "reviews"),
          where("tourId", "==", tourPackage.id),
        ),
      );
      const reviewIds = linkedReviews.docs.map((review) => review.id);
      const [reportsByReview, reportsByPackage] = await Promise.all([
        loadDocumentsByIds("reviewReports", "reviewId", reviewIds),
        getDocs(
          query(
            collection(db, "reviewReports"),
            where("tourId", "==", tourPackage.id),
          ),
        ),
      ]);
      const references = new Map();
      [
        ...reportsByReview,
        ...reportsByPackage.docs,
        ...linkedReviews.docs,
      ].forEach((document) => references.set(document.ref.path, document.ref));
      references.set(
        `tourPackages/${tourPackage.id}`,
        doc(db, "tourPackages", tourPackage.id),
      );

      for (const referenceGroup of splitIntoChunks(
        [...references.values()],
        450,
      )) {
        const batch = writeBatch(db);
        referenceGroup.forEach((reference) => batch.delete(reference));
        await batch.commit();
      }
      logAdminActivity(
        "tour_package_deleted",
        `Permanently deleted tour package: ${tourPackage.name || tourPackage.id} and its reviews and reports`,
      );
      notifySuccess("Tour package deleted successfully.");
      return true;
    } catch (error) {
      console.error("Unable to permanently delete tour package:", error);
      setErrorMessage(
        "Unable to completely delete this package and its linked reviews or reports. Check your Firestore permissions.",
      );
      return false;
    }
  }

  async function reviewTourPackage(tourPackage, status) {
    setErrorMessage("");
    try {
      const packageRef = doc(db, "tourPackages", tourPackage.id);
      const reviewingChanges = Boolean(tourPackage.pendingChanges);
      if (reviewingChanges) {
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(packageRef);
          if (!snapshot.exists() || !snapshot.data()?.pendingChanges) {
            throw new Error("These package changes are no longer awaiting review.");
          }
          const currentPackage = snapshot.data();
          const previousStatus =
            currentPackage.pendingChangesPreviousStatus
            || currentPackage.status
            || "Pending";
          const approved = status === "Active";
          transaction.update(packageRef, {
            ...(approved ? currentPackage.pendingChanges : {}),
            status: approved
              ? "Active"
              : previousStatus === "Pending"
                ? "Rejected"
                : previousStatus,
            pendingChanges: deleteField(),
            pendingChangesPreviousStatus: deleteField(),
            pendingChangesSubmittedAt: deleteField(),
            pendingChangesSubmittedBy: deleteField(),
            reviewedAt: serverTimestamp(),
            reviewedBy: auth.currentUser?.uid || "",
            updatedAt: serverTimestamp(),
          });
        });
      } else {
        await updateDoc(packageRef, {
          status,
          reviewedAt: serverTimestamp(),
          reviewedBy: auth.currentUser?.uid || "",
          updatedAt: serverTimestamp(),
        });
      }
      logAdminActivity(
        reviewingChanges
          ? status === "Active"
            ? "tour_package_changes_approved"
            : "tour_package_changes_rejected"
          : status === "Active"
            ? "tour_package_approved"
            : "tour_package_rejected",
        `${status === "Active" ? "Approved" : "Rejected"} ${reviewingChanges ? "changes to" : ""} tour package: ${tourPackage.name || "Unnamed package"}`,
      );
      notifySuccess(
        reviewingChanges
          ? `Tour package changes ${status === "Active" ? "approved" : "rejected"} successfully.`
          : `Tour package ${status === "Active" ? "approved" : "rejected"} successfully.`,
      );
    } catch (error) {
      console.error("Unable to review tour package:", error);
      setErrorMessage(
        error?.code === "permission-denied"
          ? "Unable to review this package. Check your Firestore rules."
          : "Unable to review this package. Please try again.",
      );
    }
  }

  async function reviewDepartureChangeRequest(tourPackage, decision) {
    setErrorMessage("");
    let approvedRequest;
    let reviewSaved = false;
    try {
      if (!["Approved", "Rejected"].includes(decision)) {
        throw new Error("Choose whether to approve or reject this request.");
      }
      const packageRef = doc(db, "tourPackages", tourPackage.id);
      const fallbackRequestId = crypto.randomUUID();
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(packageRef);
        const currentPackage = snapshot.data();
        const request = currentPackage?.departureChangeRequest;
        if (!snapshot.exists() || request?.status !== "Requested") {
          throw new Error("This departure request is no longer awaiting review.");
        }
        if (!["cancel", "reschedule"].includes(request.type)) {
          throw new Error("This departure request has an invalid change type.");
        }
        if (
          ["Archived", "Rejected", "Cancelled"].includes(currentPackage.status)
          || String(currentPackage.date || "").slice(0, 10) !== request.previousDate
        ) {
          throw new Error(
            "The departure changed after this request was submitted. Review the current schedule before taking action.",
          );
        }
        if (
          decision === "Approved"
          && request.type === "reschedule"
        ) {
          const proposedDate = String(request.proposedDate || "");
          const today = new Date().toISOString().slice(0, 10);
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(proposedDate)
            || proposedDate < today
            || proposedDate === request.previousDate
          ) {
            throw new Error(
              "The proposed departure date is invalid, has passed, or matches the current date. Reject this request and ask the operator to submit a new one.",
            );
          }
        }
        approvedRequest = {
          ...request,
          requestId: request.requestId || fallbackRequestId,
          status: decision,
          reviewedAt: serverTimestamp(),
          reviewedBy: auth.currentUser?.uid || "",
        };
        transaction.update(packageRef, {
          ...(decision === "Approved" && request.type === "cancel"
            ? { scheduleStatus: "Cancelled" }
            : {}),
          ...(decision === "Approved" && request.type === "reschedule"
            ? {
                date: request.proposedDate,
                scheduleStatus: "Unscheduled",
              }
            : {}),
          departureChangeRequest: approvedRequest,
          updatedAt: serverTimestamp(),
        });
      });
      reviewSaved = true;

      if (decision === "Approved" && approvedRequest.type === "cancel") {
        await notifyCustomersOfDepartureStatus(tourPackage, "Cancelled");
      }
      logAdminActivity(
        `departure_change_request_${decision.toLowerCase()}`,
        `${decision} ${approvedRequest.type} request for ${tourPackage.name || "Unnamed package"} departure: ${approvedRequest.reason}`,
      );
      notifySuccess(
        `Departure ${approvedRequest.type} request ${decision.toLowerCase()} successfully.`,
      );
      return true;
    } catch (error) {
      console.error("Unable to review departure change request:", error);
      setErrorMessage(
        reviewSaved
          ? error.message || "The departure request was reviewed, but a follow-up action failed."
          : error?.code === "permission-denied"
            ? "Unable to review this departure request. Check your Firestore rules."
            : error.message || "Unable to review this departure request.",
      );
      return false;
    }
  }

  async function setReviewVisibility(review, status) {
    setErrorMessage("");
    try {
      await updateDoc(doc(db, "reviews", review.id), {
        status,
        moderatedAt: serverTimestamp(),
        moderatedBy: auth.currentUser?.uid || "",
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        status === "Hidden" ? "review_hidden" : "review_restored",
        `${status === "Hidden" ? "Hid" : "Restored"} review ${review.id}`,
      );
      notifySuccess(
        `Review ${status === "Hidden" ? "hidden" : "restored"} successfully.`,
      );
    } catch (error) {
      console.error("Unable to moderate review:", error);
      setErrorMessage("Unable to update this review. Check Firestore permissions.");
    }
  }

  async function resolveReviewReport(report) {
    try {
      await updateDoc(doc(db, "reviewReports", report.id), {
        status: "Resolved",
        resolvedAt: serverTimestamp(),
        resolvedBy: auth.currentUser?.uid || "",
      });
      logAdminActivity(
        "review_report_resolved",
        `Resolved a review report for review ${report.reviewId}`,
      );
      notifySuccess("Review report resolved successfully.");
    } catch (error) {
      console.error("Unable to resolve review report:", error);
      setErrorMessage("Unable to resolve this report. Please try again.");
    }
  }

  async function removeReview(review) {
    setErrorMessage("");
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, "reviews", review.id));
      const reports = data.reviewReports.filter(
        (report) =>
          report.reviewId === review.id && report.status !== "Resolved",
      );
      reports.forEach((report) => {
        batch.update(doc(db, "reviewReports", report.id), {
          status: "Resolved",
          resolution: "Review removed",
          resolvedAt: serverTimestamp(),
          resolvedBy: auth.currentUser?.uid || "",
        });
      });
      await batch.commit();
      logAdminActivity("review_removed", `Removed review ${review.id}`);
      notifySuccess("Review removed successfully.");
      return true;
    } catch (error) {
      console.error("Unable to remove review:", error);
      setErrorMessage("Unable to remove this review. Check Firestore permissions.");
      return false;
    }
  }

  return {
    createAdminPackage,
    updateAdminPackage,
    setTourPackageArchived,
    addTourCategory,
    updateTourCategory,
    setTourCategoryActive,
    deleteTourPackage,
    reviewTourPackage,
    reviewDepartureChangeRequest,
    setReviewVisibility,
    resolveReviewReport,
    removeReview,
  };
}
