import { useEffect, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import Footer from "../../components/customer/Footer.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import { peso } from "../../utils/formatters.js";

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || "");

function EmbeddedPaymentForm({ user, draft, setError }) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!stripe || !elements || !user) return;
    setIsProcessing(true);
    setError("");

    try {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/bookings?payment=success`,
        },
        redirect: "if_required",
      });
      if (result.error) {
        throw new Error(result.error.message || "Payment was not completed.");
      }
      if (result.paymentIntent?.status === "succeeded") {
        sessionStorage.removeItem("pendingBooking");
        window.location.href = "/bookings?payment=success";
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
      <PaymentElement />
      <button
        type="submit"
        disabled={!stripe || !elements || !user || isProcessing}
        className="w-full rounded-full bg-[#315b47] px-5 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isProcessing ? "Processing payment..." : "Pay securely with Stripe"}
      </button>
      <p className="text-xs text-[#7a7b75]">
        You are paying for {draft.tourName}.
      </p>
    </form>
  );
}

function Payment({ user }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [paymentSetup, setPaymentSetup] = useState(null);

  useEffect(() => {
    try {
      const storedDraft = sessionStorage.getItem("pendingBooking");
      if (!storedDraft) {
        setDraft(null);
        return;
      }
      const parsedDraft = JSON.parse(storedDraft);
      if (!parsedDraft.draftId) {
        parsedDraft.draftId = crypto.randomUUID();
        sessionStorage.setItem("pendingBooking", JSON.stringify(parsedDraft));
      }
      setDraft(parsedDraft);
    } catch (draftError) {
      console.error("Unable to load payment draft:", draftError);
      setError("We could not load your booking details.");
    }
  }, []);

  useEffect(() => {
    if (!draft || !user) return;
    let cancelled = false;
    async function createPaymentIntent() {
      try {
        setError("");
        const idToken = await user.getIdToken();
        const response = await fetch(
          `${import.meta.env.VITE_STRIPE_SERVER_URL || "http://localhost:4242"}/api/create-payment-intent`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${idToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              tourId: draft.tourId,
              guests: draft.guests,
              notes: draft.notes || "",
              draftId: draft.draftId,
            }),
          },
        );
        const data = await response.json();
        if (!response.ok || !data?.clientSecret) {
          throw new Error(data?.error || "Unable to prepare payment.");
        }
        if (!cancelled) {
          setPaymentSetup({
            draftId: draft.draftId,
            clientSecret: data.clientSecret,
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
  }, [draft, user]);

  const total = Number(draft?.amount || 0);

  return (
    <div className="min-h-screen bg-[#f6f8f5] text-[#20231f]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16 lg:px-14">
        <a href="/trips" className="text-xs font-semibold text-[#596b58] hover:text-[#315b47]">
          ← Back to trips
        </a>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="rounded-3xl border border-[#e3e9e3] bg-white p-6 shadow-sm sm:p-8">
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
              Secure checkout
            </p>
            <h1 className="mt-3 font-serif text-4xl tracking-[-1px] sm:text-5xl">
              Complete your payment
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#7a7b75]">
              Your booking will only be submitted after Stripe confirms a successful payment.
            </p>
            {!user && (
              <div className="mt-6 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]">
                Please sign in before continuing with payment.
              </div>
            )}
            {!draft && (
              <div className="mt-6 rounded-xl bg-[#f7f8f3] px-4 py-3 text-sm text-[#686b64]">
                No pending booking was found. Return to the trips page and choose a package.
              </div>
            )}
            {draft && paymentSetup?.draftId !== draft.draftId && !error && user && (
              <p className="mt-8 text-sm text-[#7a7b75]">
                Preparing your secure payment form...
              </p>
            )}
            {draft && paymentSetup?.draftId === draft.draftId && (
              <Elements
                stripe={stripePromise}
                options={{
                  clientSecret: paymentSetup.clientSecret,
                  appearance: { theme: "stripe" },
                }}
              >
                <EmbeddedPaymentForm
                  user={user}
                  draft={draft}
                  setError={setError}
                />
              </Elements>
            )}
            {error && <p role="alert" className="mt-5 text-sm text-[#a13e2b]">{error}</p>}
          </section>
          <aside className="h-fit rounded-3xl bg-[#315b47] p-6 text-white shadow-lg sm:p-7">
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#cfe0cf]">Order summary</p>
            <h2 className="mt-3 font-serif text-2xl">{draft?.tourName || "Your selected trip"}</h2>
            <p className="mt-1 text-sm text-[#dce9dc]">{draft?.place || "Trip package"}</p>
            <div className="mt-6 space-y-3 border-t border-white/20 pt-5 text-sm text-[#dce9dc]">
              <div className="flex justify-between gap-4"><span>Guests</span><span>{draft?.guests || "—"}</span></div>
              <div className="flex justify-between gap-4"><span>Price per guest</span><span>{peso.format(total / (draft?.guests || 1))}</span></div>
              <div className="flex justify-between gap-4 border-t border-white/20 pt-4 text-base font-semibold text-white"><span>Total</span><span>{peso.format(total)}</span></div>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default Payment;
