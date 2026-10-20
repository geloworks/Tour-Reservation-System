import { useState } from "react";
import Icon from "../common/Icon.jsx";
import TourCard from "./TourCard.jsx";

function AllTrips({
  tours,
  isLoading,
  savedTours,
  onToggleSaved,
  onBook,
  onViewDetails,
}) {
  const [activeCategory, setActiveCategory] = useState("All trips");
  const [searchTerm, setSearchTerm] = useState(() =>
    new URLSearchParams(window.location.search).get("search") || "",
  );
  const categories = [
    "All trips",
    ...new Set(tours.map((tour) => tour.category).filter(Boolean)),
  ];
  const query = searchTerm.trim().toLowerCase();
  const filteredTours = tours.filter((tour) => {
    const matchesCategory =
      activeCategory === "All trips" || tour.category === activeCategory;
    const matchesSearch =
      !query ||
      `${tour.name} ${tour.place} ${tour.category}`
        .toLowerCase()
        .includes(query);
    return matchesCategory && matchesSearch;
  });

  return (
    <section
      id="experiences"
      className="mx-auto min-h-[65vh] max-w-360 scroll-mt-8 px-5 pb-20 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:px-14"
    >
      <div>
        <div>
          <a
            href="/"
            className="mb-5 inline-flex items-center gap-2 text-[12px] font-semibold text-[#596b58] transition hover:text-[#315b47]"
          >
            <Icon name="arrowRight" size={15} className="rotate-180" />
            Back home
          </a>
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

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="flex h-11 w-full items-center gap-2 rounded-full border border-[#e4e2db] bg-white px-4 sm:w-64 sm:shrink-0">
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
        <div className="flex min-w-0 gap-2 overflow-x-auto pb-1" aria-label="Filter by category">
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
                onToggleSaved={onToggleSaved}
                onBook={onBook}
                onViewDetails={onViewDetails}
              />
            ))}
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[#71866f]" />
          <h2 className="mt-3 font-serif text-2xl">No matching trips</h2>
          <p className="mt-2 text-sm text-[#7a7b75]">
            Try another search or choose a different category.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setActiveCategory("All trips");
            }}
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