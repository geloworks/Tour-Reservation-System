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
  const discountLabel = tour.discount?.type === "percent"
    ? `${Math.min(discountValue, 100)}% OFF`
    : "PROMO";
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
    <article className="group min-w-0">
      <div className="relative overflow-hidden rounded-[5px] bg-[#eeece5]">
        {tour.image ? (
          <img
            src={tour.image}
            alt={tour.imageAlt || tour.name}
            loading="lazy"
            className="aspect-[1.29/1] w-full object-cover transition duration-500 group-hover:scale-[1.035]"
          />
        ) : (
          <div
            aria-label={`${tour.name} destination placeholder`}
            className="flex aspect-[1.29/1] items-center justify-center bg-[radial-gradient(circle_at_top_left,#b8cbb8,#315b47)] px-6 text-center text-white"
            role="img"
          >
            <span className="font-serif text-2xl italic">
              {tour.place || "Explore somewhere new"}
            </span>
          </div>
        )}
        <span className="absolute left-3.5 top-3.5 rounded-full bg-[#fcfaf6]/95 px-3 py-1.5 text-[10px] font-semibold text-[#435442]">
          {tour.category}
        </span>
        {hasDiscount && (
          <span className="absolute right-3.5 top-3.5 rounded-full bg-[#a24a43] px-3 py-1.5 text-[10px] font-bold tracking-wide text-white shadow-sm">
            {discountLabel}
          </span>
        )}
      </div>
      {tour.imageSource && (
        <a
          href={tour.imageSource}
          target="_blank"
          rel="noreferrer"
          className="mt-1 block text-[10px] text-[#81827b] underline underline-offset-2 hover:text-[#315b47]"
        >
          Image source
        </a>
      )}
      <div className="flex items-start justify-between gap-3 pt-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[#81827b]">
            <Icon name="pin" size={13} className="text-[#788978]" />{" "}
            {tour.place}
          </div>
          <h3 className="mt-1.5 font-serif text-[20px] leading-tight tracking-[-0.25px]">
            {tour.name}
          </h3>
          {tour.operatorDisplayName && (
            <p className="mt-1 text-[11px] text-[#59635b]">
              Operated by <span className="font-semibold">{tour.operatorDisplayName}</span>
            </p>
          )}
          <div className="mt-2 text-[11px] text-[#81827b]">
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
          <div className="mt-2 text-[13px] font-semibold">
            {hasDiscount && (
              <span className="mr-1.5 text-[11px] font-normal text-[#81827b] line-through">
                {peso.format(originalStartingPrice)}
              </span>
            )}
            <span className={hasDiscount ? "text-[#a24a43]" : ""}>
              {peso.format(startingPrice)}
              <span className="font-normal text-[#81827b]"> / adult</span>
            </span>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onViewDetails(tour)}
        className="mt-4 w-full rounded-full border border-[#315b47] px-5 py-3 text-[13px] font-semibold text-[#315b47] transition hover:bg-[#eef2ed]"
      >
        View details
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
        className="mt-2 w-full rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#244936] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {bookingRestriction
          ? bookingLabel
          : isOwnedByCurrentUser
            ? "Your tour package"
            : bookingLabel}
      </button>
    </article>
  );
}

export default TourCard;
