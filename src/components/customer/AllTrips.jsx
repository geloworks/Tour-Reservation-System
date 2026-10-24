import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Icon from "../common/Icon.jsx";
import TourCard from "./TourCard.jsx";
import { getPackageStartingPrice } from "../../utils/packagePricing.js";

function AllTrips({
  tours,
  isLoading,
  savedTours,
  isOwnedByCurrentUser,
  onToggleSaved,
  onBook,
  onViewDetails,
  getBookingStatus,
  isCheckingBookings,
  bookingRestriction,
}) {
  const { search } = useLocation();
  const [activeCategory, setActiveCategory] = useState("All trips");
  const [searchTerm, setSearchTerm] = useState(() =>
    new URLSearchParams(search).get("search") || "",
  );
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const destinations = [...new Set(tours.map((tour) => tour.place).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second));
  const categories = [
    "All trips",
    ...new Set(tours.map((tour) => tour.category).filter(Boolean)),
  ];
  const searchQuery = searchTerm.trim().toLowerCase();
  const minPriceValue = minPrice === "" ? null : Number(minPrice);
  const maxPriceValue = maxPrice === "" ? null : Number(maxPrice);
  const invalidPriceRange =
    minPriceValue !== null &&
    maxPriceValue !== null &&
    minPriceValue > maxPriceValue;
  const filteredTours = tours.filter((tour) => {
    const matchesCategory =
      activeCategory === "All trips" || tour.category === activeCategory;
    const matchesDestination =
      !destination || tour.place === destination;
    const matchesSearch =
      !searchQuery ||
      `${tour.name} ${tour.place} ${tour.category}`
        .toLowerCase()
        .includes(searchQuery);
    const tourDate = String(tour.date || "").slice(0, 10);
    const matchesDate =
      (!startDate || (tourDate && tourDate >= startDate)) &&
      (!endDate || (tourDate && tourDate <= endDate));
    const price = getPackageStartingPrice(tour);
    const matchesPrice =
      (minPriceValue === null && maxPriceValue === null) ||
      (Number.isFinite(price) &&
        (minPriceValue === null || price >= minPriceValue) &&
        (maxPriceValue === null || price <= maxPriceValue));
    return (
      !invalidPriceRange &&
      matchesCategory &&
      matchesDestination &&
      matchesSearch &&
      matchesDate &&
      matchesPrice
    );
  });
  const hasFilters =
    searchTerm ||
    destination ||
    startDate ||
    endDate ||
    minPrice ||
    maxPrice ||
    activeCategory !== "All trips";

  function clearFilters() {
    setSearchTerm("");
    setDestination("");
    setStartDate("");
    setEndDate("");
    setMinPrice("");
    setMaxPrice("");
    setActiveCategory("All trips");
  }

  return (
    <section
      id="experiences"
      className="mx-auto min-h-[65vh] max-w-360 scroll-mt-8 px-5 pb-20 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:px-14"
    >
      <div>
        <div>
          <Link
            to="/"
            className="mb-5 inline-flex items-center gap-2 text-[12px] font-semibold text-[#596b58] transition hover:text-[#315b47]"
          >
            <Icon name="arrowRight" size={15} className="rotate-180" />
            Back home
          </Link>
          <div className="mb-3 text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
            Find your elsewhere
          </div>
          <h1 className="font-serif text-4xl sm:text-[46px]">
            Every trip, <span className="italic text-[#71866f]">one place.</span>
          </h1>
          <p className="mt-3 max-w-120 text-[14px] leading-6 text-[#7a7b75]">
            Browse the full collection and find the one that feels like you.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-[#e4e2db] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <label className="flex h-11 w-full items-center gap-2 rounded-xl border border-[#e4e2db] bg-[#fcfaf6] px-4">
            <Icon name="search" size={17} className="shrink-0 text-[#71866f]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search trips or places"
              aria-label="Search trips or places"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#989990]"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-semibold text-[#596b58]">
              Destination
              <select
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e4e2db] bg-[#fcfaf6] px-3 text-sm font-normal text-[#20231f] outline-none focus:border-[#66816c]"
              >
                <option value="">All destinations</option>
                {destinations.map((place) => (
                  <option key={place} value={place}>{place}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#596b58]">
              Travel date from
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e4e2db] bg-[#fcfaf6] px-3 text-sm font-normal text-[#20231f] outline-none focus:border-[#66816c]"
              />
            </label>
            <label className="text-xs font-semibold text-[#596b58]">
              Travel date to
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#e4e2db] bg-[#fcfaf6] px-3 text-sm font-normal text-[#20231f] outline-none focus:border-[#66816c]"
              />
            </label>
            <div className="text-xs font-semibold text-[#596b58]">
              Price per person
              <div className="mt-1.5 flex gap-2">
                <label className="sr-only" htmlFor="trip-min-price">Minimum price</label>
                <input
                  id="trip-min-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={minPrice}
                  onChange={(event) => setMinPrice(event.target.value)}
                  placeholder="Min"
                  className="h-11 min-w-0 w-1/2 rounded-xl border border-[#e4e2db] bg-[#fcfaf6] px-3 text-sm font-normal text-[#20231f] outline-none focus:border-[#66816c]"
                />
                <label className="sr-only" htmlFor="trip-max-price">Maximum price</label>
                <input
                  id="trip-max-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                  placeholder="Max"
                  className="h-11 min-w-0 w-1/2 rounded-xl border border-[#e4e2db] bg-[#fcfaf6] px-3 text-sm font-normal text-[#20231f] outline-none focus:border-[#66816c]"
                />
              </div>
            </div>
          </div>
          {invalidPriceRange && (
            <p className="text-xs text-[#a13e2b]" role="alert">
              Minimum price must not be greater than maximum price.
            </p>
          )}
        </div>
        <div className="mt-4 flex min-w-0 flex-col gap-2 border-t border-[#edf0eb] pt-4 sm:flex-row sm:items-center">
          <span className="shrink-0 text-xs font-semibold text-[#596b58]">Tour type</span>
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1" aria-label="Filter by tour type">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              aria-pressed={activeCategory === category}
              className={`shrink-0 rounded-full border px-4 py-2.5 text-[12px] font-medium transition ${activeCategory === category
                ? "border-[#315b47] bg-[#315b47] text-white"
                : "border-[#e4e2db] bg-transparent text-[#686b64] hover:border-[#9bac98] hover:text-[#315b47]"
                }`}
            >
              {category}
            </button>
          ))}
          </div>
          {hasFilters && (
            <button
                type="button"
                onClick={clearFilters}
                className="shrink-0 text-left text-xs font-semibold text-[#315b47] underline underline-offset-4 sm:ml-auto"
            >
                Clear filters
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <p className="mt-5 text-sm text-[#7a7b75]" role="status">
          Finding your next adventure...
        </p>
      ) : tours.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[#71866f]" />
          <h2 className="mt-3 font-serif text-2xl">New adventures are on their way</h2>
          <p className="mt-2 text-sm text-[#7a7b75]">
            No trips are listed just yet. Stay tuned while we plan something exciting.
          </p>
        </div>
      ) : filteredTours.length > 0 ? (
        <>
          <p className="mt-4 text-[12px] text-[#81827b]" aria-live="polite">
            {filteredTours.length} {filteredTours.length === 1 ? "trip" : "trips"}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTours.map((tour) => (
              <TourCard
                key={tour.id}
                tour={tour}
                isSaved={savedTours.includes(tour.id)}
                isOwnedByCurrentUser={isOwnedByCurrentUser(tour)}
                onToggleSaved={onToggleSaved}
                onBook={onBook}
                onViewDetails={onViewDetails}
                bookingStatus={getBookingStatus?.(tour) || ""}
                isCheckingBookings={isCheckingBookings}
                bookingRestriction={bookingRestriction}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[#71866f]" />
          <h2 className="mt-3 font-serif text-2xl">No matching trips</h2>
          <p className="mt-2 text-sm text-[#7a7b75]">
            Try changing your search or filters to find available trips.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 text-sm font-semibold text-[#315b47] underline underline-offset-4"
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}

export default AllTrips;