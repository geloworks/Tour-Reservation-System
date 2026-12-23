import Icon from "../common/Icon.jsx";
import { Link } from "react-router-dom";
import TourCard from "./TourCard.jsx";

function TourList({
  tours,
  isLoading,
  isOwnedByCurrentUser,
  onBook,
  onViewDetails,
  getBookingStatus,
  isCheckingBookings,
  bookingRestriction,
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const featuredTours = [...tours]
    .sort((first, second) => {
      const firstDate = first.date ? new Date(`${first.date}T00:00:00`) : null;
      const secondDate = second.date ? new Date(`${second.date}T00:00:00`) : null;
      const firstUpcoming = firstDate && !Number.isNaN(firstDate) && firstDate >= today;
      const secondUpcoming = secondDate && !Number.isNaN(secondDate) && secondDate >= today;

      if (firstUpcoming && secondUpcoming) return firstDate - secondDate;
      if (firstUpcoming) return -1;
      if (secondUpcoming) return 1;

      const firstAdded = first.createdAt?.toMillis?.() || 0;
      const secondAdded = second.createdAt?.toMillis?.() || 0;
      return secondAdded - firstAdded;
    })
    .slice(0, 3);

  return (
    <section
      id="experiences"
      className="mx-auto max-w-360 scroll-mt-8 px-5 pb-20 pt-16 sm:px-8 sm:pb-24 sm:pt-20 lg:px-14"
    >
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 text-[10px] font-semibold uppercase tracking-[2px] text-[var(--text-muted)]">
            Upcoming departures
          </div>
          <h2 className="font-serif text-4xl leading-[1.15] tracking-[var(--tracking-display)] sm:text-[46px]">
            Available tours
            <span className="italic text-[var(--accent-primary)]"> and schedules</span>
          </h2>
          <p className="mt-3 max-w-120 text-[14px] leading-6 text-[var(--text-muted)]">
            Compare duration, group size, itinerary, and starting price.
          </p>
        </div>
        <Link
          to="/trips"
          className="hidden items-center gap-2 border-b border-[var(--accent-primary)] pb-1 text-[13px] font-semibold text-[var(--accent-primary)] transition hover:gap-3 sm:flex"
        >
          See all trips <Icon name="arrowRight" size={17} />
        </Link>
      </div>

      {isLoading ? (
        <p className="mt-8 text-sm text-[var(--text-muted)]" role="status">
          Loading available departures...
        </p>
      ) : featuredTours.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {featuredTours.map((tour) => (
            <TourCard
              key={tour.id}
              tour={tour}
              isOwnedByCurrentUser={isOwnedByCurrentUser(tour)}
              onBook={onBook}
              onViewDetails={onViewDetails}
              bookingStatus={getBookingStatus?.(tour) || ""}
              isCheckingBookings={isCheckingBookings}
              bookingRestriction={bookingRestriction}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-[10px] border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[var(--text-muted)]" />
          <h3 className="mt-3 font-serif text-2xl">New trips are on their way</h3>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            New tour packages will appear here when operators publish a departure.
          </p>
        </div>
      )}
      <Link
        to="/trips"
        className="mt-7 flex items-center justify-center gap-2 border-b border-[var(--accent-primary)] text-[13px] font-semibold text-[var(--accent-primary)] sm:hidden"
      >
        See all trips <Icon name="arrowRight" size={17} />
      </Link>
    </section>
  );
}

export default TourList;
