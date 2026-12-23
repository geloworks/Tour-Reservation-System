import Icon from "../common/Icon.jsx";
import { Link } from "react-router-dom";

function StorySection() {
  return (
    <section
      id="our-story"
      className="mx-auto grid max-w-360 items-center gap-8 bg-[var(--bg-base)] px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-14 lg:px-14"
    >
      <div className="mx-auto max-w-180 lg:mx-0">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          Booking record
        </div>
        <h2 className="mt-4 font-serif text-4xl leading-[1.15] tracking-[var(--tracking-display)] sm:text-[48px]">
          Keep each trip
          <span className="block italic text-[var(--accent-primary)]">
            in one clear place.
          </span>
        </h2>
        <p className="mt-4 max-w-120 text-[14px] leading-7 text-[var(--text-muted)]">
          My Bookings keeps payment, departure, cancellation, and notification
          status together after a request is submitted.
        </p>
        <Link
          to="/bookings"
          className="mt-7 inline-flex items-center gap-2 rounded-[8px] border border-[var(--accent-primary)] px-5 py-3 text-[13px] font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--bg-subtle)]"
        >
          Open My Bookings <Icon name="arrowRight" size={17} />
        </Link>
      </div>
      <div className="border-y border-[var(--border-subtle)] bg-[var(--bg-base)]">
        {[
          ["Departure", "Date and meeting point"],
          ["Payment", "Payment status"],
          ["Booking", "Pending or confirmed"],
        ].map(([label, detail], index) => (
          <div
            key={label}
            className="grid grid-cols-[110px_1fr] items-center border-b border-[var(--border-subtle)] px-5 py-5 last:border-b-0"
          >
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default StorySection;
