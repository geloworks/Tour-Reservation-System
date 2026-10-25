import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { auth, db } from "../../services/firebase/firebase.js";
import { getBookingNotificationHistory } from "../../utils/bookingNotificationHistory.js";
import { getOperatorApplicationNotifications } from "../../utils/operatorApplicationNotifications.js";

const EVENT_TYPE_LABELS = {
  payment: "Payment",
  booking: "Booking",
  modification: "Modification",
  cancellation: "Cancellation",
  refund: "Refund",
  departure: "Departure",
  operator_application: "Operator application",
};

function formatDate(value) {
  if (Number.isNaN(value.getTime())) return "Date unavailable";
  return value.toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function CustomerNotifications() {
  const [user, setUser] = useState(undefined);
  const [bookings, setBookings] = useState([]);
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [profileState, setProfileState] = useState(null);
  const [loadedProfileUserId, setLoadedProfileUserId] = useState(null);
  const [bookingsError, setBookingsError] = useState("");
  const [profileError, setProfileError] = useState("");

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) return undefined;

    const bookingsQuery = query(
      collection(db, "bookings"),
      where("userId", "==", user.uid),
    );
    return onSnapshot(
      bookingsQuery,
      (snapshot) => {
        setBookings(
          snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() })),
        );
        setBookingsError("");
        setLoadedUserId(user.uid);
      },
      (snapshotError) => {
        console.error("Unable to load customer booking notifications:", snapshotError);
        setBookingsError("We could not load your notifications. Please try again later.");
        setLoadedUserId(user.uid);
      },
    );
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;

    return onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) => {
        setProfileState(snapshot.exists() ? snapshot.data() : null);
        setProfileError("");
        setLoadedProfileUserId(user.uid);
      },
      (snapshotError) => {
        console.error("Unable to load operator application notifications:", snapshotError);
        setProfileError("We could not load your notifications. Please try again later.");
        setLoadedProfileUserId(user.uid);
      },
    );
  }, [user]);

  const error = bookingsError || profileError;
  const notifications = bookings
    .flatMap((booking) =>
      getBookingNotificationHistory(booking).map((event) => ({
        ...event,
        bookingId: booking.id,
        bookingName: booking.tourName || "Tour booking",
        place: booking.place || "Reservation update",
      })),
    )
    .concat(
      user
      && loadedProfileUserId === user.uid
      && profileState
        ? getOperatorApplicationNotifications(profileState).map((notification) => ({
            ...notification,
            bookingName: notification.businessName
              || "Tour operator application",
            place: "Operator application",
          }))
        : [],
    )
    .sort((first, second) => second.createdAt - first.createdAt);

  return (
    <div className="min-h-screen bg-[#fcfaf6] text-[#20231f]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-20 lg:px-14">
        <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
          Stay in the loop
        </p>
        <h1 className="mt-3 font-serif text-4xl tracking-[-1px] sm:text-5xl">
          Notifications
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#7a7b75]">
          A chronological history of booking updates and tour operator application decisions.
        </p>

        {user === undefined ? (
          <div
            className="mt-10 rounded-2xl border border-[#e3e9e3] bg-white px-6 py-14 text-center text-sm text-[#7a8780]"
            role="status"
          >
            Loading your notifications...
          </div>
        ) : !user ? (
          <div className="mt-10 rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
            <h2 className="font-serif text-2xl">Sign in to view notifications</h2>
            <p className="mt-2 text-sm text-[#7a7b75]">
              Account updates are available after you sign in.
            </p>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("open-auth", { detail: { mode: "login" } }),
                )
              }
              className="mt-5 rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white hover:bg-[#244936]"
            >
              Log in
            </button>
          </div>
        ) : loadedUserId !== user.uid || loadedProfileUserId !== user.uid ? (
          <div
            className="mt-10 rounded-2xl border border-[#e3e9e3] bg-white px-6 py-14 text-center text-sm text-[#7a8780]"
            role="status"
          >
            Loading your notifications...
          </div>
        ) : error ? (
          <p
            role="alert"
            className="mt-10 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]"
          >
            {error}
          </p>
        ) : notifications.length ? (
          <section className="mt-10 space-y-4" aria-label="Account updates">
            {notifications.map((notification) => {
              return (
                <article
                  key={`${notification.bookingId}-${notification.eventId}`}
                  className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                        {notification.place} · {notification.bookingName}
                      </p>
                      <h2 className="mt-2 font-serif text-2xl">
                        {notification.title || "Booking update"}
                      </h2>
                      <p className="mt-2 text-sm leading-6 text-[#686b64]">
                        {notification.message || "There is an update to your booking."}
                      </p>
                    </div>
                    <span className="w-fit rounded-full bg-[#f5f6f1] px-3 py-1.5 text-xs font-medium text-[#596b58]">
                      {EVENT_TYPE_LABELS[notification.type] || "Booking"}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0eb] pt-4">
                    <time
                      className="text-xs text-[#7a7b75]"
                      dateTime={notification.createdAt.toISOString()}
                    >
                      {formatDate(notification.createdAt)}
                    </time>
                    <Link
                      to={notification.type === "operator_application"
                        ? "/operator-application"
                        : `/bookings${notification.type === "departure" && notification.status === "Completed" ? `#booking-${encodeURIComponent(notification.bookingId)}` : ""}`}
                      className="text-xs font-semibold text-[#315b47] hover:underline"
                    >
                      {notification.type === "operator_application"
                        ? "View application status"
                        : notification.type === "departure" && notification.status === "Completed"
                          ? "Review this tour"
                          : "View my bookings"}
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
            <h2 className="font-serif text-2xl">You’re all caught up</h2>
            <p className="mt-2 text-sm text-[#7a7b75]">
              Booking and application updates will appear here as they happen.
            </p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default CustomerNotifications;
