import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { stripeServerUrl } from "../../services/stripePayments.js";
import { recordActivity } from "../../services/firebase/activity.js";
import { peso } from "../../utils/formatters.js";

const stripePromise = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || "",
  {
    developerTools: {
      assistant: {
        enabled: false,
      },
    },
  },
);

async function confirmPaidBooking(user, paymentIntentId) {
  const idToken = await user.getIdToken();
  let response;
  try {
    response = await fetch(`${stripeServerUrl}/api/confirm-payment`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paymentIntentId }),
    });
  } catch (error) {
    throw new Error(
      `Payment succeeded, but we could not reach the booking server at ${stripeServerUrl}. Your payment will be recorded when Stripe retries its webhook; contact support if it does not appear.`,
      { cause: error },
    );
  }
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || "Payment succeeded, but the booking could not be recorded yet.");
  }
}

function EmbeddedPaymentForm({
  user,
  tourName,
  isModificationPayment,
  setError,
}) {
  const navigate = useNavigate();
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const paymentIntentStorageKey = isModificationPayment
    ? "pendingModificationPaymentIntentId"
    : "pendingPaymentIntentId";
  const [paymentIntentIdToRecord, setPaymentIntentIdToRecord] = useState(
    () => sessionStorage.getItem(paymentIntentStorageKey) || "",
  );
  const paymentSucceeded = Boolean(paymentIntentIdToRecord);
  const successUrl = isModificationPayment
    ? "/bookings?payment=success&type=modification"
    : "/bookings?payment=success";

  async function retryBookingRecording() {
    if (!paymentIntentIdToRecord) return;
    setIsProcessing(true);
    setError("");
    try {
      await confirmPaidBooking(user, paymentIntentIdToRecord);
      sessionStorage.removeItem(paymentIntentStorageKey);
      sessionStorage.removeItem(
        isModificationPayment ? "pendingModificationPayment" : "pendingBooking",
      );
      navigate(successUrl);
    } catch (recordError) {
      console.error("Unable to retry paid booking confirmation:", recordError);
      setError(recordError.message || "We could not record your booking yet.");
      setIsProcessing(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!stripe || !elements || !user) return;
    setIsProcessing(true);
    setError("");

    try {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}${successUrl}`,
        },
        redirect: "if_required",
      });
      if (result.error) {
        throw new Error(result.error.message || "Payment was not completed.");
      }
      if (result.paymentIntent?.status === "succeeded") {
        sessionStorage.setItem(paymentIntentStorageKey, result.paymentIntent.id);
        setPaymentIntentIdToRecord(result.paymentIntent.id);
        setError("");
        await confirmPaidBooking(user, result.paymentIntent.id);
        sessionStorage.removeItem(paymentIntentStorageKey);
        sessionStorage.removeItem(
          isModificationPayment ? "pendingModificationPayment" : "pendingBooking",
        );
        navigate(successUrl);
        return;
      }
      setError("Payment is processing. Your booking will appear after confirmation.");
      setIsProcessing(false);
    } catch (paymentError) {
      console.error("Unable to confirm Stripe payment:", paymentError);
      setError(paymentError.message || "We could not complete payment.");
      setIsProcessing(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5">
      {paymentSucceeded ? (
        <div
          className="rounded-xl bg-[#e8f2e8] px-4 py-3 text-sm text-[#315b47]"
          role="status"
        >
          <p className="font-semibold">Payment received</p>
          <p className="mt-1">
            Your payment is complete. We are saving your booking; you do not
            need to submit payment again.
          </p>
        </div>
      ) : (
        <>
          <PaymentElement />
          <button
            type="submit"
            disabled={!stripe || !elements || !user || isProcessing}
            className="w-full rounded-full bg-[#315b47] px-5 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isProcessing
              ? "Processing payment..."
              : isModificationPayment
                ? "Pay remaining balance"
                : "Pay securely with Stripe"}
          </button>
          <p className="text-xs text-[#7a7b75]">
            You are paying for {tourName}.
          </p>
        </>
      )}
      {paymentIntentIdToRecord && (
        <button
          type="button"
          onClick={retryBookingRecording}
          disabled={isProcessing}
          className="w-full rounded-full border border-[#315b47] px-5 py-3 text-sm font-semibold text-[#315b47] disabled:opacity-50"
        >
          {isProcessing ? "Recording payment..." : "Retry payment confirmation"}
        </button>
      )}
    </form>
  );
}

function Payment({ user }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(null);
  const [checkoutReservationId, setCheckoutReservationId] = useState("");
  const [modificationPayment, setModificationPayment] = useState(null);
  const [error, setError] = useState("");
  const [paymentSetup, setPaymentSetup] = useState(null);
  const [isAbandoningCheckout, setIsAbandoningCheckout] = useState(false);

  async function handleBackToTrips(event) {
    event.preventDefault();
    setError("");
    if (!draft) {
      navigate("/trips");
      return;
    }

    setIsAbandoningCheckout(true);
    try {
      if (user) {
        const idToken = await user.getIdToken();
        const response = await fetch(
          `${stripeServerUrl}/api/customer/booking-checkout/cancel`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${idToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              draftId: draft.draftId,
              reservationId: checkoutReservationId || draft.reservationId,
            }),
          },
        );
        const data = await response.json();
        if (!response.ok || data?.cancelled !== true) {
          throw new Error(data?.error || "Unable to cancel your unpaid checkout.");
        }
      }

      sessionStorage.removeItem("pendingBooking");
      sessionStorage.removeItem("pendingPaymentIntentId");
      void recordActivity(
        user,
        "booking_checkout_cancelled",
        `Cancelled checkout for ${draft?.tourName || "a tour"}`,
        { tourId: draft?.tourId || "", draftId: draft?.draftId || "" },
      ).catch((activityError) =>
        console.error("Unable to record checkout cancellation activity:", activityError),
      );
      navigate("/trips");
    } catch (cancelError) {
      console.error("Unable to leave unpaid booking checkout:", cancelError);
      setError(cancelError.message || "Unable to cancel your unpaid checkout.");
    } finally {
      setIsAbandoningCheckout(false);
    }
  }

  useEffect(() => {
    try {
      const isModificationPayment =
        new URLSearchParams(location.search).get("modification") === "1";
      if (isModificationPayment) {
        setCheckoutReservationId("");
        const storedPayment = sessionStorage.getItem("pendingModificationPayment");
        if (!storedPayment) {
          setModificationPayment(null);
          setDraft(null);
          setError("No approved modification balance was found.");
          return;
        }
        const parsedPayment = JSON.parse(storedPayment);
        if (!parsedPayment.bookingId) {
          throw new Error("The modification payment details are incomplete.");
        }
        setModificationPayment(parsedPayment);
        setDraft(null);
        return;
      }
      setModificationPayment(null);
      const storedDraft = sessionStorage.getItem("pendingBooking");
      if (!storedDraft) {
        setDraft(null);
        setCheckoutReservationId("");
        return;
      }
      const parsedDraft = JSON.parse(storedDraft);
      if (!parsedDraft.draftId) {
        parsedDraft.draftId = crypto.randomUUID();
        sessionStorage.setItem("pendingBooking", JSON.stringify(parsedDraft));
      }
      setDraft(parsedDraft);
      setCheckoutReservationId(parsedDraft.reservationId || "");
    } catch (draftError) {
      console.error("Unable to load payment draft:", draftError);
      setError("We could not load your booking details.");
    }
  }, [location.search]);

  useEffect(() => {
    if ((!draft && !modificationPayment) || !user) return;
    let cancelled = false;
    async function createPaymentIntent() {
      try {
        if (!stripeServerUrl) {
          throw new Error("VITE_STRIPE_SERVER_URL is not configured for this deployment.");
        }
        setError("");
        const idToken = await user.getIdToken();
        let response;
        const isModificationPayment = Boolean(modificationPayment);
        try {
          response = await fetch(isModificationPayment
            ? `${stripeServerUrl}/api/customer/bookings/${encodeURIComponent(modificationPayment.bookingId)}/modification-payment-intent`
            : `${stripeServerUrl}/api/create-payment-intent`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${idToken}`,
                "Content-Type": "application/json",
              },
              body: isModificationPayment
                ? JSON.stringify({})
                : JSON.stringify({
                    tourId: draft.tourId,
                    guests: draft.guests,
                    adults: draft.adults || 0,
                    children: draft.children || 0,
                    notes: draft.notes || "",
                    draftId: draft.draftId,
                  }),
            });
        } catch (networkError) {
          throw new Error(
            `Unable to reach the payment server at ${stripeServerUrl}. Check that the Express server is running and VITE_STRIPE_SERVER_URL points to it.`,
            { cause: networkError },
          );
        }
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || "Unable to prepare payment.");
        }
        if (data.confirmed && !cancelled) {
          sessionStorage.removeItem(
            isModificationPayment ? "pendingModificationPayment" : "pendingBooking",
          );
          navigate(
            isModificationPayment
              ? "/bookings?payment=success&type=modification"
              : "/bookings?payment=success",
          );
          return;
        }
        if (!data?.clientSecret) {
          throw new Error(data?.error || "Unable to prepare payment.");
        }
        if (!cancelled) {
          if (!isModificationPayment && data.reservationId) {
            const updatedDraft = {
              ...draft,
              reservationId: data.reservationId,
            };
            sessionStorage.setItem(
              "pendingBooking",
              JSON.stringify(updatedDraft),
            );
            setCheckoutReservationId(data.reservationId);
          }
          setPaymentSetup({
            key: isModificationPayment
              ? `modification:${modificationPayment.bookingId}`
              : `booking:${draft.draftId}`,
            clientSecret: data.clientSecret,
            amount: Number(data.amount || draft?.amount || 0),
            guests: Number(data.guests || draft?.guests || 0),
          });
        }
      } catch (paymentError) {
        console.error("Unable to create Stripe PaymentIntent:", paymentError);
        if (!cancelled) setError(paymentError.message);
      }
    }
    createPaymentIntent();
    return () => {
      cancelled = true;
    };
  }, [draft, modificationPayment, user, navigate]);

  const isModificationPayment = Boolean(modificationPayment);
  const paymentKey = modificationPayment
    ? `modification:${modificationPayment.bookingId}`
    : draft ? `booking:${draft.draftId}` : "";
  const hasPaymentDetails = Boolean(draft || modificationPayment);
  const total = paymentSetup?.key === paymentKey
    ? Number(paymentSetup.amount || 0)
    : Number(draft?.amount || 0);
  const guests = paymentSetup?.key === paymentKey
    ? Number(paymentSetup.guests || draft?.guests || 0)
    : Number(draft?.guests || 0);
  const tourName = modificationPayment?.tourName || draft?.tourName || "Your selected trip";

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-[#20231f]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16 lg:px-14">
        <Link
          to="/trips"
          onClick={handleBackToTrips}
          aria-disabled={isAbandoningCheckout}
          className={`text-xs font-semibold text-[#596b58] hover:text-[#315b47] ${
            isAbandoningCheckout ? "pointer-events-none opacity-60" : ""
          }`}
        >
          {isAbandoningCheckout ? "Cancelling checkout..." : "← Back to trips"}
        </Link>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="rounded-3xl border border-[#e3e9e3] bg-white p-6 shadow-sm sm:p-8">
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
              Secure checkout
            </p>
            <h1 className="mt-3 font-serif text-4xl tracking-[-1px] sm:text-5xl">
              Complete your payment
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#7a7b75]">
              {isModificationPayment
                ? "Your approved booking changes will be applied after Stripe confirms the balance payment."
                : "Your booking will only be submitted after Stripe confirms a successful payment."}
            </p>
            {!user && (
              <div className="mt-6 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]">
                Please sign in before continuing with payment.
              </div>
            )}
            {!hasPaymentDetails && (
              <div className="mt-6 rounded-xl bg-[#f7f8f3] px-4 py-3 text-sm text-[#686b64]">
                No pending payment was found. Return to your bookings or trips page to continue.
              </div>
            )}
            {hasPaymentDetails && paymentSetup?.key !== paymentKey && !error && user && (
              <p className="mt-8 text-sm text-[#7a7b75]">
                Preparing your secure payment form...
              </p>
            )}
            {hasPaymentDetails && paymentSetup?.key === paymentKey && (
              <Elements
                key={paymentKey}
                stripe={stripePromise}
                options={{
                  clientSecret: paymentSetup.clientSecret,
                  appearance: { theme: "stripe" },
                }}
              >
                <EmbeddedPaymentForm
                  user={user}
                  tourName={tourName}
                  isModificationPayment={isModificationPayment}
                  setError={setError}
                />
              </Elements>
            )}
            {error && <p role="alert" className="mt-5 text-sm text-[#a13e2b]">{error}</p>}
          </section>
          <aside className="h-fit rounded-3xl bg-[#315b47] p-6 text-white shadow-lg sm:p-7">
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#cfe0cf]">Order summary</p>
            <h2 className="mt-3 font-serif text-2xl">{tourName}</h2>
            <p className="mt-1 text-sm text-[#dce9dc]">{modificationPayment?.place || draft?.place || "Trip package"}</p>
            <div className="mt-6 space-y-3 border-t border-white/20 pt-5 text-sm text-[#dce9dc]">
              {!isModificationPayment && (
                <>
                  <div className="flex justify-between gap-4"><span>Guests</span><span>{guests || "—"}</span></div>
                  <div className="flex justify-between gap-4"><span>Price per guest</span><span>{peso.format(total / (guests || 1))}</span></div>
                </>
              )}
              <div className="flex justify-between gap-4 border-t border-white/20 pt-4 text-base font-semibold text-white"><span>{isModificationPayment ? "Remaining balance" : "Total"}</span><span>{peso.format(total)}</span></div>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default Payment;
