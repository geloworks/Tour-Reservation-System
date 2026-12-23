import { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { signOut } from "firebase/auth";
import AdminSidebar from "../../components/admin/AdminSidebar.jsx";
import { AdminLoading, Messages } from "../../components/admin/AdminContent.jsx";
import LogoutModal from "../../components/common/LogoutModal.jsx";
import WorkspaceHeader from "../../components/common/WorkspaceHeader.jsx";
import { auth } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";
import { reviewOperatorApplication } from "../../services/operatorApplications.js";
import { createAdminBookingActions } from "../../services/admin/bookingActions.js";
import { createAdminTourActions } from "../../services/admin/tourActions.js";
import { createAdminUserActions } from "../../services/admin/userActions.js";
import AdminBookingsPage from "./AdminBookingsPage.jsx";
import AdminCancellationRefundPage from "./AdminCancellationRefundPage.jsx";
import AdminDashboardPage from "./AdminDashboardPage.jsx";
import AdminOperatorManagementPage from "./AdminOperatorManagementPage.jsx";
import AdminSalesPage from "./AdminSalesPage.jsx";
import AdminScheduleOversightPage from "./AdminScheduleOversightPage.jsx";
import AdminTourManagementPage from "./AdminTourManagementPage.jsx";
import AdminUserManagementPage from "./AdminUserManagementPage.jsx";
import useAdminDashboardData from "./useAdminDashboardData.js";
import { notifySuccess } from "../../utils/notifications.js";

const sections = [
  "Dashboard",
  "Tour Management",
  "User Management",
  "Operator Management",
  "Booking Operations",
  "Messages",
  "Sales & Earnings",
];

const sectionPaths = {
  Dashboard: "dashboard",
  "Tour Packages": "tour-packages",
  Reviews: "reviews",
  "User Management": "user-management",
  Operators: "operators",
  "Host Applications": "host-applications",
  Bookings: "bookings",
  "Schedule Oversight": "schedule-oversight",
  "Cancellations & Refunds": "cancellation-refunds",
  Messages: "messages",
  "Sales & Earnings": "sales-earnings",
};

function Admin() {
  const location = useLocation();
  const currentPath = location.pathname.split("/").filter(Boolean).at(-1);
  const section =
    Object.entries(sectionPaths).find(([, path]) => path === currentPath)?.[0]
    || "Dashboard";
  const {
    data,
    activitiesLoaded,
    bookingsLoaded,
    errorMessage,
    setErrorMessage,
    loading,
    operatorApplications,
    operatorApplicationsError,
    setOperatorApplicationsError,
    isLoadingApplications,
    updatingApplicationUserId,
    setUpdatingApplicationUserId,
    refreshOperatorApplications,
  } = useAdminDashboardData(section);
  const [editingUser, setEditingUser] = useState(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const seenActivityIds = useRef(null);
  const pendingCancellationRequests = useRef(null);

  useEffect(() => {
    if (!activitiesLoaded) return;

    const activities = data.activities;
    if (!seenActivityIds.current) {
      seenActivityIds.current = new Set(activities.map((activity) => activity.id));
      return;
    }

    const requestActivityMessages = {
      operator_application_submitted: (activity) =>
        `New host application from ${activity.userName || activity.userEmail || "a customer"}.`,
      tour_package_created: (activity) =>
        `New tour package submitted for review: ${activity.description || "A tour operator submitted a package."}`,
      tour_package_update_submitted: (activity) =>
        `Tour package changes submitted for review: ${activity.description || "An operator updated a package."}`,
      tour_departure_change_requested: (activity) =>
        `New operator departure change request: ${activity.description || "A tour operator requested a departure change."}`,
    };
    const newRequests = activities.filter(
      (activity) =>
        requestActivityMessages[activity.type]
        && activity.userId !== auth.currentUser?.uid
        && !seenActivityIds.current.has(activity.id),
    );
    activities.forEach((activity) => seenActivityIds.current.add(activity.id));

    if (newRequests.length) {
      const latestRequest = newRequests
        .sort((first, second) =>
          (second.createdAt?.toMillis?.() || 0)
          - (first.createdAt?.toMillis?.() || 0),
        )[0];
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: {
            message: requestActivityMessages[latestRequest.type](latestRequest),
          },
        }),
      );
    }
  }, [activitiesLoaded, data.activities]);

  useEffect(() => {
    if (!bookingsLoaded) return;

    const currentRequests = new Map();
    data.bookings.forEach((booking) => {
      if (String(booking.status || "Pending").toLowerCase() === "pending") {
        currentRequests.set(
          `booking:${booking.id}`,
          booking.createdAt?.toMillis?.() || booking.createdAt?.seconds || 0,
        );
      }
      if (booking.cancellationStatus === "Requested") {
        currentRequests.set(
          `cancellation:${booking.id}`,
          booking.cancellationRequestedAt?.toMillis?.()
            || booking.cancellationRequestedAt?.seconds
            || 0,
        );
      }
      if (booking.modificationRequest?.status === "Requested") {
        currentRequests.set(
          `modification:${booking.id}`,
          booking.modificationRequest.requestedAt?.toMillis?.()
            || booking.modificationRequest.requestedAt?.seconds
            || 0,
        );
      }
    });
    if (!pendingCancellationRequests.current) {
      pendingCancellationRequests.current = currentRequests;
      return;
    }

    const newRequests = [...currentRequests].filter(
      ([requestId, requestTimestamp]) =>
        pendingCancellationRequests.current.get(requestId) !== requestTimestamp,
    );
    pendingCancellationRequests.current = currentRequests;

    if (newRequests.length) {
      const [requestKey] = newRequests[newRequests.length - 1];
      const [requestType, bookingId] = requestKey.split(":");
      const booking = data.bookings.find((item) => item.id === bookingId);
      const notificationMessages = {
        booking: `New booking request from ${booking?.customerName || "a customer"} for ${booking?.tourName || "a tour"}.`,
        cancellation: `New cancellation request from ${booking?.customerName || "a customer"} for ${booking?.tourName || "a tour"}.`,
        modification: `New booking modification request from ${booking?.customerName || "a customer"} for ${booking?.tourName || "a tour"}.`,
      };
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: {
            message: notificationMessages[requestType],
          },
        }),
      );
    }
  }, [bookingsLoaded, data.bookings]);

  const pendingOperatorApplicationsCount = data.users.filter(
    (user) => user.operatorApplicationStatus === "Pending",
  ).length;
  const pendingTourPackagesCount = data.tourPackages.filter(
    (tourPackage) => tourPackage.status === "Pending" || Boolean(tourPackage.pendingChanges),
  ).length;
  const pendingBookingRequestsCount = data.bookings.filter(
    (booking) => String(booking.status || "Pending").toLowerCase() === "pending",
  ).length;
  const pendingDepartureChangeRequestsCount = data.tourPackages.filter(
    (tourPackage) => tourPackage.departureChangeRequest?.status === "Requested",
  ).length;
  const pendingCancellationRequestsCount = data.bookings.filter(
    (booking) => booking.cancellationStatus === "Requested",
  ).length;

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
      notifySuccess(
        `Operator application ${decision.toLowerCase()} successfully.`,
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
    .filter((booking) =>
      ["confirmed", "completed"].includes(
        String(booking.status || "").toLowerCase(),
      ),
    )
    .reduce((total, booking) => total + Number(booking.amount || 0), 0);

  function logAdminActivity(type, description) {
    if (!auth.currentUser) return;
    void recordActivity(auth.currentUser, type, description).catch((error) =>
      console.error("Unable to record admin activity:", error),
    );
  }

  const tourActions = createAdminTourActions({
    data,
    setErrorMessage,
    logAdminActivity,
  });
  const {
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
  } = tourActions;
  const { saveUser, archiveUser, unarchiveUser } = createAdminUserActions({
    editingUser,
    setEditingUser,
    setErrorMessage,
    logAdminActivity,
  });
  const { declineCancellationRequest, approveCancellationAndRefund } =
    createAdminBookingActions({
      setErrorMessage,
      setUpdatingBookingId: setUpdatingApplicationUserId,
      logAdminActivity,
    });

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
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      <AdminSidebar
        sections={sections}
        activeSection={section}
        pendingOperatorApplicationsCount={pendingOperatorApplicationsCount}
        pendingTourPackagesCount={pendingTourPackagesCount}
        pendingBookingRequestsCount={pendingBookingRequestsCount}
        pendingDepartureChangeRequestsCount={pendingDepartureChangeRequestsCount}
        pendingCancellationRequestsCount={pendingCancellationRequestsCount}
        onLogout={() => setShowLogoutModal(true)}
      />
      <main className="pl-20 md:pl-64">
        <WorkspaceHeader section={section} workspace="Admin" />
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
            <Routes>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route
                path={sectionPaths.Dashboard}
                element={<AdminDashboardPage data={data} earnings={earnings} />}
              />
              <Route
                path="tour-management"
                element={<Navigate to="/admin/tour-packages" replace />}
              />
              <Route
                path={sectionPaths["Tour Packages"]}
                element={
                  <AdminTourManagementPage
                    view="packages"
                    data={data}
                    onCreatePackage={createAdminPackage}
                    onUpdatePackage={updateAdminPackage}
                    onAddCategory={addTourCategory}
                    onUpdateCategory={updateTourCategory}
                    onSetCategoryActive={setTourCategoryActive}
                    onReviewPackage={reviewTourPackage}
                    onSetPackageArchived={setTourPackageArchived}
                    onSetReviewVisibility={setReviewVisibility}
                    onDeleteReview={removeReview}
                    onResolveReviewReport={resolveReviewReport}
                    onDeleteTourPackage={deleteTourPackage}
                  />
                }
              />
              <Route
                path={sectionPaths.Reviews}
                element={
                  <AdminTourManagementPage
                    view="reviews"
                    data={data}
                    onCreatePackage={createAdminPackage}
                    onUpdatePackage={updateAdminPackage}
                    onAddCategory={addTourCategory}
                    onUpdateCategory={updateTourCategory}
                    onSetCategoryActive={setTourCategoryActive}
                    onReviewPackage={reviewTourPackage}
                    onSetReviewVisibility={setReviewVisibility}
                    onDeleteReview={removeReview}
                    onResolveReviewReport={resolveReviewReport}
                    onDeleteTourPackage={deleteTourPackage}
                  />
                }
              />
              <Route
                path={sectionPaths["User Management"]}
                element={
                  <AdminUserManagementPage
                    data={data}
                    editingUser={editingUser}
                    setEditingUser={setEditingUser}
                    saveUser={saveUser}
                    archiveUser={archiveUser}
                    unarchiveUser={unarchiveUser}
                    showModal={showUserModal}
                    setShowModal={setShowUserModal}
                  />
                }
              />
              <Route
                path="operator-management"
                element={<Navigate to="/admin/operators" replace />}
              />
              <Route
                path={sectionPaths.Operators}
                element={
                  <AdminOperatorManagementPage
                    view="operators"
                    data={data}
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
                }
              />
              <Route
                path={sectionPaths["Host Applications"]}
                element={
                  <AdminOperatorManagementPage
                    view="applications"
                    data={data}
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
                }
              />
              <Route
                path={sectionPaths.Bookings}
                element={<AdminBookingsPage bookings={data.bookings} />}
              />
              <Route
                path={sectionPaths["Schedule Oversight"]}
                element={
                  <AdminScheduleOversightPage
                    packages={data.tourPackages}
                    bookings={data.bookings}
                    onReviewDepartureChange={reviewDepartureChangeRequest}
                  />
                }
              />
              <Route
                path={sectionPaths["Cancellations & Refunds"]}
                element={
                  <AdminCancellationRefundPage
                    bookings={data.bookings}
                    updatingBookingId={updatingApplicationUserId}
                    onReject={declineCancellationRequest}
                    onRefund={approveCancellationAndRefund}
                  />
                }
              />
              <Route
                path={sectionPaths.Messages}
                element={<Messages messages={data.contactMessages} />}
              />
              <Route
                path={sectionPaths["Sales & Earnings"]}
                element={
                  <AdminSalesPage bookings={data.bookings} earnings={earnings} />
                }
              />
              <Route path="*" element={<Navigate to="dashboard" replace />} />
            </Routes>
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
