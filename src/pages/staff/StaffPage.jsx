import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import LogoutModal from "../../components/common/LogoutModal.jsx";
import StaffSidebar from "../../components/staff/StaffSidebar.jsx";
import WorkspaceHeader from "../../components/common/WorkspaceHeader.jsx";
import {
  StaffBookingHistory,
  StaffBookingRequests,
  StaffDepartures,
  StaffDashboard,
  StaffEarningsReports,
  StaffModificationRequests,
  StaffTourPackages,
} from "../../components/staff/StaffContent.jsx";
import { auth, db } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";
import {
  deleteOperatorTour,
  reviewBookingModification,
  requestOperatorDepartureChange,
  scheduleOperatorTour,
  setOperatorDepartureStatus,
  updateOperatorTour,
} from "../../services/operatorApplications.js";
import {
  appendBookingNotification,
  createBookingNotificationEvent,
} from "../../utils/bookingNotificationHistory.js";
import { notifySuccess } from "../../utils/notifications.js";

const sections = [
  "Dashboard",
  "Tour Packages",
  "Departures",
  "Booking Management",
  "Earnings & Reports",
];

const sectionPaths = {
  Dashboard: "dashboard",
  "My Packages": "my-packages",
  Reviews: "reviews",
  Departures: "departures",
  "Booking Requests": "booking-requests",
  "Booking History": "booking-history",
  "Modification Requests": "modification-requests",
  "Earnings & Reports": "earnings-reports",
};

const initialData = {
  packages: [],
  categories: [],
  bookings: [],
  reviews: [],
};

function Staff({ user }) {
  const location = useLocation();
  const currentPath = location.pathname.split("/").filter(Boolean).at(-1);
  const section =
    Object.entries(sectionPaths).find(([, path]) => path === currentPath)?.[0]
    || "Dashboard";
  const [data, setData] = useState(initialData);
  const [ready, setReady] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [updatingBookingId, setUpdatingBookingId] = useState(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const seenBookingRequests = useRef(null);

  useEffect(() => {
    if (!ready.includes("bookings")) return;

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
    if (!seenBookingRequests.current) {
      seenBookingRequests.current = currentRequests;
      return;
    }

    const newRequests = [...currentRequests].filter(
      ([requestId, requestTimestamp]) =>
        seenBookingRequests.current.get(requestId) !== requestTimestamp,
    );
    seenBookingRequests.current = currentRequests;

    if (newRequests.length) {
      const [requestKey] = newRequests[newRequests.length - 1];
      const [requestType, bookingId] = requestKey.split(":");
      const booking = data.bookings.find((item) => item.id === bookingId);
      const notificationMessages = {
        booking: `New booking request from ${booking?.customerName || "a customer"} for ${booking?.tourName || "your tour"}.`,
        cancellation: `New cancellation request from ${booking?.customerName || "a customer"} for ${booking?.tourName || "your tour"}.`,
        modification: `New booking modification request from ${booking?.customerName || "a customer"} for ${booking?.tourName || "your tour"}.`,
      };
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: { message: notificationMessages[requestType] },
        }),
      );
    }
  }, [data.bookings, ready]);

  useEffect(() => {
    const unsubscribers = [["categories", "categories"]].map(([key, name]) =>
      onSnapshot(
        collection(db, name),
        (snapshot) => {
          setData((current) => ({
            ...current,
            [key]: snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })),
          }));
          setReady((current) => current.includes(key) ? current : [...current, key]);
        },
        (error) => {
          console.error(`Unable to load ${name} for staff:`, error);
          setErrorMessage(`Unable to load ${name}. Check your Firestore rules.`);
          setReady((current) => current.includes(key) ? current : [...current, key]);
        },
      ),
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  useEffect(() => {
    const packageGroups = new Map();
    function updatePackages() {
      const uniquePackages = new Map(
        [...packageGroups.values()].flat().map((tourPackage) => [
          tourPackage.id,
          tourPackage,
        ]),
      );
      setData((current) => ({
        ...current,
        packages: [...uniquePackages.values()],
      }));
      setReady((current) =>
        current.includes("packages") ? current : [...current, "packages"],
      );
    }
    const ownerFields = ["createdBy", "assignedOperatorId"];
    const unsubscribers = ownerFields.map((field) =>
      onSnapshot(
        query(collection(db, "tourPackages"), where(field, "==", user.uid)),
        (snapshot) => {
          packageGroups.set(
            field,
            snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          );
          updatePackages();
        },
        (error) => {
          console.error(`Unable to load operator packages by ${field}:`, error);
          setErrorMessage("Unable to load your packages. Check your Firestore rules.");
          updatePackages();
        },
      ),
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user.uid]);

  useEffect(() => {
    const packageIds = data.packages.map((tourPackage) => tourPackage.id);
    if (!packageIds.length) {
      setData((current) => ({ ...current, bookings: [], reviews: [] }));
      setReady((current) => [
        ...new Set([...current, "bookings", "reviews"]),
      ]);
      return undefined;
    }

    const reviewGroups = new Map();
    const bookingGroups = new Map();
    const unsubscribers = packageIds.flatMap((packageId) => [
      onSnapshot(
        query(collection(db, "reviews"), where("tourId", "==", packageId)),
        (snapshot) => {
          reviewGroups.set(
            packageId,
            snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
          );
          setData((current) => ({
            ...current,
            reviews: [...reviewGroups.values()].flat(),
          }));
          setReady((current) =>
            current.includes("reviews") ? current : [...current, "reviews"],
          );
        },
        (error) => {
          console.error(`Unable to load reviews for package ${packageId}:`, error);
          setErrorMessage("Unable to load customer feedback. Check your Firestore rules.");
          setReady((current) =>
            current.includes("reviews") ? current : [...current, "reviews"],
          );
        },
      ),
      ...["packageId", "tourId"].map((field) =>
        onSnapshot(
          query(collection(db, "bookings"), where(field, "==", packageId)),
          (snapshot) => {
            bookingGroups.set(
              `${field}:${packageId}`,
              snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
            );
            const uniqueBookings = new Map(
              [...bookingGroups.values()].flat().map((booking) => [booking.id, booking]),
            );
            setData((current) => ({
              ...current,
              bookings: [...uniqueBookings.values()],
            }));
            setReady((current) =>
              current.includes("bookings") ? current : [...current, "bookings"],
            );
          },
          (error) => {
            console.error(`Unable to load bookings for package ${packageId}:`, error);
            setErrorMessage("Unable to load your package bookings. Check your Firestore rules.");
            setReady((current) =>
              current.includes("bookings") ? current : [...current, "bookings"],
            );
          },
        ),
      ),
    ]);
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [data.packages]);

  async function createPackage(packageData) {
    setErrorMessage("");
    try {
      await addDoc(collection(db, "tourPackages"), {
        ...packageData,
        date: "",
        scheduleStatus: "Unscheduled",
        status: "Pending",
        createdBy: user.uid,
        createdByName: user.displayName || user.email || "Staff",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordActivity(user, "tour_package_created", `Submitted package for approval: ${packageData.name}`).catch(
        (error) => console.error("Unable to record package activity:", error),
      );
      notifySuccess("Tour package submitted successfully.");
      return true;
    } catch (error) {
      console.error("Unable to create tour package:", error);
      setErrorMessage(
        error?.code === "permission-denied"
          ? "Unable to create the package. Check your Firestore rules."
          : "Unable to create the package. Please try again.",
      );
      return false;
    }
  }

  async function updatePackage(tourPackage, packageData) {
    setErrorMessage("");
    try {
      if (tourPackage.createdBy !== user.uid && tourPackage.assignedOperatorId !== user.uid) {
        throw new Error("You can only edit packages assigned to you.");
      }
      if (tourPackage.status === "Archived") {
        throw new Error("Archived packages cannot be edited.");
      }
      if (tourPackage.pendingChanges) {
        throw new Error("This package already has changes awaiting admin review.");
      }
      await updateOperatorTour(user, tourPackage.id, packageData);
      await recordActivity(user, "tour_package_update_submitted", `Submitted package changes for admin review: ${packageData.name}`).catch(
        (error) => console.error("Unable to record package activity:", error),
      );
      notifySuccess("Package changes submitted for admin approval.");
      return true;
    } catch (error) {
      console.error("Unable to update tour package:", error);
      setErrorMessage(
        error?.message
          || "Unable to update the package. Please try again.",
      );
      throw error;
    }
  }

  async function updateDeparture(tourPackage, departureDate) {
    setErrorMessage("");
    if (
      tourPackage.createdBy !== user.uid
      && tourPackage.assignedOperatorId !== user.uid
    ) {
      setErrorMessage("You can only manage departures for packages assigned to you.");
      return false;
    }
    if (tourPackage.status === "Archived" || tourPackage.status === "Rejected") {
      setErrorMessage("This package cannot have its departure schedule changed.");
      return false;
    }

    const currentDate = String(tourPackage.date || "").slice(0, 10);
    const nextDate = String(departureDate || "").slice(0, 10);
    if (currentDate === nextDate) return true;

    if (nextDate) {
      const [year, month, day] = nextDate.split("-").map(Number);
      const selectedDate = new Date(year, month - 1, day);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)
        || Number.isNaN(selectedDate.getTime())
        || selectedDate.getFullYear() !== year
        || selectedDate.getMonth() !== month - 1
        || selectedDate.getDate() !== day
        || selectedDate < today
      ) {
        setErrorMessage("Choose a valid departure date today or later.");
        return false;
      }
    }

    try {
      if (!["Completed", "Cancelled"].includes(tourPackage.scheduleStatus)) {
        const [packageBookings, tourBookings] = await Promise.all([
          getDocs(
            query(collection(db, "bookings"), where("packageId", "==", tourPackage.id)),
          ),
          getDocs(
            query(collection(db, "bookings"), where("tourId", "==", tourPackage.id)),
          ),
        ]);
        if (!packageBookings.empty || !tourBookings.empty) {
          setErrorMessage(
            "This package has booking history. Submit a reschedule request for admin review to change its departure date.",
          );
          return false;
        }
      }
      await scheduleOperatorTour(user, tourPackage.id, nextDate);
      await recordActivity(
        user,
        nextDate ? "tour_departure_scheduled" : "tour_departure_removed",
        `${nextDate ? "Scheduled" : "Removed"} departure for ${tourPackage.name}`,
      ).catch((error) => console.error("Unable to record departure activity:", error));
      notifySuccess(
        nextDate
          ? "Departure date saved successfully."
          : "Departure date removed successfully.",
      );
      return true;
    } catch (error) {
      console.error("Unable to update tour departure:", error);
      setErrorMessage(
        error?.message
          || "Unable to update this departure. Please try again.",
      );
      return false;
    }
  }

  async function submitDepartureChange(tourPackage, request) {
    if (
      tourPackage.createdBy !== user.uid
      && tourPackage.assignedOperatorId !== user.uid
    ) {
      throw new Error("You can only manage departures for packages assigned to you.");
    }
    try {
      await requestOperatorDepartureChange(user, tourPackage.id, request);
      await recordActivity(
        user,
        "tour_departure_change_requested",
        `Requested to ${request.type === "cancel" ? "cancel" : "reschedule"} the departure for ${tourPackage.name}: ${request.reason}`,
      ).catch((error) =>
        console.error("Unable to record departure request activity:", error),
      );
      notifySuccess("Departure change request sent to the admin.");
      return true;
    } catch (error) {
      console.error("Unable to submit departure change request:", error);
      setErrorMessage(
        error?.message || "Unable to submit the departure change request.",
      );
      throw error;
    }
  }

  async function updateDepartureStatus(tourPackage, status) {
    setErrorMessage("");
    if (
      tourPackage.createdBy !== user.uid
      && tourPackage.assignedOperatorId !== user.uid
    ) {
      setErrorMessage("You can only manage departures for packages assigned to you.");
      return false;
    }
    try {
      await setOperatorDepartureStatus(user, tourPackage.id, status);
      await recordActivity(
        user,
        `tour_departure_status_${status.toLowerCase()}`,
        `Marked ${tourPackage.name || "tour departure"} as ${status.toLowerCase()}.`,
      ).catch((error) =>
        console.error("Unable to record departure status activity:", error),
      );
      notifySuccess(`Departure status changed to ${status.toLowerCase()}.`);
      return true;
    } catch (error) {
      console.error("Unable to update departure status:", error);
      setErrorMessage(error?.message || "Unable to update the departure status.");
      return false;
    }
  }

  async function removePackage(tourPackage) {
    if (tourPackage.createdBy !== user.uid && tourPackage.assignedOperatorId !== user.uid) {
      setErrorMessage("You can only delete packages assigned to you.");
      return false;
    }
    setErrorMessage("");
    try {
      const [packageBookings, tourBookings] = await Promise.all([
        getDocs(
          query(collection(db, "bookings"), where("packageId", "==", tourPackage.id)),
        ),
        getDocs(
          query(collection(db, "bookings"), where("tourId", "==", tourPackage.id)),
        ),
      ]);
      if (!packageBookings.empty || !tourBookings.empty) {
        setErrorMessage(
          "This package has booking history and cannot be deleted. Keep it for those records.",
        );
        return false;
      }
      await deleteOperatorTour(user, tourPackage.id);
      await recordActivity(user, "tour_package_deleted", `Deleted package: ${tourPackage.name}`).catch(
        (error) => console.error("Unable to record package activity:", error),
      );
      notifySuccess("Tour package deleted successfully.");
      return true;
    } catch (error) {
      console.error("Unable to delete tour package:", error);
      setErrorMessage(
        error?.message
          || "Unable to delete the package. Please try again.",
      );
      return false;
    }
  }

  async function updateBookingStatus(booking, status) {
    setUpdatingBookingId(booking.id);
    setErrorMessage("");
    try {
      await updateDoc(doc(db, "bookings", booking.id), {
        status,
        ...appendBookingNotification(createBookingNotificationEvent({
          type: "booking",
          title: status === "Confirmed" ? "Booking confirmed" : "Booking declined",
          message: status === "Confirmed"
            ? `Your booking for ${booking.tourName || "your tour"} has been confirmed.`
            : `Your booking request for ${booking.tourName || "your tour"} was declined. Contact the tour operator if you have questions.`,
          status,
        })),
        updatedAt: serverTimestamp(),
      });
      await recordActivity(
        user,
        status === "Confirmed" ? "booking_approved" : "booking_declined",
        `${status === "Confirmed" ? "Approved" : "Declined"} booking for ${booking.tourName || "tour package"}`,
      ).catch((error) => console.error("Unable to record booking activity:", error));
      notifySuccess(
        `Booking ${status === "Confirmed" ? "approved" : "declined"} successfully.`,
      );
    } catch (error) {
      console.error("Unable to update booking request:", error);
      setErrorMessage(
        error?.code === "permission-denied"
          ? "Unable to update this request. Check your Firestore rules."
          : "Unable to update this booking request. Please try again.",
      );
    } finally {
      setUpdatingBookingId(null);
    }
  }

  async function reviewModificationRequest(booking, status) {
    const packageId = booking.packageId || booking.tourId;
    const ownedPackage = data.packages.find(
      (tourPackage) =>
        tourPackage.id === packageId
        && (
          tourPackage.createdBy === user.uid
          || tourPackage.assignedOperatorId === user.uid
        ),
    );
    const canRetryRefund =
      status === "Approved"
      && booking.modificationRequest?.status === "Approved"
      && booking.modificationRequest?.paymentAdjustmentStatus === "Refund processing";
    if (
      !ownedPackage
      || (
        booking.modificationRequest?.status !== "Requested"
        && !canRetryRefund
      )
    ) {
      setErrorMessage("This booking modification request is no longer available.");
      return;
    }
    if (!["Approved", "Declined"].includes(status)) return;

    setUpdatingBookingId(booking.id);
    setErrorMessage("");
    try {
      const result = await reviewBookingModification(user, booking.id, status);
      await recordActivity(
        user,
        status === "Approved"
          ? "booking_modification_approved"
          : "booking_modification_declined",
        `${status === "Approved" ? "Approved" : "Declined"} a booking modification request for ${booking.tourName || "a tour"}`,
      ).catch((error) =>
        console.error("Unable to record modification review activity:", error),
      );
      notifySuccess(
        result.message || `Booking modification request ${status.toLowerCase()} successfully.`,
      );
    } catch (error) {
      console.error("Unable to review booking modification request:", error);
      setErrorMessage(
        error.message || "Unable to review this booking modification request. Please try again.",
      );
    } finally {
      setUpdatingBookingId(null);
    }
  }

  async function handleLogout() {
    setIsSigningOut(true);
    try {
      if (auth.currentUser) {
        await recordActivity(auth.currentUser, "logged_out", "Logged out").catch(
          (error) => console.error("Unable to record logout activity:", error),
        );
      }
      await signOut(auth);
      setShowLogoutModal(false);
    } catch (error) {
      console.error("Unable to log out:", error);
      setErrorMessage("We could not log you out. Please try again.");
    } finally {
      setIsSigningOut(false);
    }
  }

  const loading = ready.length < Object.keys(initialData).length;
  const pendingBookingRequestsCount = data.bookings.filter(
    (booking) => String(booking.status || "Pending").toLowerCase() === "pending",
  ).length;
  const pendingModificationRequestsCount = data.bookings.filter(
    (booking) => booking.modificationRequest?.status === "Requested",
  ).length;
  const pendingCancellationRequestsCount = data.bookings.filter(
    (booking) => booking.cancellationStatus === "Requested",
  ).length;

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      <StaffSidebar
        sections={sections}
        activeSection={section}
        pendingBookingRequestsCount={pendingBookingRequestsCount}
        pendingModificationRequestsCount={pendingModificationRequestsCount}
        pendingCancellationRequestsCount={pendingCancellationRequestsCount}
        onLogout={() => setShowLogoutModal(true)}
      />
      <main className="pl-20 md:pl-64">
        <WorkspaceHeader section={section} workspace="Staff" />
        <div className="mx-auto max-w-7xl space-y-6 px-5 py-7 sm:px-8 lg:px-10">
          {errorMessage && (
            <p role="alert" className="rounded-xl border border-[#f0d1cb] bg-[#fff7f5] px-4 py-3 text-sm text-[#a24a43]">
              {errorMessage}
            </p>
          )}
          {loading ? (
            <div className="rounded-2xl border border-[#e3e9e3] bg-white px-6 py-20 text-center text-sm text-[#7a8780]">
              Loading staff workspace...
            </div>
          ) : (
            <Routes>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route
                path={sectionPaths.Dashboard}
                element={
                  <StaffDashboard
                    packages={data.packages}
                    bookings={data.bookings}
                    reviews={data.reviews}
                  />
                }
              />
              <Route
                path="tour-packages"
                element={<Navigate to="/staff/my-packages" replace />}
              />
              <Route
                path={sectionPaths["My Packages"]}
                element={
                  <StaffTourPackages
                    view="packages"
                    categories={data.categories}
                    user={user}
                    packages={data.packages}
                    bookings={data.bookings}
                    reviews={data.reviews}
                    onCreatePackage={createPackage}
                    onUpdatePackage={updatePackage}
                    onDeletePackage={removePackage}
                  />
                }
              />
              <Route
                path={sectionPaths.Reviews}
                element={
                  <StaffTourPackages
                    view="reviews"
                    categories={data.categories}
                    user={user}
                    packages={data.packages}
                    bookings={data.bookings}
                    reviews={data.reviews}
                    onCreatePackage={createPackage}
                    onUpdatePackage={updatePackage}
                    onDeletePackage={removePackage}
                  />
                }
              />
              <Route
                path={sectionPaths.Departures}
                element={
                  <StaffDepartures
                    packages={data.packages}
                    bookings={data.bookings}
                    onSaveDeparture={updateDeparture}
                    onSetDepartureStatus={updateDepartureStatus}
                    onRequestDepartureChange={submitDepartureChange}
                  />
                }
              />
              <Route
                path={sectionPaths["Booking Requests"]}
                element={
                  <StaffBookingRequests
                    bookings={data.bookings}
                    onStatusChange={updateBookingStatus}
                    updatingBookingId={updatingBookingId}
                  />
                }
              />
              <Route
                path={sectionPaths["Booking History"]}
                element={
                  <StaffBookingHistory
                    packages={data.packages}
                    bookings={data.bookings}
                    user={user}
                  />
                }
              />
              <Route
                path={sectionPaths["Modification Requests"]}
                element={
                  <StaffModificationRequests
                    packages={data.packages}
                    bookings={data.bookings}
                    onReview={reviewModificationRequest}
                    updatingBookingId={updatingBookingId}
                  />
                }
              />
              <Route
                path={sectionPaths["Earnings & Reports"]}
                element={
                  <StaffEarningsReports
                    packages={data.packages}
                    bookings={data.bookings}
                  />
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
          onConfirm={handleLogout}
        />
      )}
    </div>
  );
}

export default Staff;
