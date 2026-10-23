import { useState } from "react";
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
  "Bookings",
  "Schedule Oversight",
  "Cancellation & Refunds",
  "Messages",
  "Sales & Earnings",
];

function Admin() {
  const [section, setSection] = useState("Dashboard");
  const {
    data,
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
    .filter((booking) => booking.status === "Confirmed")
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
    <div className="min-h-screen bg-[#f6f8f5] text-[#17211b]">
      <AdminSidebar
        sections={sections}
        activeSection={section}
        onSectionChange={setSection}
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
            <>
              {section === "Dashboard" && (
                <AdminDashboardPage
                  data={data}
                  earnings={earnings}
                />
              )}
              {section === "Tour Management" && (
                <AdminTourManagementPage
                  data={data}
                  onCreatePackage={createAdminPackage}
                  onAddCategory={addTourCategory}
                  onUpdateCategory={updateTourCategory}
                  onSetCategoryActive={setTourCategoryActive}
                  onReviewPackage={reviewTourPackage}
                  onSetReviewVisibility={setReviewVisibility}
                  onDeleteReview={removeReview}
                  onResolveReviewReport={resolveReviewReport}
                  onDeleteTourPackage={deleteTourPackage}
                />
              )}
              {section === "User Management" && (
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
              )}
              {section === "Operator Management" && (
                <AdminOperatorManagementPage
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
              )}
              {section === "Bookings" && (
                <AdminBookingsPage bookings={data.bookings} />
              )}
              {section === "Schedule Oversight" && (
                <AdminScheduleOversightPage
                  packages={data.tourPackages}
                  bookings={data.bookings}
                  onReviewDepartureChange={reviewDepartureChangeRequest}
                />
              )}
              {section === "Cancellation & Refunds" && (
                <AdminCancellationRefundPage
                  bookings={data.bookings}
                  updatingBookingId={updatingApplicationUserId}
                  onReject={declineCancellationRequest}
                  onRefund={approveCancellationAndRefund}
                />
              )}
              {section === "Messages" && (
                <Messages messages={data.contactMessages} />
              )}
              {section === "Sales & Earnings" && (
                <AdminSalesPage bookings={data.bookings} earnings={earnings} />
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
