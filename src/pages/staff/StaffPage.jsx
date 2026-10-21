import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import { useEffect, useState } from "react";
import LogoutModal from "../../components/common/LogoutModal.jsx";
import ProfileSettings from "../../components/common/ProfileSettings.jsx";
import StaffHeader from "../../components/staff/StaffHeader.jsx";
import StaffSidebar from "../../components/staff/StaffSidebar.jsx";
import {
  StaffBookingRequests,
  StaffDashboard,
  StaffMessages,
  StaffPendingTours,
  StaffTourPackages,
} from "../../components/staff/StaffContent.jsx";
import { auth, db } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";

const sections = [
  "Dashboard",
  "Tour Packages",
  "Booking Requests",
  "Pending Tours",
  "Messages",
  "Settings",
];

const initialData = {
  destinations: [],
  packages: [],
  bookings: [],
  messages: [],
  reviews: [],
};

function Staff({ user }) {
  const [section, setSection] = useState("Dashboard");
  const [data, setData] = useState(initialData);
  const [ready, setReady] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [updatingBookingId, setUpdatingBookingId] = useState(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    const collections = {
      destinations: "tours",
      messages: "contactMessages",
    };
    const unsubscribers = Object.entries(collections).map(([key, name]) =>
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
    const packagesQuery = query(
      collection(db, "tourPackages"),
      where("createdBy", "==", user.uid),
    );
    return onSnapshot(
      packagesQuery,
      (snapshot) => {
        const packages = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setData((current) => ({ ...current, packages }));
        setReady((current) =>
          current.includes("packages") ? current : [...current, "packages"],
        );
      },
      (error) => {
        console.error("Unable to load operator packages:", error);
        setErrorMessage("Unable to load your packages. Check your Firestore rules.");
        setReady((current) =>
          current.includes("packages") ? current : [...current, "packages"],
        );
      },
    );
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
      const { destination, ...details } = packageData;
      await addDoc(collection(db, "tourPackages"), {
        destinationId: destination.id,
        name: details.name,
        place: destination.place || "",
        category: destination.category || "",
        image: destination.image || "",
        imageAlt: destination.imageAlt || destination.name || "",
        imageSource: destination.imageSource || "",
        latitude: destination.latitude ?? null,
        longitude: destination.longitude ?? null,
        price: details.price,
        date: details.date,
        days: details.days,
        capacity: details.capacity,
        itineraries: details.itineraries,
        status: "Pending",
        createdBy: user.uid,
        createdByName: user.displayName || user.email || "Staff",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordActivity(user, "tour_package_created", `Created package: ${details.name}`).catch(
        (error) => console.error("Unable to record package activity:", error),
      );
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
      const { destination, ...details } = packageData;
      if (tourPackage.createdBy !== user.uid) {
        setErrorMessage("You can only edit packages you created.");
        return false;
      }
      await updateDoc(doc(db, "tourPackages", tourPackage.id), {
        destinationId: tourPackage.destinationId || destination.id || "",
        name: details.name,
        place: destination.place || "",
        category: destination.category || "",
        image: destination.image || "",
        imageAlt: destination.imageAlt || destination.name || "",
        imageSource: destination.imageSource || "",
        latitude: destination.latitude ?? null,
        longitude: destination.longitude ?? null,
        price: details.price,
        date: details.date,
        days: details.days,
        capacity: details.capacity,
        itineraries: details.itineraries,
        status: "Pending",
        reviewedAt: deleteField(),
        reviewedBy: deleteField(),
        updatedAt: serverTimestamp(),
      });
      await recordActivity(user, "tour_package_updated", `Updated package: ${details.name}`).catch(
        (error) => console.error("Unable to record package activity:", error),
      );
      return true;
    } catch (error) {
      console.error("Unable to update tour package:", error);
      setErrorMessage(
        error?.code === "permission-denied"
          ? "Unable to update the package. Check your Firestore rules."
          : "Unable to update the package. Please try again.",
      );
      return false;
    }
  }

  async function removePackage(tourPackage) {
    if (tourPackage.createdBy !== user.uid) {
      setErrorMessage("You can only delete packages you created.");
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
      await deleteDoc(doc(db, "tourPackages", tourPackage.id));
      await recordActivity(user, "tour_package_deleted", `Deleted package: ${tourPackage.name}`).catch(
        (error) => console.error("Unable to record package activity:", error),
      );
      return true;
    } catch (error) {
      console.error("Unable to delete tour package:", error);
      setErrorMessage(
        error?.code === "permission-denied"
          ? "Unable to delete the package. Check your Firestore rules."
          : "Unable to delete the package. Please try again.",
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
        updatedAt: serverTimestamp(),
      });
      await recordActivity(
        user,
        status === "Confirmed" ? "booking_approved" : "booking_declined",
        `${status === "Confirmed" ? "Approved" : "Declined"} booking for ${booking.tourName || "tour package"}`,
      ).catch((error) => console.error("Unable to record booking activity:", error));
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

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-[#17211b]">
      <StaffSidebar
        sections={sections}
        activeSection={section}
        onSectionChange={setSection}
        onLogout={() => setShowLogoutModal(true)}
      />
      <main className="pl-20 md:pl-64">
        <StaffHeader section={section} />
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
          ) : section === "Dashboard" ? (
            <StaffDashboard destinations={data.destinations} packages={data.packages} bookings={data.bookings} />
          ) : section === "Tour Packages" ? (
            <StaffTourPackages
              destinations={data.destinations}
              packages={data.packages}
              bookings={data.bookings}
              reviews={data.reviews}
              onCreatePackage={createPackage}
              onUpdatePackage={updatePackage}
              onDeletePackage={removePackage}
            />
          ) : section === "Booking Requests" ? (
            <StaffBookingRequests bookings={data.bookings} onStatusChange={updateBookingStatus} updatingBookingId={updatingBookingId} />
          ) : section === "Pending Tours" ? (
            <StaffPendingTours packages={data.packages} bookings={data.bookings} />
          ) : section === "Messages" ? (
            <StaffMessages messages={data.messages} />
          ) : section === "Settings" && user ? (
            <ProfileSettings user={user} embedded />
          ) : null}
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
