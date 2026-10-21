import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { useEffect, useState } from "react";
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
  ReviewModeration,
  ScheduleOversight,
  Sales,
  Tours,
  OperatorApplications,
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
  "Operator Applications",
  "Bookings",
  "Schedule Oversight",
  "Cancellation & Refunds",
  "Review Moderation",
  "Sales",
  "Settings",
];

function Admin() {
  const [section, setSection] = useState("Dashboard");
  const [data, setData] = useState({
    tours: [],
    tourPackages: [],
    users: [],
    bookings: [],
    activities: [],
    reviews: [],
    reviewReports: [],
  });
  const [editingTour, setEditingTour] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [showTourModal, setShowTourModal] = useState(false);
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
    const unsubscribers = ["tours", "tourPackages", "users", "bookings", "activities", "reviews", "reviewReports"].map((name) =>
      onSnapshot(
        collection(db, name),
        (snapshot) => {
          if (name === "tours") {
            snapshot.docs.forEach((tourDocument) => {
              const tour = tourDocument.data();
              if (["price", "date", "days"].some((field) => field in tour)) {
                void updateDoc(tourDocument.ref, {
                  price: deleteField(),
                  date: deleteField(),
                  days: deleteField(),
                }).catch((error) =>
                  console.error("Unable to remove legacy tour package fields:", error),
                );
              }
            });
          }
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
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  async function refreshOperatorApplications() {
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
  }

  useEffect(() => {
    void Promise.resolve().then(refreshOperatorApplications);
    const intervalId = window.setInterval(refreshOperatorApplications, 30000);
    return () => window.clearInterval(intervalId);
  }, []);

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

  async function saveTour(event) {
    event.preventDefault();
    setErrorMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const imageUrl = String(form.get("image") || "").trim();
    const missingField = ["name", "place", "category"].find((field) =>
      !String(form.get(field) || "").trim(),
    );
    if (missingField) {
      setErrorMessage(
        `Please complete the ${missingField} field before creating the tour.`,
      );
      return false;
    }
    if (!editingTour && !imageUrl) {
      setErrorMessage("Please enter an image URL before creating the tour.");
      return false;
    }
    const tour = {
      name: form.get("name"),
      place: form.get("place"),
      category: form.get("category"),
      image: imageUrl || editingTour?.image || "",
      updatedAt: serverTimestamp(),
    };

    try {
      tour.imageAlt = form.get("name");

      if (editingTour)
        await updateDoc(doc(db, "tours", editingTour.id), {
          ...tour,
          price: deleteField(),
          date: deleteField(),
          days: deleteField(),
        });
      else
        await addDoc(collection(db, "tours"), {
          ...tour,
          createdAt: serverTimestamp(),
        });
      logAdminActivity(
        editingTour ? "tour_updated" : "tour_created",
        `${editingTour ? "Updated" : "Created"} tour: ${tour.name}`,
      );
      setEditingTour(null);
      formElement.reset();
      return true;
    } catch (error) {
      console.error("Unable to save tour:", error);
      const message =
        error?.code === "permission-denied"
          ? "Unable to save the tour. Check your Firestore rules."
          : "Unable to save the tour. Check the browser console for details.";
      setErrorMessage(message);
      return false;
    }
  }

  async function deleteTour(id) {
    try {
      await deleteDoc(doc(db, "tours", id));
      const deletedTour = data.tours.find((tour) => tour.id === id);
      logAdminActivity(
        "tour_deleted",
        `Deleted tour: ${deletedTour?.name || id}`,
      );
    } catch (error) {
      console.error("Unable to delete tour:", error);
      setErrorMessage(
        "Unable to delete the tour. Check your Firestore permissions.",
      );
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
    } catch (error) {
      console.error("Unable to save user:", error);
      setErrorMessage(
        "Unable to save the user profile. Check your Firestore permissions.",
      );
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
                  tours={data.tours}
                  packages={data.tourPackages}
                  onReviewPackage={reviewTourPackage}
                  editingTour={editingTour}
                  setEditingTour={setEditingTour}
                  saveTour={saveTour}
                  deleteTour={deleteTour}
                  showModal={showTourModal}
                  setShowModal={setShowTourModal}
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
                />
              )}
              {section === "Operator Applications" && (
                <OperatorApplications
                  applications={operatorApplications}
                  error={operatorApplicationsError}
                  isLoading={isLoadingApplications}
                  updatingUserId={updatingApplicationUserId}
                  onReview={reviewApplication}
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
              {section === "Review Moderation" && (
                <ReviewModeration
                  reviews={data.reviews}
                  reports={data.reviewReports}
                  onSetVisibility={setReviewVisibility}
                  onDeleteReview={removeReview}
                  onResolveReport={resolveReviewReport}
                />
              )}
              {section === "Sales" && (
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
