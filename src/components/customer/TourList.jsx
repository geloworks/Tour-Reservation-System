import Icon from "../Icon.jsx";
import TourCard from "./TourCard.jsx";

function TourList({
  tours,
  categories,
  activeCategory,
  onCategoryChange,
  savedTours,
  onToggleSaved,
  onBook,
  onResetFilters,
}) {
  return (
    <section
      id="experiences"
      className="mx-auto max-w-360 scroll-mt-8 px-5 pb-20 pt-16 sm:px-8 sm:pb-24 sm:pt-20 lg:px-14"
    >
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
            The good stuff
          </div>
          <h2 className="font-serif text-4xl tracking-[-1.3px] sm:text-[46px]">
            Trips with a little more{" "}
            <span className="italic text-[#71866f]">feeling.</span>
          </h2>
          <p className="mt-3 max-w-120 text-[14px] leading-6 text-[#7a7b75]">
            Not just somewhere to go. A reason to remember it.
          </p>
        </div>
        <a
          href="#experiences"
          className="hidden items-center gap-2 pb-1 text-[13px] font-semibold text-[#315b47] transition hover:gap-3 sm:flex"
        >
          See all trips <Icon name="arrowRight" size={17} />
        </a>
      </div>

      <div className="mt-8 flex gap-2 overflow-x-auto pb-2">
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => onCategoryChange(category)}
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

      {tours.length > 0 ? (
        <div className="mt-5 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {tours.map((tour) => (
            <TourCard
              key={tour.id}
              tour={tour}
              isSaved={savedTours.includes(tour.id)}
              onToggleSaved={onToggleSaved}
              onBook={onBook}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-dashed border-[#d8d9cf] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[#71866f]" />
          <h3 className="mt-3 font-serif text-2xl">No trips found just yet</h3>
          <p className="mt-2 text-sm text-[#7a7b75]">
            Try a different destination or explore all our trips.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 text-sm font-semibold text-[#315b47] underline underline-offset-4"
          >
            Show all trips
          </button>
        </div>
      )}
      <a
        href="#experiences"
        className="mt-7 flex items-center justify-center gap-2 text-[13px] font-semibold text-[#315b47] sm:hidden"
      >
        See all trips <Icon name="arrowRight" size={17} />
      </a>
    </section>
  );
}

export default TourList;
