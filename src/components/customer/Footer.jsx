import { useEffect, useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import logo from "../../assets/logo-128.jpg";
import { db } from "../../services/firebase/firebase.js";

function Footer() {
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [contactError, setContactError] = useState("");
  const [contactSent, setContactSent] = useState(false);

  useEffect(() => {
    function handleOpenContact() {
      setContactError("");
      setContactSent(false);
      setIsContactOpen(true);
    }
    window.addEventListener("open-contact", handleOpenContact);
    return () => window.removeEventListener("open-contact", handleOpenContact);
  }, []);

  async function handleContactSubmit(event) {
    event.preventDefault();
    setContactError("");
    setIsSending(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      await addDoc(collection(db, "contactMessages"), {
        name: String(form.get("name") || "").trim(),
        email: String(form.get("email") || "").trim(),
        message: String(form.get("message") || "").trim(),
        createdAt: serverTimestamp(),
      });
      formElement.reset();
      setContactSent(true);
    } catch (error) {
      console.error("Unable to send contact message:", error);
      setContactError(
        error?.code === "permission-denied"
          ? "Messages are not enabled yet. Please try again later."
          : "We could not send your message. Please try again.",
      );
    } finally {
      setIsSending(false);
    }
  }

  return (
    <footer className="border-t border-[#eae7e0]">
      <div className="mx-auto flex max-w-360 flex-col gap-5 px-5 py-7 text-[11px] text-[#81827b] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-14">
        <a
          href="#"
          className="flex items-center gap-2 font-serif text-lg font-semibold text-[#303630]"
        >
          <img src={logo} alt="" className="h-7 w-7 rounded-full object-cover" />
          elsewhere
        </a>
        <span>Small trips. Big feelings. © 2025 elsewhere.</span>
        <div className="flex gap-5 font-medium text-[#60635d]">
          <a href="#our-story" className="hover:text-[#315b47]">
            Instagram
          </a>
          <button
            type="button"
            onClick={() => {
              setContactError("");
              setContactSent(false);
              setIsContactOpen(true);
            }}
            className="cursor-pointer transition-colors hover:text-[#315b47] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
          >
            Contact
          </button>
          <button
            type="button"
            onClick={() => setIsTermsOpen(true)}
            className="cursor-pointer transition-colors hover:text-[#315b47] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
          >
            Terms
          </button>
        </div>
      </div>
      {isContactOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSending) {
              setIsContactOpen(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-title"
            className="w-full max-w-lg rounded-2xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                  We would love to hear from you
                </p>
                <h2 id="contact-title" className="mt-2 font-serif text-3xl">
                  Contact elsewhere
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close contact form"
                disabled={isSending}
                onClick={() => setIsContactOpen(false)}
                className="text-2xl leading-none text-[#686b64] disabled:opacity-50"
              >
                ×
              </button>
            </div>
            {contactSent ? (
              <div className="mt-6">
                <p role="status" className="text-sm leading-6 text-[#315b47]">
                  Thanks for reaching out. Your message has been sent.
                </p>
                <button
                  type="button"
                  onClick={() => setIsContactOpen(false)}
                  className="mt-5 rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                <label className="block text-sm font-semibold text-[#394d3d]">
                  Name
                  <input
                    name="name"
                    autoComplete="name"
                    placeholder="Your name"
                    maxLength={100}
                    required
                    className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#394d3d]">
                  Email
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    maxLength={254}
                    required
                    className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
                  />
                </label>
                <label className="block text-sm font-semibold text-[#394d3d]">
                  Message
                  <textarea
                    name="message"
                    rows="4"
                    placeholder="How can we help?"
                    maxLength={3000}
                    required
                    className="mt-1 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
                  />
                </label>
                {contactError && (
                  <p role="alert" className="text-sm text-[#a24a43]">
                    {contactError}
                  </p>
                )}
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={isSending}
                    className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSending ? "Sending..." : "Send message"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
      {isTermsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsTermsOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="terms-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                  Elsewhere
                </p>
                <h2 id="terms-title" className="mt-2 font-serif text-3xl">
                  Terms of use
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close terms"
                onClick={() => setIsTermsOpen(false)}
                className="text-2xl leading-none text-[#686b64]"
              >
                ×
              </button>
            </div>
            <div className="mt-6 space-y-5 text-sm leading-6 text-[#59635b]">
              <section>
                <h3 className="font-semibold text-[#303630]">Using Elsewhere</h3>
                <p className="mt-1">
                  Use this site to explore trips, manage your account, and send
                  booking or contact requests. Please provide accurate
                  information and use the service responsibly.
                </p>
              </section>
              <section>
                <h3 className="font-semibold text-[#303630]">Booking requests</h3>
                <p className="mt-1">
                  Prices are shown per person. A submitted booking is a request,
                  not a confirmed reservation; it remains pending until Elsewhere
                  confirms it. Tour-specific details and conditions apply.
                </p>
              </section>
              <section>
                <h3 className="font-semibold text-[#303630]">Your account</h3>
                <p className="mt-1">
                  Keep your account details current and protect your sign-in
                  credentials. Contact us through the footer if you have a
                  question about a booking or your account.
                </p>
              </section>
            </div>
          </section>
        </div>
      )}
    </footer>
  );
}

export default Footer;
