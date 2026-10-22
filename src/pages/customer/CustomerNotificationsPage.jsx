import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { auth, db } from "../../services/firebase/firebase.js";

function notificationDate(booking) {
  const value =
    booking.departureNotification?.updatedAt
    || booking.updatedAt
    || booking.paidAt
    || booking.createdAt
    || 0;
  const date = value?.toDate?.() || new Date(value);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

function notificationForBooking(booking) {
  if (booking.departureNotification?.title && booking.departureNotification?.message) {
    return booking.departureNotification;
  }
  const status = String(booking.status || "Pending").toLowerCase();
  const tourName = booking.tourName || "your tour";
  const messages = {
    pending: {
      title: "Booking received",
      message: `Your reservation for ${tourName} is awaiting confirmation.`,
    },
    confirmed: {
      title: "Booking confirmed",
      message: `Your reservation for ${tourName} has been confirmed.`,
    },
    declined: {
      title: "Booking update",
      message: `Your reservation for ${tourName} was declined. Please contact us if you need help.`,
    },
    cancelled: {
      title: "Booking cancelled",
      message: `Your reservation for ${tourName} has been cancelled.`,
    },
    completed: {
      title: "Trip completed",
      message: `Your booking for ${tourName} is marked as completed.`,
    },
  };

  return messages[status] || {
    title: "Booking update",
    message: `Your reservation for ${tourName} is now ${booking.status}.`,
  };
}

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
  const [error, setError] = useState("");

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
            .map((item) => ({ id: item.id, ...item.data() }))
            .sort((first, second) => notificationDate(second) - notificationDate(first)),
        );
        setError("");
        setLoadedUserId(user.uid);
      },
      (snapshotError) => {
        console.error("Unable to load customer booking notifications:", snapshotError);
        setError("We could not load your notifications. Please try again later.");
        setLoadedUserId(user.uid);
      },
    );
  }, [user]);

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
          Reservation confirmations, status updates, and tour departure notices appear here.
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
              Booking updates are available after you sign in.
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
        ) : loadedUserId !== user.uid ? (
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
        ) : bookings.length ? (
          <section className="mt-10 space-y-4" aria-label="Booking updates">
            {bookings.map((booking) => {
              const notification = notificationForBooking(booking);
              const updatedAt = notificationDate(booking);
              return (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm sm:p-6"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                        {booking.place || "Reservation update"}
                      </p>
                      <h2 className="mt-2 font-serif text-2xl">
                        {notification.title}
                      </h2>
                      <p className="mt-2 text-sm leading-6 text-[#686b64]">
                        {notification.message}
                      </p>
                    </div>
                    <span className="w-fit rounded-full bg-[#f5f6f1] px-3 py-1.5 text-xs font-medium text-[#596b58]">
                      {booking.departureNotification?.status === "Cancelled"
                        ? "Departure cancelled"
                        : booking.departureNotification?.status === "Active"
                          ? "Departure restored"
                          : booking.status || "Pending"}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0eb] pt-4">
                    <time
                      className="text-xs text-[#7a7b75]"
                      dateTime={updatedAt.toISOString()}
                    >
                      {formatDate(updatedAt)}
                    </time>
                    <Link
                      to="/bookings"
                      className="text-xs font-semibold text-[#315b47] hover:underline"
                    >
                      View my bookings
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
              Reservation updates will show here when you book a trip.
            </p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default CustomerNotifications;
