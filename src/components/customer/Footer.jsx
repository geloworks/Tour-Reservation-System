import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore";
import BrandMark from "../common/BrandMark.jsx";
import { Link } from "react-router-dom";
import { auth, db } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";

function splitFullName(name = "") {
  const [firstName = "", ...lastNameParts] = name.trim().split(/\s+/);
  return { firstName, lastName: lastNameParts.join(" ") };
}

function Footer() {
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [contactError, setContactError] = useState("");
  const [contactSent, setContactSent] = useState(false);
  const [contactIdentity, setContactIdentity] = useState({
    firstName: "",
    lastName: "",
    email: "",
  });

  useEffect(() => {
    let isActive = true;

    async function loadContactIdentity(user) {
      if (!user) {
        setContactIdentity({ firstName: "", lastName: "", email: "" });
        return;
      }

      const authName = splitFullName(user.displayName || "");
      setContactIdentity({
        ...authName,
        email: user.email || "",
      });

      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        if (!isActive || auth.currentUser?.uid !== user.uid) return;

        const profileData = profile.data();
        const fallbackName = splitFullName(profileData?.name || user.displayName || "");
        setContactIdentity({
          firstName: profileData?.firstName || fallbackName.firstName,
          lastName: profileData?.lastName || fallbackName.lastName,
          email: user.email || profileData?.email || "",
        });
      } catch (error) {
        console.error("Unable to load contact form profile details:", error);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      void loadContactIdentity(user);
    });
    function handleProfileUpdate() {
      void loadContactIdentity(auth.currentUser);
    }
    window.addEventListener("auth-profile-updated", handleProfileUpdate);

    return () => {
      isActive = false;
      unsubscribe();
      window.removeEventListener("auth-profile-updated", handleProfileUpdate);
    };
  }, []);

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
    const firstName = String(form.get("firstName") || "").trim();
    const lastName = String(form.get("lastName") || "").trim();

    try {
      await addDoc(collection(db, "contactMessages"), {
        name: [firstName, lastName].filter(Boolean).join(" "),
        firstName,
        lastName,
        email: String(form.get("email") || "").trim(),
        message: String(form.get("message") || "").trim(),
        createdAt: serverTimestamp(),
      });
      if (auth.currentUser) {
        void recordActivity(
          auth.currentUser,
          "contact_message_sent",
          "Sent a contact message",
        ).catch((activityError) =>
          console.error("Unable to record contact activity:", activityError),
        );
      }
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
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
      <div className="mx-auto grid max-w-360 gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[1.5fr_1fr_1fr] lg:px-14 lg:py-12">
        <div>
          <Link
            to="/"
            title="Go to Elsewhere homepage"
            className="flex items-center gap-2.5 font-serif text-xl font-semibold text-[var(--text-primary)]"
          >
            <BrandMark className="h-8 w-8 shrink-0" />
            elsewhere
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-[var(--text-muted)]">
            Tour departures, booking requests, and customer trip status in one place.
          </p>
          <div className="mt-5 space-y-2 text-sm">
            <a
              href="mailto:support@elsewhere.com"
              title="Email Elsewhere support"
              className="block font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
            >
              support@elsewhere.com
            </a>
            <p className="text-[var(--text-muted)]">Philippines</p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="Visit Instagram"
                title="Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
                </svg>
              </a>
              <a
                href="https://www.facebook.com/"
                target="_blank"
                rel="noreferrer"
                aria-label="Visit Facebook"
                title="Facebook page"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor">
                  <path d="M13.7 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.6v3h2.7v8h3.4Z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        <nav aria-label="Footer navigation">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Explore
          </p>
          <div className="mt-4 flex flex-col items-start gap-3 text-sm font-medium">
            <Link to="/trips" className="hover:text-[var(--accent-primary)]">Tour departures</Link>
            <Link to="/bookings" className="hover:text-[var(--accent-primary)]">My bookings</Link>
            <Link to="/about" className="hover:text-[var(--accent-primary)]">About and booking guide</Link>
          </div>
        </nav>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Support
          </p>
          <div className="mt-4 flex flex-col items-start gap-3 text-sm font-medium">
            <Link to="/cancellation-policy" className="hover:text-[var(--accent-primary)]">Cancellations and refunds</Link>
            <button
              type="button"
              title="Open contact form"
              onClick={() => {
                setContactError("");
                setContactSent(false);
                setIsContactOpen(true);
              }}
              className="cursor-pointer transition-colors hover:text-[var(--accent-primary)]"
            >
              Contact support
            </button>
            <button
              type="button"
              title="Read terms of use"
              onClick={() => setIsTermsOpen(true)}
              className="cursor-pointer transition-colors hover:text-[var(--accent-primary)]"
            >
              Terms of use
            </button>
          </div>
        </div>
      </div>
      <div className="border-t border-[var(--border-subtle)]">
        <div className="mx-auto flex max-w-360 flex-col gap-2 px-5 py-4 text-[11px] text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-14">
          <span>© 2026 Elsewhere</span>
          <span>Tour and Travel Reservation System</span>
        </div>
      </div>
      {isContactOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#182226]/55 p-4"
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
            className="w-full max-w-lg rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sticky)] sm:p-8"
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
                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsContactOpen(false)}
                    className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-[#394d3d]">
                    First name
                    <input
                      name="firstName"
                      autoComplete="given-name"
                      value={contactIdentity.firstName}
                      onChange={(event) =>
                        setContactIdentity((current) => ({
                          ...current,
                          firstName: event.target.value,
                        }))
                      }
                      placeholder="First name"
                      maxLength={50}
                      required
                      className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#394d3d]">
                    Last name
                    <input
                      name="lastName"
                      autoComplete="family-name"
                      value={contactIdentity.lastName}
                      onChange={(event) =>
                        setContactIdentity((current) => ({
                          ...current,
                          lastName: event.target.value,
                        }))
                      }
                      placeholder="Last name"
                      maxLength={50}
                      required
                      className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
                    />
                  </label>
                </div>
                <label className="block text-sm font-semibold text-[#394d3d]">
                  Email
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={contactIdentity.email}
                    onChange={(event) =>
                      setContactIdentity((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#182226]/55 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsTermsOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="terms-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sticky)] sm:p-8"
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
