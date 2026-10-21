import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import AdminHeader from "../../components/admin/AdminHeader.jsx";
import AdminSidebar from "../../components/admin/AdminSidebar.jsx";
import ProfileSettings from "../../components/common/ProfileSettings.jsx";
import {
  AdminLoading,
  Bookings,
  CancellationRefundMonitoring,
  Dashboard,
  Operators,
  ScheduleOversight,
  Sales,
  Tours,
  Users,
} from "../../components/admin/AdminContent.jsx";
import LogoutModal from "../../components/common/LogoutModal.jsx";
import { auth, db } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";
import {
  loadOperatorApplications,
  processBookingRefund,
  reviewOperatorApplication,
} from "../../services/operatorApplications.js";

const sections = [
  "Dashboard",
  "Tour Management",
  "User Management",
  "Operator Management",
  "Bookings",
  "Schedule Oversight",
  "Cancellation & Refunds",
  "Sales & Earnings",
  "Settings",
];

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
      getDocs(
        query(
          collection(db, collectionName),
          where(field, "in", idGroup),
        ),
      ),
    ),
  );
  return groups.flatMap((snapshot) => snapshot.docs);
}

function Admin() {
  const [section, setSection] = useState("Dashboard");
  const [data, setData] = useState({
    tourPackages: [],
    categories: [],
    users: [],
    bookings: [],
    activities: [],
    reviews: [],
    reviewReports: [],
  });
  const [editingUser, setEditingUser] = useState(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [operatorApplications, setOperatorApplications] = useState([]);
  const [operatorApplicationsError, setOperatorApplicationsError] = useState("");
  const [isLoadingApplications, setIsLoadingApplications] = useState(true);
  const [updatingApplicationUserId, setUpdatingApplicationUserId] = useState(null);

  useEffect(() => {
    const unsubscribers = ["tourPackages", "users", "bookings", "activities", "reviews", "reviewReports"].map((name) =>
      onSnapshot(
        collection(db, name),
        (snapshot) => {
          setData((current) => ({
            ...current,
            [name]: snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })),
          }));
          setLoading(false);
        },
        (error) => {
          console.error(`Unable to load ${name}:`, error);
          setErrorMessage(
            `Unable to load ${name}. Check your Firestore rules.`,
          );
          setLoading(false);
        },
      ),
    );
    const categoriesUnsubscribe = onSnapshot(
      collection(db, "categories"),
      (snapshot) => {
        setData((current) => ({
          ...current,
          categories: snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })),
        }));
      },
      (error) => {
        console.error("Unable to load tour categories:", error);
        setErrorMessage("Unable to load tour categories. Check your Firestore rules.");
      },
    );
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      categoriesUnsubscribe();
    };
  }, []);

  const refreshOperatorApplications = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const applications = await loadOperatorApplications(auth.currentUser);
      setOperatorApplications(applications);
      setOperatorApplicationsError("");
    } catch (error) {
      console.error("Unable to load operator applications:", error);
      setOperatorApplicationsError(
        error.message || "Unable to load operator applications.",
      );
    } finally {
      setIsLoadingApplications(false);
    }
  }, []);

  useEffect(() => {
    if (section !== "Operator Management") return undefined;
    void Promise.resolve().then(refreshOperatorApplications);
    const intervalId = window.setInterval(refreshOperatorApplications, 30000);
    return () => window.clearInterval(intervalId);
  }, [section, refreshOperatorApplications]);

  async function reviewApplication(application, decision) {
    setUpdatingApplicationUserId(application.userId);
    setOperatorApplicationsError("");
    try {
      await reviewOperatorApplication(
        auth.currentUser,
        application.userId,
        decision,
      );
      logAdminActivity(
        decision === "Approved"
          ? "operator_application_approved"
          : "operator_application_rejected",
        `${decision} tour operator application for ${application.applicantName || application.email}`,
      );
      await refreshOperatorApplications();
    } catch (error) {
      console.error("Unable to review operator application:", error);
      setOperatorApplicationsError(
        error.message || "Unable to review operator application.",
      );
    } finally {
      setUpdatingApplicationUserId(null);
    }
  }

  const earnings = data.bookings
    .filter((booking) => booking.status === "Confirmed")
    .reduce((total, booking) => total + Number(booking.amount || 0), 0);

  function logAdminActivity(type, description) {
    if (!auth.currentUser) return;
    void recordActivity(auth.currentUser, type, description).catch((error) =>
      console.error("Unable to record admin activity:", error),
    );
  }

  async function createAdminPackage(packageDetails) {
    setErrorMessage("");
    try {
      await addDoc(collection(db, "tourPackages"), {
        ...packageDetails,
        date: "",
        scheduleStatus: "Unscheduled",
        status: "Active",
        createdBy: auth.currentUser.uid,
        createdByName: auth.currentUser.displayName || auth.currentUser.email || "Admin",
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
    if (data.categories.some((category) =>
      String(
        category.name
        || category.label
        || category.title
        || category.categoryName
        || category.category
        || "",
      ).trim().toLocaleLowerCase() === normalizedName,
    )) {
      return false;
    }
    try {
      await addDoc(collection(db, "categories"), {
        name: name.trim(),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity("tour_category_created", `Added tour category: ${name.trim()}`);
      return true;
    } catch (error) {
      console.error("Unable to add tour category:", error);
      return false;
    }
  }

  async function updateTourCategory(category, name) {
    const normalizedName = name.trim().toLocaleLowerCase();
    if (data.categories.some((item) =>
      item.id !== category.id
      && String(
        item.name
        || item.label
        || item.title
        || item.categoryName
        || item.category
        || "",
      ).trim().toLocaleLowerCase() === normalizedName,
    )) {
      return false;
    }

    const oldName = String(
      category.name
      || category.label
      || category.title
      || category.categoryName
      || category.category
      || "",
    ).trim();
    try {
      const packagesWithCategory = await Promise.all([
        getDocs(query(collection(db, "tourPackages"), where("categoryId", "==", category.id))),
        getDocs(query(collection(db, "tourPackages"), where("category", "==", oldName))),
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
        status === "Cancelled"
          ? "departure_cancelled"
          : "departure_restored",
        `${status === "Cancelled" ? "Cancelled" : "Restored"} departure: ${tourPackage.name || "Unnamed package"}`,
      );
    } catch (error) {
      console.error("Unable to update departure status:", error);
      setErrorMessage("Unable to update the departure. Please try again.");
    }
  }

  async function declineCancellationRequest(booking) {
    setUpdatingApplicationUserId(booking.id);
    setErrorMessage("");
    try {
      await updateDoc(doc(db, "bookings", booking.id), {
        cancellationStatus: "Rejected",
        cancellationReviewedAt: serverTimestamp(),
        cancellationReviewedBy: auth.currentUser?.uid || "",
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "cancellation_request_declined",
        `Declined cancellation request for ${booking.tourName || "booking"}`,
      );
    } catch (error) {
      console.error("Unable to decline cancellation request:", error);
      setErrorMessage("Unable to update cancellation request. Please try again.");
    } finally {
      setUpdatingApplicationUserId(null);
    }
  }

  async function approveCancellationAndRefund(booking) {
    setUpdatingApplicationUserId(booking.id);
    setErrorMessage("");
    try {
      await processBookingRefund(auth.currentUser, booking.id);
      logAdminActivity(
        "booking_refunded",
        `Approved cancellation and processed refund for ${booking.tourName || "booking"}`,
      );
    } catch (error) {
      console.error("Unable to approve cancellation and refund:", error);
      setErrorMessage(error.message || "Unable to process refund.");
    } finally {
      setUpdatingApplicationUserId(null);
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
        (report) => report.reviewId === review.id && report.status !== "Resolved",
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

  async function saveUser(event) {
    event.preventDefault();
    setErrorMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const user = {
      name: form.get("name"),
      email: form.get("email"),
      role: form.get("role"),
      status: form.get("status"),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingUser) await updateDoc(doc(db, "users", editingUser.id), user);
      else
        await addDoc(collection(db, "users"), {
          ...user,
          provider: "admin-created",
          createdAt: serverTimestamp(),
        });
      logAdminActivity(
        editingUser ? "user_updated" : "user_created",
        `${editingUser ? "Updated" : "Created"} user: ${user.name || user.email}`,
      );
      setEditingUser(null);
      formElement.reset();
      return true;
    } catch (error) {
      console.error("Unable to save user:", error);
      setErrorMessage(
        "Unable to save the user profile. Check your Firestore permissions.",
      );
      return false;
    }
  }

  async function archiveUser(user) {
    try {
      await updateDoc(doc(db, "users", user.id), {
        status: "Archived",
        statusBeforeArchive: user.status || "Active",
        archivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "user_archived",
        `Archived user: ${user.name || user.email || user.id}`,
      );
      if (editingUser?.id === user.id) setEditingUser(null);
      return true;
    } catch (error) {
      console.error("Unable to archive user:", error);
      setErrorMessage(
        "Unable to archive the user profile. Check your Firestore permissions.",
      );
      return false;
    }
  }

  async function unarchiveUser(user) {
    try {
      await updateDoc(doc(db, "users", user.id), {
        status: user.statusBeforeArchive || "Active",
        statusBeforeArchive: deleteField(),
        archivedAt: deleteField(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "user_unarchived",
        `Unarchived user: ${user.name || user.email || user.id}`,
      );
    } catch (error) {
      console.error("Unable to unarchive user:", error);
      setErrorMessage(
        "Unable to unarchive the user profile. Check your Firestore permissions.",
      );
    }
  }

  async function logout() {
    setIsSigningOut(true);
    try {
      if (auth.currentUser) {
        await recordActivity(auth.currentUser, "logged_out", "Logged out").catch(
          (error) => console.error("Unable to record logout activity:", error),
        );
      }
      await signOut(auth);
      setShowLogoutModal(false);
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: { message: "You have been logged out successfully." },
        }),
      );
    } catch (error) {
      console.error("Unable to log out:", error);
      setErrorMessage("We could not log you out. Please try again.");
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-[#17211b]">
      <AdminSidebar
        sections={sections}
        activeSection={section}
        onSectionChange={setSection}
        onLogout={() => setShowLogoutModal(true)}
      />
      <main className="pl-20 md:pl-64">
        <AdminHeader section={section} />
        <div className="mx-auto max-w-7xl space-y-6 px-5 py-7 sm:px-8 lg:px-10">
          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-[#f0d1cb] bg-[#fff7f5] px-4 py-3 text-sm text-[#a24a43]"
            >
              {errorMessage}
            </p>
          )}
          {loading ? (
            <AdminLoading />
          ) : (
            <>
              {section === "Dashboard" && (
                <Dashboard
                  data={data}
                  earnings={earnings}
                  activities={data.activities}
                />
              )}
              {section === "Tour Management" && (
                <Tours
                  packages={data.tourPackages}
                  categories={data.categories}
                  operators={data.users.filter((item) =>
                    ["staff", "tour operator", "tour_operator", "operator"].includes(
                      String(item.role || "").trim().toLowerCase(),
                    ) && item.status !== "Archived" && item.status !== "Suspended",
                  )}
                  onCreatePackage={createAdminPackage}
                  onAddCategory={addTourCategory}
                  onUpdateCategory={updateTourCategory}
                  onSetCategoryActive={setTourCategoryActive}
                  onReviewPackage={reviewTourPackage}
                  reviews={data.reviews}
                  reviewReports={data.reviewReports}
                  onSetReviewVisibility={setReviewVisibility}
                  onDeleteReview={removeReview}
                  onResolveReviewReport={resolveReviewReport}
                  onDeleteTourPackage={deleteTourPackage}
                />
              )}
              {section === "User Management" && (
                <Users
                  users={data.users}
                  editingUser={editingUser}
                  setEditingUser={setEditingUser}
                  saveUser={saveUser}
                  archiveUser={archiveUser}
                  unarchiveUser={unarchiveUser}
                  showModal={showUserModal}
                  setShowModal={setShowUserModal}
                />
              )}
              {section === "Operator Management" && (
                <Operators
                  users={data.users}
                  editingUser={editingUser}
                  setEditingUser={setEditingUser}
                  saveUser={saveUser}
                  showModal={showUserModal}
                  setShowModal={setShowUserModal}
                  applications={operatorApplications}
                  applicationsError={operatorApplicationsError}
                  isLoadingApplications={isLoadingApplications}
                  updatingUserId={updatingApplicationUserId}
                  onReviewApplication={reviewApplication}
                />
              )}
              {section === "Bookings" && <Bookings bookings={data.bookings} />}
              {section === "Schedule Oversight" && (
                <ScheduleOversight
                  packages={data.tourPackages}
                  bookings={data.bookings}
                  onSetStatus={setTourPackageScheduleStatus}
                />
              )}
              {section === "Cancellation & Refunds" && (
                <CancellationRefundMonitoring
                  bookings={data.bookings}
                  updatingBookingId={updatingApplicationUserId}
                  onReject={declineCancellationRequest}
                  onRefund={approveCancellationAndRefund}
                />
              )}
              {section === "Sales & Earnings" && (
                <Sales bookings={data.bookings} earnings={earnings} />
              )}
              {section === "Settings" && auth.currentUser && (
                <ProfileSettings
                  user={auth.currentUser}
                  embedded
                />
              )}
            </>
          )}
        </div>
      </main>
      {showLogoutModal && (
        <LogoutModal
          isSubmitting={isSigningOut}
          onCancel={() => setShowLogoutModal(false)}
          onConfirm={logout}
        />
      )}
    </div>
  );
}

export default Admin;
