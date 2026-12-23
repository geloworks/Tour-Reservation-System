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
import PrintableTicket from "../../components/customer/PrintableTicket.jsx";
import { recordActivity } from "../../services/firebase/activity.js";
import { auth, db } from "../../services/firebase/firebase.js";
import {
  recordSuccessfulPayment,
  submitTourReview,
} from "../../services/stripePayments.js";
import { peso } from "../../utils/formatters.js";
import { calculateCancellationRefund } from "../../utils/cancellationRefund.js";
import {
  appendBookingNotification,
  createBookingNotificationEvent,
} from "../../utils/bookingNotificationHistory.js";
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

function canSubmitAnotherModification(modificationRequest) {
      if (modificationRequest?.status !== "Approved") {
        return modificationRequest?.status !== "Requested";
      }
      return (
        Boolean(modificationRequest.appliedChanges) &&
        ["No price difference", "Paid", "Refunded"].includes(
          modificationRequest.paymentAdjustmentStatus,
        )
      );
}

function BookingCard({
  id,
  booking,
  onRequestCancellation,
  isRequestingCancellation,
  onRequestModification,
  isRequestingModification,
  onPayRemainingBalance,
  isPayingRemainingBalance,
  onReviewTour,
  onOpenTicket,
}) {
  const status = booking.status || "Pending";
  const canPrintTicket = ["confirmed", "completed"].includes(
    String(status).toLowerCase(),
  );
  const cancellationRequested = booking.cancellationStatus === "Requested";
  const modificationRequest = booking.modificationRequest;
  const modificationStatus = modificationRequest?.status;
  const canRequestCancellation =
    booking.paymentStatus === "Paid" &&
    !["cancelled", "declined", "completed"].includes(status.toLowerCase()) &&
    !["Requested", "Approved"].includes(booking.cancellationStatus) &&
    modificationStatus !== "Requested" &&
    !["Payment due", "Refund processing"].includes(
      modificationRequest?.paymentAdjustmentStatus,
    );
  const canRequestModification =
    booking.paymentStatus === "Paid" &&
    !["cancelled", "declined", "completed"].includes(status.toLowerCase()) &&
    !["Requested", "Approved"].includes(booking.cancellationStatus) &&
    canSubmitAnotherModification(modificationRequest);
  return (
    <article id={id} className="scroll-mt-24 rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm sm:p-6">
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
            ["confirmed", "completed"].includes(status.toLowerCase())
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
      {(canPrintTicket || (String(status).toLowerCase() === "completed" && booking.paymentStatus === "Paid")) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0eb] pt-4">
          <div className="min-w-0 flex-1">
            {String(status).toLowerCase() === "completed" && booking.paymentStatus === "Paid" ? (
              booking.reviewId ? (
                <p className="text-sm font-medium text-[#315b47]" role="status">
                  Thank you for reviewing this tour.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => onReviewTour(booking)}
                  className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                >
                  Rate this tour
                </button>
              )
            ) : null}
          </div>
          {canPrintTicket && (
            <button
              type="button"
              onClick={() => onOpenTicket(booking)}
              className="shrink-0 rounded-lg border border-[#315b47] px-3 py-2 text-xs font-semibold text-[#315b47] transition hover:bg-[#edf5ee]"
            >
              View / print ticket
            </button>
          )}
        </div>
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
              <div className="space-y-1 text-sm text-[#315b47]" role="status">
                {modificationRequest.paymentAdjustmentStatus === "Payment due" ? (
                  <>
                    <p>
                      Your modification is approved. Pay the remaining balance
                      of {peso.format(modificationRequest.paymentDifference)} to
                      apply the requested changes.
                    </p>
                    <button
                      type="button"
                      onClick={() => onPayRemainingBalance(booking)}
                      disabled={isPayingRemainingBalance}
                      className="mt-2 rounded-lg bg-[#315b47] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {isPayingRemainingBalance
                        ? "Preparing payment..."
                        : "Pay remaining balance"}
                    </button>
                  </>
                ) : modificationRequest.paymentAdjustmentStatus === "Refund processing" ? (
                  <p>Your approved change is waiting for the refund to complete.</p>
                ) : modificationRequest.paymentAdjustmentStatus === "Refund failed" ? (
                  <p className="text-[#a24a43]">
                    The refund could not be processed. Your original booking
                    details remain in place; please contact the tour operator.
                  </p>
                ) : modificationRequest.paymentAdjustmentStatus === "Refunded" ? (
                  <p>
                    Your approved change is applied and the price difference
                    has been refunded.
                  </p>
                ) : modificationRequest.paymentAdjustmentStatus === "Paid" ? (
                  <p>
                    Your balance payment is complete and the approved changes
                    are applied.
                  </p>
                ) : modificationRequest.paymentAdjustmentStatus === "No price difference" ? (
                  <p>
                    Modification approved and applied. There is no price
                    difference.
                  </p>
                ) : (
                  <p>Modification approved and applied to your booking.</p>
                )}
                {modificationRequest.revisedAmount !== undefined && (
                  <p>
                    Revised booking total: {peso.format(modificationRequest.revisedAmount)}.
                  </p>
                )}
                {modificationRequest.appliedChanges && modificationRequest.paymentAdjustmentStatus !== "Payment due" && (
                  <p className="text-xs text-[#718078]">
                    Updated booking details: {formatDate(modificationRequest.appliedChanges.tourDate)} ·{" "}
                    {modificationRequest.appliedChanges.guests}{" "}
                    {modificationRequest.appliedChanges.guests === 1 ? "guest" : "guests"}.
                  </p>
                )}
                {canRequestModification && (
                  <button
                    type="button"
                    onClick={() => onRequestModification(booking)}
                    disabled={isRequestingModification}
                    className="mt-2 rounded-lg border border-[#dfe7df] bg-[#f7f8f3] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                  >
                    {isRequestingModification
                      ? "Submitting request..."
                      : "Request another modification"}
                  </button>
                )}
              </div>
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
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("");
  const [departureFrom, setDepartureFrom] = useState("");
  const [departureTo, setDepartureTo] = useState("");
  const [error, setError] = useState("");
  const [paymentReturnError, setPaymentReturnError] = useState("");
  const [requestingCancellationId, setRequestingCancellationId] = useState(null);
  const [cancellationBooking, setCancellationBooking] = useState(null);
  const [cancellationError, setCancellationError] = useState("");
  const [requestingModificationId, setRequestingModificationId] = useState(null);
  const [payingModificationId, setPayingModificationId] = useState(null);
  const [modificationBooking, setModificationBooking] = useState(null);
  const [modificationError, setModificationError] = useState("");
  const [paymentReturn, setPaymentReturn] = useState(false);
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewError, setReviewError] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [ticketBooking, setTicketBooking] = useState(null);

  useEffect(() => {
    return onAuthStateChanged(auth, setUser);
  }, []);

  useEffect(() => {
    if (user === undefined) return undefined;
    const url = new URLSearchParams(location.search);
    const pendingPaymentIntentId = sessionStorage.getItem(
      "pendingPaymentIntentId",
    );
    const pendingModificationPaymentIntentId = sessionStorage.getItem(
      "pendingModificationPaymentIntentId",
    );
    const paymentIntentClientSecret = url.get("payment_intent_client_secret");
    const isPaymentReturn =
      url.get("payment") === "success"
      || Boolean(paymentIntentClientSecret)
      || Boolean(pendingPaymentIntentId)
      || Boolean(pendingModificationPaymentIntentId);
    if (!isPaymentReturn) return undefined;

    let cancelled = false;
    async function reconcilePaymentReturn() {
      try {
        let paymentResult = null;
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
          paymentResult = await recordSuccessfulPayment(user, paymentIntent.id);
        } else if (pendingModificationPaymentIntentId) {
          if (!user) {
            throw new Error("Sign in with the account used to pay to view this booking.");
          }
          paymentResult = await recordSuccessfulPayment(
            user,
            pendingModificationPaymentIntentId,
          );
        } else if (pendingPaymentIntentId) {
          if (!user) {
            throw new Error("Sign in with the account used to pay to view this booking.");
          }
          paymentResult = await recordSuccessfulPayment(user, pendingPaymentIntentId);
        }

        if (cancelled) return;
        sessionStorage.removeItem("pendingPaymentIntentId");
        sessionStorage.removeItem("pendingModificationPaymentIntentId");
        sessionStorage.removeItem("pendingBooking");
        sessionStorage.removeItem("pendingModificationPayment");
        navigate(location.pathname, { replace: true });
        setPaymentReturn(true);
        setPaymentReturnError("");
        setError("");
        notifySuccess(
          paymentResult?.modification || url.get("type") === "modification"
            ? "Balance payment confirmed and your booking changes are applied."
            : "Payment and booking confirmed successfully.",
        );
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

  useEffect(() => {
    if (!location.hash || !bookings.length) return;
    const targetId = location.hash.slice(1);
    document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
  }, [bookings, location.hash]);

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
        ...appendBookingNotification(createBookingNotificationEvent({
          type: "cancellation",
          title: "Cancellation request submitted",
          message: `Your cancellation request for ${booking.tourName || "your tour"} was submitted and is awaiting admin review.`,
          status: "Requested",
        })),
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

  async function requestModification(booking, changes) {
    if (
      !user
      || booking.userId !== user.uid
      || booking.paymentStatus !== "Paid"
      || !Number.isInteger(changes.guests)
      || changes.guests < 1
      || changes.guests > 20
      || (changes.adults !== undefined
        && (
          !Number.isInteger(changes.adults)
          || changes.adults < 1
          || !Number.isInteger(changes.children)
          || changes.children < 0
          || changes.adults + changes.children !== changes.guests
        ))
      || !changes.tourDate
      || ["cancelled", "declined", "completed"].includes(
        String(booking.status || "").toLowerCase(),
      )
      || !canSubmitAnotherModification(booking.modificationRequest)
      || ["Requested", "Approved"].includes(booking.cancellationStatus)
    ) {
      return false;
    }
    setRequestingModificationId(booking.id);
    setModificationError("");
    try {
      await updateDoc(doc(db, "bookings", booking.id), {
        modificationRequest: {
          requestId: crypto.randomUUID(),
          status: "Requested",
          changes: {
            tourDate: changes.tourDate,
            guests: changes.guests,
            ...(changes.adults !== undefined
              ? { adults: changes.adults, children: changes.children }
              : {}),
            notes: changes.notes,
          },
          requestedAt: serverTimestamp(),
          requestedBy: user.uid,
        },
        ...appendBookingNotification(createBookingNotificationEvent({
          type: "modification",
          title: "Booking modification requested",
          message: `Your modification request for ${booking.tourName || "your tour"} was submitted and is awaiting operator review.`,
          status: "Requested",
        })),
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

  function payRemainingModificationBalance(booking) {
    try {
      setPayingModificationId(booking.id);
      setPaymentReturnError("");
      sessionStorage.setItem(
        "pendingModificationPayment",
        JSON.stringify({
          bookingId: booking.id,
          tourName: booking.tourName || "your tour",
          place: booking.place || "Trip package",
        }),
      );
      navigate("/payment?modification=1");
    } catch (error) {
      console.error("Unable to start modification balance payment:", error);
      setPaymentReturnError(
        "Unable to start the remaining balance payment. Please try again.",
      );
      setPayingModificationId(null);
    }
  }

  async function submitReview(rating, comment) {
    if (!user || !reviewBooking || reviewBooking.userId !== user.uid) return false;
    setIsSubmittingReview(true);
    setReviewError("");
    try {
      await submitTourReview(user, reviewBooking.id, rating, comment);
      setReviewBooking(null);
      notifySuccess("Your review and rating have been submitted. Thank you!");
      return true;
    } catch (requestError) {
      console.error("Unable to submit tour review:", requestError);
      setReviewError(requestError.message || "Unable to submit your review.");
      return false;
    } finally {
      setIsSubmittingReview(false);
    }
  }

  const bookingStatuses = [...new Set(
    bookings.map((booking) => String(booking.status || "Pending")),
  )].sort((first, second) => first.localeCompare(second));
  const paymentStatuses = [...new Set(
    bookings
      .map((booking) => String(booking.paymentStatus || "").trim())
      .filter(Boolean),
  )].sort((first, second) => first.localeCompare(second));
  const searchQuery = bookingSearch.trim().toLowerCase();
  const filteredBookings = useMemo(
    () => bookings.filter((booking) => {
      const searchableText = [
        booking.id,
        booking.tourName,
        booking.place,
        booking.tourId,
        booking.packageId,
        booking.notes,
      ].filter(Boolean).join(" ").toLowerCase();
      const bookingStatus = String(booking.status || "Pending");
      const paymentStatus = String(booking.paymentStatus || "").trim();
      const departureDate = String(booking.tourDate || "").slice(0, 10);

      return (
        (!searchQuery || searchableText.includes(searchQuery))
        && (!bookingStatusFilter || bookingStatus === bookingStatusFilter)
        && (!paymentStatusFilter || paymentStatus === paymentStatusFilter)
        && (!departureFrom || (departureDate && departureDate >= departureFrom))
        && (!departureTo || (departureDate && departureDate <= departureTo))
      );
    }),
    [
      bookings,
      searchQuery,
      bookingStatusFilter,
      paymentStatusFilter,
      departureFrom,
      departureTo,
    ],
  );
  const { upcoming, history } = useMemo(() => {
    const pastStatuses = new Set(["cancelled", "completed", "declined"]);
    return filteredBookings.reduce(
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
  }, [filteredBookings]);
  const hasBookingFilters = bookingSearch
    || bookingStatusFilter
    || paymentStatusFilter
    || departureFrom
    || departureTo;

  function clearBookingFilters() {
    setBookingSearch("");
    setBookingStatusFilter("");
    setPaymentStatusFilter("");
    setDepartureFrom("");
    setDepartureTo("");
  }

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
            <section className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <label className="text-xs font-semibold text-[#59675e] sm:col-span-2 xl:col-span-1">
                  Search bookings
                  <input
                    type="search"
                    value={bookingSearch}
                    onChange={(event) => setBookingSearch(event.target.value)}
                    placeholder="Tour, destination, or booking ID"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#dfe7df] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#59675e]">
                  Booking status
                  <select
                    value={bookingStatusFilter}
                    onChange={(event) => setBookingStatusFilter(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#dfe7df] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
                  >
                    <option value="">All statuses</option>
                    {bookingStatuses.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#59675e]">
                  Payment status
                  <select
                    value={paymentStatusFilter}
                    onChange={(event) => setPaymentStatusFilter(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#dfe7df] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
                  >
                    <option value="">All payment statuses</option>
                    {paymentStatuses.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#59675e]">
                  Departure from
                  <input
                    type="date"
                    value={departureFrom}
                    max={departureTo || undefined}
                    onChange={(event) => setDepartureFrom(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#dfe7df] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
                  />
                </label>
                <label className="text-xs font-semibold text-[#59675e]">
                  Departure to
                  <input
                    type="date"
                    value={departureTo}
                    min={departureFrom || undefined}
                    onChange={(event) => setDepartureTo(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#dfe7df] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
                  />
                </label>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#718078]" aria-live="polite">
                  Showing {filteredBookings.length} of {bookings.length}{" "}
                  {bookings.length === 1 ? "booking" : "bookings"}
                </p>
                {hasBookingFilters && (
                  <button
                    type="button"
                    onClick={clearBookingFilters}
                    className="text-xs font-semibold text-[#315b47] underline underline-offset-4"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </section>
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
                    id={`booking-${booking.id}`}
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
                    onPayRemainingBalance={payRemainingModificationBalance}
                    isPayingRemainingBalance={payingModificationId === booking.id}
                    onReviewTour={(selectedBooking) => {
                      setReviewError("");
                      setReviewBooking(selectedBooking);
                    }}
                     onOpenTicket={setTicketBooking}
                  />
                  ))}
                </div>
              ) : (
                <EmptyBookings message={hasBookingFilters
                  ? "No upcoming bookings match your search and filters."
                  : "You do not have any upcoming bookings."} />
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
                    id={`booking-${booking.id}`}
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
                    onPayRemainingBalance={payRemainingModificationBalance}
                    isPayingRemainingBalance={payingModificationId === booking.id}
                    onReviewTour={(selectedBooking) => {
                      setReviewError("");
                      setReviewBooking(selectedBooking);
                    }}
                     onOpenTicket={setTicketBooking}
                  />
                  ))}
                </div>
              ) : (
                <EmptyBookings message={hasBookingFilters
                  ? "No booking history matches your search and filters."
                  : "Your completed or cancelled bookings will appear here."} />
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
          onSubmit={(changes) =>
            requestModification(modificationBooking, changes)
          }
        />
      )}
      {reviewBooking && (
        <TourReviewModal
          booking={reviewBooking}
          error={reviewError}
          isSubmitting={isSubmittingReview}
          onCancel={() => {
            if (!isSubmittingReview) setReviewBooking(null);
          }}
          onSubmit={submitReview}
        />
      )}
      {ticketBooking && (
        <PrintableTicket
          booking={ticketBooking}
          onClose={() => setTicketBooking(null)}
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
  const usesAgePricing = Number.isInteger(Number(booking.adults))
    && Number(booking.adults) > 0;
  const [tourDate, setTourDate] = useState(
    String(booking.tourDate || "").slice(0, 10),
  );
  const [adults, setAdults] = useState(
    String(usesAgePricing ? booking.adults : booking.guests || 1),
  );
  const [children, setChildren] = useState(
    String(usesAgePricing ? booking.children || 0 : 0),
  );
  const [notes, setNotes] = useState(booking.notes || "");
  const guestCount = Number(adults) + (usesAgePricing ? Number(children) : 0);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  async function handleSubmit(event) {
    event.preventDefault();
    if (
      !tourDate
      || !Number.isInteger(guestCount)
      || guestCount < 1
      || guestCount > 20
    ) return;
    await onSubmit({
      tourDate,
      guests: guestCount,
      ...(usesAgePricing
        ? { adults: Number(adults), children: Number(children) }
        : {}),
      notes: notes.trim(),
    });
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="modification-request-title"
        className="w-full max-w-lg rounded-3xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#71866f]">
          Booking modification
        </p>
        <h2 id="modification-request-title" className="mt-2 font-serif text-3xl">
          Update your trip
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686b64]">
          Choose the booking details you want to change for{" "}
          <strong>{booking.tourName || "this trip"}</strong>. The operator will
          review your request before applying it.
        </p>
        <div className="mt-5 rounded-xl bg-[#edf5ee] px-4 py-3 text-sm text-[#315b47]">
          <p className="font-semibold">Current booking</p>
          <p className="mt-1">
            {formatDate(booking.tourDate)} · {booking.guests || 1}{" "}
            {(booking.guests || 1) === 1 ? "guest" : "guests"} ·{" "}
            {peso.format(Number(booking.amount || 0))} paid
          </p>
          <p className="mt-2 text-xs leading-5">
            If the approved changes increase the price, you can pay the
            difference securely here. If the price decreases, the difference
            will be refunded to your original payment method.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label
            className="block text-xs font-semibold text-[#59675e]"
          >
            Requested departure date
            <input
              type="date"
              value={tourDate}
              min={today}
              onChange={(event) => setTourDate(event.target.value)}
              required
              className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
            />
          </label>
          {usesAgePricing ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#59675e]">
                Adults
                <input
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  value={adults}
                  onChange={(event) => setAdults(event.target.value)}
                  required
                  className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
                />
              </label>
              <label className="block text-xs font-semibold text-[#59675e]">
                Children
                <input
                  type="number"
                  min="0"
                  max="19"
                  step="1"
                  value={children}
                  onChange={(event) => setChildren(event.target.value)}
                  required
                  className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
                />
              </label>
            </div>
          ) : (
            <label className="block text-xs font-semibold text-[#59675e]">
              Number of guests
              <input
                type="number"
                min="1"
                max="20"
                step="1"
                value={adults}
                onChange={(event) => setAdults(event.target.value)}
                required
                className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
              />
            </label>
          )}
          <label className="block text-xs font-semibold text-[#59675e]">
            Booking notes / special requests
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Anything the tour operator should know?"
              className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
            />
          </label>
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
              disabled={
                isSubmitting
                || !tourDate
                || !Number.isInteger(guestCount)
                || guestCount < 1
                || guestCount > 20
              }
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

function TourReviewModal({
  booking,
  error,
  isSubmitting,
  onCancel,
  onSubmit,
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (rating < 1 || rating > 5) return;
    await onSubmit(rating, comment.trim());
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-review-title"
        className="w-full max-w-lg rounded-3xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#71866f]">
          Share your experience
        </p>
        <h2 id="tour-review-title" className="mt-2 font-serif text-2xl">
          Rate {booking.tourName || "your tour"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686b64]">
          Your trip is complete. Your review can help other travelers decide whether this tour is right for them.
        </p>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <fieldset>
            <legend className="text-xs font-semibold text-[#59675e]">
              Your rating
            </legend>
            <div className="mt-2 flex gap-2" role="group" aria-label="Choose a rating from one to five stars">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
                  aria-pressed={rating === value}
                  className={`text-3xl ${value <= rating ? "text-[#a87526]" : "text-[#d8d9cf]"}`}
                >
                  ★
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block text-xs font-semibold text-[#59675e]">
            Review (optional)
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={1000}
              rows={4}
              placeholder="What did you enjoy about the tour?"
              className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal outline-none focus:border-[#66816c]"
            />
            <span className="mt-1 block text-right text-xs font-normal text-[#879289]">
              {comment.length}/1000
            </span>
          </label>
          {error && (
            <p role="alert" className="text-sm text-[#a13e2b]">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || rating < 1}
              className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Submit review"}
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
  const refund = calculateCancellationRefund(booking);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason) return;
    await onSubmit(trimmedReason);
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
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
          review your request before processing the refund.
        </p>
        <div className="mt-4 rounded-xl bg-[#edf5ee] px-4 py-3 text-sm text-[#315b47]">
          <p className="font-semibold">
            Cancellation policy: {booking.cancellationPolicy || "Standard"} · {refund.percentage}% refund
          </p>
          <p className="mt-1">
            Estimated refund: {peso.format(refund.amount)} of {peso.format(Number(booking.amount || 0))}.
            The refund is processed after admin approval.
          </p>
        </div>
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
