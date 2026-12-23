import Icon from "../common/Icon.jsx";
import { peso } from "../../utils/formatters.js";
import {
  getPackageStartingPrice,
  getPackageStartingPriceBeforeDiscount,
} from "../../utils/packagePricing.js";

function TourCard({
  tour,
  isOwnedByCurrentUser,
  onBook,
  onViewDetails,
  bookingStatus = "",
  isCheckingBookings = false,
  bookingRestriction = "",
}) {
  const discountValue = Number(tour.discount?.value);
  const startingPrice = getPackageStartingPrice(tour);
  const originalStartingPrice = getPackageStartingPriceBeforeDiscount(tour);
  const hasDiscount = Number.isFinite(discountValue)
    && discountValue > 0
    && startingPrice < originalStartingPrice;
  const bookingLabel = bookingRestriction
    ? bookingRestriction === "Admin accounts cannot book trips."
      ? "Admin booking unavailable"
      : "Checking account..."
    : bookingStatus === "confirmed"
    ? "Already Booked"
    : bookingStatus === "pending"
      ? "Pending Booking"
      : isCheckingBookings
        ? "Checking booking..."
        : tour.date
          ? "Book this trip"
          : "Departure date to be announced";
  const bookingDisabled = !tour.date
    || isOwnedByCurrentUser
    || Boolean(bookingStatus)
    || isCheckingBookings
    || Boolean(bookingRestriction);

  return (
    <article className="group flex min-w-0 flex-col border-b border-[var(--border-subtle)] pb-5">
      <div className="relative overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
        {tour.image ? (
          <img
            src={tour.image}
            alt={tour.imageAlt || tour.name}
            loading="lazy"
            className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            aria-label={`${tour.name} destination placeholder`}
            className="flex aspect-[16/10] items-center justify-center bg-[var(--accent-primary)] px-6 text-center text-white"
            role="img"
          >
            <span className="font-serif text-2xl italic">
              {tour.place || "Destination to be announced"}
            </span>
          </div>
        )}
        {tour.imageSource && (
          <a
            href={tour.imageSource}
            target="_blank"
            rel="noreferrer"
            className="absolute bottom-2 left-2 rounded-[6px] border border-white/60 bg-[rgba(250,248,245,0.94)] px-2 py-1 text-[9px] text-[var(--text-muted)] underline underline-offset-2 hover:text-[var(--accent-primary)]"
          >
            Image source
          </a>
        )}
      </div>
      <div className="flex min-h-[132px] items-start justify-between gap-3 pt-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Icon name="pin" size={13} className="text-[var(--accent-primary)]" />{" "}
            {tour.place}
          </div>
          <h3 className="mt-1.5 font-serif text-[22px] leading-tight tracking-[-0.02em]">
            {tour.name}
          </h3>
          {tour.operatorDisplayName && (
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Operated by <span className="font-semibold">{tour.operatorDisplayName}</span>
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
            {tour.category && (
              <>
                <span>{tour.category}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {tour.days} {Number(tour.days) === 1 ? "day" : "days"}
            <span className="px-1">·</span>
            {tour.date || "Departure date to be announced"}
          </div>
        </div>
        <div className="shrink-0 text-right">
          {tour.rating != null && (
            <div className="flex items-center justify-end gap-1 text-[11px] font-semibold">
              <Icon
                name="star"
                size={13}
                className="fill-[#c49555] text-[#c49555]"
              />{" "}
              {tour.rating}
            </div>
          )}
          <div className="mt-2 font-mono text-[13px] font-medium tabular-nums">
            {hasDiscount && (
              <span className="mr-1.5 text-[11px] font-normal text-[var(--text-muted)] line-through">
                {peso.format(originalStartingPrice)}
              </span>
            )}
            <span className={hasDiscount ? "text-[var(--accent-warm)]" : ""}>
              {peso.format(startingPrice)}
              <span className="font-normal text-[var(--text-muted)]"> / adult</span>
            </span>
          </div>
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
        <button
          type="button"
          onClick={() => onViewDetails(tour)}
          className="h-11 rounded-[8px] border border-[var(--border-subtle)] px-4 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
        >
          Details
        </button>
        <button
          type="button"
          onClick={() => onBook(tour)}
          disabled={bookingDisabled}
          title={
          bookingRestriction
            ? bookingRestriction
            : isOwnedByCurrentUser
            ? "You cannot book a package you manage."
            : bookingStatus === "confirmed"
              ? "Your booking for this departure is confirmed."
              : bookingStatus === "pending"
                ? "Your booking request for this departure is pending."
                : isCheckingBookings
                  ? "Checking whether you already have a booking."
            : !tour.date
              ? "The operator has not scheduled a departure yet."
              : undefined
          }
          className="h-11 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition hover:bg-[#0C4A4A] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {bookingRestriction
            ? bookingLabel
            : isOwnedByCurrentUser
              ? "Managed tour"
              : bookingLabel === "Book this trip"
                ? "Request booking"
                : bookingLabel}
        </button>
      </div>
    </article>
  );
}

export default TourCard;
