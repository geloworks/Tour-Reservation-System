import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { loadStripe } from "@stripe/stripe-js";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { recordActivity } from "../../services/firebase/activity.js";
import { auth, db } from "../../services/firebase/firebase.js";
import {
  recordSuccessfulPayment,
} from "../../services/stripePayments.js";
import { peso } from "../../utils/formatters.js";
import { notifySuccess } from "../../utils/notifications.js";

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || "");

function bookingDate(booking) {
  return booking.createdAt?.toDate?.() || new Date(booking.createdAt || 0);
}

function formatDate(value) {
  if (!value) return "Date to be confirmed";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
}

function BookingCard({
  booking,
  onRequestCancellation,
  isRequestingCancellation,
  onRequestModification,
  isRequestingModification,
}) {
  const status = booking.status || "Pending";
  const cancellationRequested = booking.cancellationStatus === "Requested";
  const modificationRequest = booking.modificationRequest;
  const modificationStatus = modificationRequest?.status;
  const canRequestCancellation =
    booking.paymentStatus === "Paid" &&
    !["cancelled", "declined", "completed"].includes(status.toLowerCase()) &&
    !["Requested", "Approved"].includes(booking.cancellationStatus) &&
    modificationStatus !== "Requested";
  const canRequestModification =
    booking.paymentStatus === "Paid" &&
    !["cancelled", "declined", "completed"].includes(status.toLowerCase()) &&
    !["Requested", "Approved"].includes(booking.cancellationStatus) &&
    !["Requested", "Approved"].includes(modificationStatus);
  return (
    <article className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
            {booking.place || "Elsewhere trip"}
          </p>
          <h3 className="mt-2 font-serif text-2xl">{booking.tourName || "Unnamed trip"}</h3>
          <p className="mt-2 text-sm text-[#7a7b75]">
            Travel date: {formatDate(booking.tourDate)}
          </p>
        </div>
        <span
          className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${
            status.toLowerCase() === "confirmed"
              ? "bg-[#e4f1e5] text-[#315b47]"
              : status.toLowerCase() === "cancelled"
                ? "bg-[#fff0ec] text-[#a24a43]"
                : "bg-[#f5efe1] text-[#8a6838]"
          }`}
        >
          {status}
        </span>
      </div>
      <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-t border-[#edf0eb] pt-4 text-sm text-[#7a7b75]">
        <span>
          {booking.guests || 1} {(booking.guests || 1) === 1 ? "guest" : "guests"}
        </span>
        <span className="font-semibold text-[#20231f]">
          {peso.format(Number(booking.amount || 0))}
        </span>
        {booking.paymentStatus && (
          <span className="font-medium text-[#315b47]">
            Payment: {booking.paymentStatus}
          </span>
        )}
        <span>Booked {bookingDate(booking).toLocaleDateString("en-PH")}</span>
      </div>
      {booking.notes && (
        <p className="mt-4 rounded-xl bg-[#f7f8f3] px-4 py-3 text-sm text-[#686b64]">
          Note: {booking.notes}
        </p>
      )}
      {booking.paymentStatus === "Paid" && (
        <div className="mt-4 space-y-3 border-t border-[#edf0eb] pt-4">
          <div>
            {cancellationRequested ? (
              <p className="text-sm text-[#8a6838]" role="status">
                Cancellation request submitted; awaiting review.
              </p>
            ) : booking.cancellationStatus === "Approved" ? (
              <p className="text-sm text-[#315b47]" role="status">
                Cancellation approved · Refund: {booking.refundStatus || "Not issued"}
              </p>
            ) : canRequestCancellation ? (
              <button
                type="button"
                onClick={() => onRequestCancellation(booking)}
                disabled={isRequestingCancellation}
                className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
              >
                {isRequestingCancellation ? "Submitting request..." : "Request cancellation"}
              </button>
            ) : booking.cancellationStatus === "Rejected" ? (
              <p className="text-sm text-[#7a7b75]">Cancellation request declined.</p>
            ) : null}
          </div>
          <div className="border-t border-[#edf0eb] pt-3">
            {modificationStatus === "Requested" ? (
              <p className="text-sm text-[#8a6838]" role="status">
                Booking modification request submitted; awaiting operator review.
              </p>
            ) : modificationStatus === "Approved" ? (
              <p className="text-sm text-[#315b47]" role="status">
                Modification request approved. Your booking and payment have not
                been changed automatically.
              </p>
            ) : (
              <div>
                {modificationStatus === "Declined" && (
                  <p className="mb-2 text-sm text-[#7a7b75]">
                    Modification request declined.
                  </p>
                )}
                {modificationRequest?.message && (
                  <p className="mb-2 whitespace-pre-wrap text-xs text-[#718078]">
                    Previous request: {modificationRequest.message}
                  </p>
                )}
                {canRequestModification && (
                  <button
                    type="button"
                    onClick={() => onRequestModification(booking)}
                    disabled={isRequestingModification}
                    className="rounded-lg border border-[#dfe7df] bg-[#f7f8f3] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                  >
                    {isRequestingModification
                      ? "Submitting request..."
                      : "Request booking modification"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function CustomerBookings() {
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(undefined);
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const [paymentReturnError, setPaymentReturnError] = useState("");
  const [requestingCancellationId, setRequestingCancellationId] = useState(null);
  const [cancellationBooking, setCancellationBooking] = useState(null);
  const [cancellationError, setCancellationError] = useState("");
  const [requestingModificationId, setRequestingModificationId] = useState(null);
  const [modificationBooking, setModificationBooking] = useState(null);
  const [modificationError, setModificationError] = useState("");
  const [paymentReturn, setPaymentReturn] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (user === undefined) return undefined;
    const url = new URLSearchParams(location.search);
    const pendingPaymentIntentId = sessionStorage.getItem(
      "pendingPaymentIntentId",
    );
    const paymentIntentClientSecret = url.get("payment_intent_client_secret");
    const isPaymentReturn =
      url.get("payment") === "success"
      || Boolean(paymentIntentClientSecret)
      || Boolean(pendingPaymentIntentId);
    if (!isPaymentReturn) return undefined;

    let cancelled = false;
    async function reconcilePaymentReturn() {
      try {
        if (paymentIntentClientSecret) {
          if (!user) {
            throw new Error("Sign in with the account used to pay to view this booking.");
          }
          const stripe = await stripePromise;
          if (!stripe) throw new Error("Stripe could not be initialized.");
          const { paymentIntent, error: stripeError } =
            await stripe.retrievePaymentIntent(paymentIntentClientSecret);
          if (stripeError) throw new Error(stripeError.message);
          if (paymentIntent?.status !== "succeeded") {
            throw new Error("Stripe has not confirmed this payment.");
          }
          await recordSuccessfulPayment(user, paymentIntent.id);
        } else if (pendingPaymentIntentId) {
          if (!user) {
            throw new Error("Sign in with the account used to pay to view this booking.");
          }
          await recordSuccessfulPayment(user, pendingPaymentIntentId);
        }

        if (cancelled) return;
        sessionStorage.removeItem("pendingPaymentIntentId");
        sessionStorage.removeItem("pendingBooking");
        navigate(location.pathname, { replace: true });
        setPaymentReturn(true);
        setPaymentReturnError("");
        setError("");
        notifySuccess("Payment and booking confirmed successfully.");
      } catch (paymentError) {
        if (cancelled) return;
        console.error("Unable to record Stripe payment return:", paymentError);
        setPaymentReturnError(
          paymentError.message || "Unable to confirm your paid booking.",
        );
      }
    }

    void reconcilePaymentReturn();
    return () => {
      cancelled = true;
    };
  }, [user, location.pathname, location.search, navigate]);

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
            .sort((first, second) => bookingDate(second) - bookingDate(first)),
        );
        setError("");
      },
      (snapshotError) => {
        console.error("Unable to load customer bookings:", snapshotError);
        setError("We could not load your bookings. Please try again later.");
      },
    );
  }, [user]);

  async function requestCancellation(booking, reason) {
    const trimmedReason = reason.trim();
    if (!user || booking.userId !== user.uid || !trimmedReason) return false;
    setRequestingCancellationId(booking.id);
    setCancellationError("");
    try {
      await updateDoc(doc(db, "bookings", booking.id), {
        cancellationStatus: "Requested",
        cancellationReason: trimmedReason,
        cancellationRequestedAt: serverTimestamp(),
        cancellationRequestedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      void recordActivity(
        user,
        "cancellation_requested",
        `Requested cancellation for ${booking.tourName || "a booking"}: ${trimmedReason}`,
      ).catch((activityError) =>
        console.error("Unable to record cancellation request activity:", activityError),
      );
      setCancellationBooking(null);
      notifySuccess("Cancellation request submitted successfully.");
      return true;
    } catch (requestError) {
      console.error("Unable to submit cancellation request:", requestError);
      setCancellationError(
        "We could not submit your cancellation request. Please try again.",
      );
      return false;
    } finally {
      setRequestingCancellationId(null);
    }
  }

  async function requestModification(booking, message) {
    const trimmedMessage = message.trim();
    if (
      !user
      || booking.userId !== user.uid
      || booking.paymentStatus !== "Paid"
      || !trimmedMessage
      || trimmedMessage.length > 1000
      || ["cancelled", "declined", "completed"].includes(
        String(booking.status || "").toLowerCase(),
      )
      || ["Requested", "Approved"].includes(booking.modificationRequest?.status)
      || ["Requested", "Approved"].includes(booking.cancellationStatus)
    ) {
      return false;
    }
    setRequestingModificationId(booking.id);
    setModificationError("");
    try {
      await updateDoc(doc(db, "bookings", booking.id), {
        modificationRequest: {
          status: "Requested",
          message: trimmedMessage,
          requestedAt: serverTimestamp(),
          requestedBy: user.uid,
        },
        updatedAt: serverTimestamp(),
      });
      void recordActivity(
        user,
        "booking_modification_requested",
        `Requested a booking modification for ${booking.tourName || "a booking"}`,
      ).catch((activityError) =>
        console.error("Unable to record booking modification activity:", activityError),
      );
      setModificationBooking(null);
      notifySuccess("Booking modification request submitted successfully.");
      return true;
    } catch (requestError) {
      console.error("Unable to submit booking modification request:", requestError);
      setModificationError(
        "We could not submit your modification request. Please try again.",
      );
      return false;
    } finally {
      setRequestingModificationId(null);
    }
  }

  const { upcoming, history } = useMemo(() => {
    const pastStatuses = new Set(["cancelled", "completed", "declined"]);
    return bookings.reduce(
      (groups, booking) => {
        if (pastStatuses.has(String(booking.status || "").toLowerCase())) {
          groups.history.push(booking);
        } else {
          groups.upcoming.push(booking);
        }
        return groups;
      },
      { upcoming: [], history: [] },
    );
  }, [bookings]);

  return (
    <div className="min-h-screen bg-[#fcfaf6] text-[#20231f]">
      <Navbar />
      <main className="mx-auto max-w-360 px-5 py-14 sm:px-8 sm:py-20 lg:px-14">
        <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
          Your journeys
        </p>
        <h1 className="mt-3 font-serif text-4xl tracking-[-1px] sm:text-5xl">
          My bookings
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#7a7b75]">
          Keep track of upcoming trips and revisit the places you have already
          booked.
        </p>
        {paymentReturn && (
          <div
            role="status"
            className="mt-6 rounded-xl bg-[#e8f2e8] px-4 py-3 text-sm text-[#315b47]"
          >
            <p className="font-semibold">Payment successful!</p>
            <p className="mt-1">
              Your booking is being confirmed and should appear here shortly.
            </p>
          </div>
        )}
        {paymentReturnError && (
          <div role="alert" className="mt-6 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]">
            <p>{paymentReturnError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 font-semibold underline"
            >
              Retry booking confirmation
            </button>
          </div>
        )}

        {user === undefined ? (
          <div
            className="mt-10 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-10 text-center text-sm text-[#7a8780]"
            role="status"
          >
            Loading your bookings...
          </div>
        ) : !user ? (
          <div className="mt-10 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-10 text-center">
            <h2 className="font-serif text-2xl">Sign in to see your bookings</h2>
            <p className="mt-2 text-sm text-[#7a7b75]">
              Your booking history is available after you sign in.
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
        ) : error ? (
          <p role="alert" className="mt-10 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]">
            {error}
          </p>
        ) : (
          <div className="mt-10 space-y-12">
            <section>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-serif text-3xl">Upcoming bookings</h2>
                <span className="text-sm text-[#7a7b75]">{upcoming.length}</span>
              </div>
              {upcoming.length ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  {upcoming.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    onRequestCancellation={(selectedBooking) => {
                      setCancellationError("");
                      setCancellationBooking(selectedBooking);
                    }}
                    isRequestingCancellation={requestingCancellationId === booking.id}
                    onRequestModification={(selectedBooking) => {
                      setModificationError("");
                      setModificationBooking(selectedBooking);
                    }}
                    isRequestingModification={requestingModificationId === booking.id}
                  />
                  ))}
                </div>
              ) : (
                <EmptyBookings message="You do not have any upcoming bookings." />
              )}
            </section>
            <section>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-serif text-3xl">Booking history</h2>
                <span className="text-sm text-[#7a7b75]">{history.length}</span>
              </div>
              {history.length ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  {history.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    onRequestCancellation={(selectedBooking) => {
                      setCancellationError("");
                      setCancellationBooking(selectedBooking);
                    }}
                    isRequestingCancellation={requestingCancellationId === booking.id}
                    onRequestModification={(selectedBooking) => {
                      setModificationError("");
                      setModificationBooking(selectedBooking);
                    }}
                    isRequestingModification={requestingModificationId === booking.id}
                  />
                  ))}
                </div>
              ) : (
                <EmptyBookings message="Your completed or cancelled bookings will appear here." />
              )}
            </section>
          </div>
        )}
      </main>
      {cancellationBooking && (
        <CancellationReasonModal
          booking={cancellationBooking}
          error={cancellationError}
          isSubmitting={requestingCancellationId === cancellationBooking.id}
          onCancel={() => {
            if (!requestingCancellationId) setCancellationBooking(null);
          }}
          onSubmit={(reason) =>
            requestCancellation(cancellationBooking, reason)
          }
        />
      )}
      {modificationBooking && (
        <ModificationRequestModal
          booking={modificationBooking}
          error={modificationError}
          isSubmitting={requestingModificationId === modificationBooking.id}
          onCancel={() => {
            if (!requestingModificationId) setModificationBooking(null);
          }}
          onSubmit={(message) =>
            requestModification(modificationBooking, message)
          }
        />
      )}
      <Footer />
    </div>
  );
}

function ModificationRequestModal({
  booking,
  error,
  isSubmitting,
  onCancel,
  onSubmit,
}) {
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedMessage = message.trim();
    if (!trimmedMessage) return;
    await onSubmit(trimmedMessage);
  }

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="modification-request-title"
        className="w-full max-w-lg rounded-3xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#71866f]">
          Booking modification
        </p>
        <h2 id="modification-request-title" className="mt-2 font-serif text-2xl">
          What would you like to change?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686b64]">
          Describe your requested change for{" "}
          <strong>{booking.tourName || "this trip"}</strong>. The tour operator
          will review it. Approval does not automatically change your booking or
          payment.
        </p>
        <form onSubmit={handleSubmit} className="mt-5">
          <label
            htmlFor="modification-request-message"
            className="text-xs font-semibold text-[#59675e]"
          >
            Requested change
          </label>
          <textarea
            id="modification-request-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={1000}
            required
            rows={5}
            placeholder="Please describe the change you are requesting..."
            className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
          />
          <p className="mt-1 text-right text-xs text-[#879289]">
            {message.length}/1000
          </p>
          {error && (
            <p role="alert" className="mt-3 text-sm text-[#a13e2b]">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53] disabled:opacity-50"
            >
              Keep booking
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !message.trim()}
              className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Submit request"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CancellationReasonModal({
  booking,
  error,
  isSubmitting,
  onCancel,
  onSubmit,
}) {
  const [reason, setReason] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason) return;
    await onSubmit(trimmedReason);
  }

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancellation-reason-title"
        className="w-full max-w-lg rounded-3xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a24a43]">
          Cancellation request
        </p>
        <h2 id="cancellation-reason-title" className="mt-2 font-serif text-2xl">
          Why are you cancelling?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686b64]">
          Tell us why you need to cancel{" "}
          <strong>{booking.tourName || "this trip"}</strong>. The admin team will
          review your reason with the request.
        </p>
        <form onSubmit={handleSubmit} className="mt-5">
          <label
            htmlFor="cancellation-reason"
            className="text-xs font-semibold text-[#59675e]"
          >
            Reason for cancellation
          </label>
          <textarea
            id="cancellation-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={1000}
            required
            rows={5}
            placeholder="Please share the reason for your request..."
            className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
          />
          {error && (
            <p role="alert" className="mt-3 text-sm text-[#a13e2b]">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53] disabled:opacity-50"
            >
              Keep booking
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="rounded-full bg-[#a24a43] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Submit request"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function EmptyBookings({ message }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#d8d9cf] px-6 py-12 text-center text-sm text-[#7a7b75]">
      {message}
    </div>
  );
}

export default CustomerBookings;
