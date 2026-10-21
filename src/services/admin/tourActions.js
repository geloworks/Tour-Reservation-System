import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase/firebase.js";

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
      await updateDoc(doc(db, "tourPackages", tourPackage.id), {
        status,
        reviewedAt: serverTimestamp(),
        reviewedBy: auth.currentUser?.uid || "",
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        status === "Active" ? "tour_package_approved" : "tour_package_rejected",
        `${status === "Active" ? "Approved" : "Rejected"} tour package: ${tourPackage.name || "Unnamed package"}`,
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

  async function setTourPackageScheduleStatus(tourPackage, status) {
    setErrorMessage("");
    try {
      await updateDoc(doc(db, "tourPackages", tourPackage.id), {
        status,
        scheduleStatus: status,
        scheduleUpdatedAt: serverTimestamp(),
        scheduleUpdatedBy: auth.currentUser?.uid || "",
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        status === "Cancelled" ? "departure_cancelled" : "departure_restored",
        `${status === "Cancelled" ? "Cancelled" : "Restored"} departure: ${tourPackage.name || "Unnamed package"}`,
      );
    } catch (error) {
      console.error("Unable to update departure status:", error);
      setErrorMessage("Unable to update the departure. Please try again.");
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
      return true;
    } catch (error) {
      console.error("Unable to remove review:", error);
      setErrorMessage("Unable to remove this review. Check Firestore permissions.");
      return false;
    }
  }

  return {
    createAdminPackage,
    addTourCategory,
    updateTourCategory,
    setTourCategoryActive,
    deleteTourPackage,
    reviewTourPackage,
    setTourPackageScheduleStatus,
    setReviewVisibility,
    resolveReviewReport,
    removeReview,
  };
}
