import { Link, useLocation } from "react-router-dom";
import Footer from "../components/customer/Footer.jsx";
import Navbar from "../components/customer/Navbar.jsx";

const pages = {
  "/about": {
    eyebrow: "About Elsewhere",
    title: "Tour planning, with the important details in reach.",
    intro:
      "Elsewhere brings tour listings, departure schedules, booking requests, and customer updates into one place.",
    sections: [
      {
        title: "For travelers",
        body:
          "Browse available packages, compare dates and prices, review capacity limits, and submit a booking request. You can follow confirmed, pending, and completed trips from My Bookings.",
      },
      {
        title: "For tour operators",
        body:
          "Operators manage packages, departures, customer lists, and booking or modification requests in the staff workspace.",
      },
      {
        title: "For administrators",
        body:
          "Administrators oversee users, operator applications, tours, bookings, refunds, reports, and platform activity.",
      },
    ],
  },
  "/booking-guide": {
    eyebrow: "Booking guide",
    title: "What to check before requesting a tour.",
    intro:
      "A booking is confirmed only after the operator reviews the request and the applicable payment state is completed.",
    sections: [
      {
        title: "1. Compare the departure",
        body:
          "Check the destination, travel date, duration, itinerary, capacity, start time, meeting point, and price shown on the package.",
      },
      {
        title: "2. Review the terms",
        body:
          "Read the inclusions, exclusions, rules, and cancellation policy before continuing to checkout.",
      },
      {
        title: "3. Complete the request",
        body:
          "Sign in, choose the guest details and departure, then submit the booking and complete payment when required.",
      },
      {
        title: "4. Track the status",
        body:
          "Open My Bookings or Notifications to check pending, confirmed, cancelled, completed, refunded, or modification states.",
      },
    ],
  },
  "/cancellation-policy": {
    eyebrow: "Cancellation policy",
    title: "Cancellation and refund information.",
    intro:
      "Refund eligibility depends on the package policy and the cancellation stage. Review the published terms before booking.",
    sections: [
      {
        title: "Before cancellation",
        body:
          "Open My Bookings and review the booking status and any displayed cancellation terms. The tour package may define a deadline or percentage.",
      },
      {
        title: "When a request is submitted",
        body:
          "A cancellation or refund request is sent for review. The operator or administrator may need to approve it before it is processed.",
      },
      {
        title: "Refund status",
        body:
          "Refund updates are shown in booking notifications and My Bookings. Processing status can remain pending until the payment provider completes the refund.",
      },
    ],
  },
};

function InfoPage() {
  const { pathname } = useLocation();
  const page = pages[pathname];

  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      <Navbar />
      <main>
        <section className="border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-360 px-5 py-16 sm:px-8 sm:py-20 lg:px-14 lg:py-24">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-warm)]">
              {page.eyebrow}
            </p>
            <h1 className="mt-5 max-w-4xl font-serif text-4xl leading-[1.12] sm:text-[56px]">
              {page.title}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-[var(--text-muted)]">
              {page.intro}
            </p>
            <Link
              to="/trips"
              className="mt-8 inline-flex h-12 items-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white"
            >
              Browse departures
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-360 px-5 py-12 sm:px-8 sm:py-16 lg:px-14">
          <div className="border-t border-[var(--border-subtle)]">
            {page.sections.map((section) => (
              <article
                key={section.title}
                className="grid gap-3 border-b border-[var(--border-subtle)] py-8 sm:grid-cols-[240px_1fr] sm:gap-10"
              >
                <h2 className="font-serif text-2xl leading-tight">{section.title}</h2>
                <p className="max-w-3xl text-sm leading-7 text-[var(--text-muted)]">
                  {section.body}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

export default InfoPage;
