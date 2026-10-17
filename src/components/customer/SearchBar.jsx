import Icon from "../Icon.jsx";

const suggestedDestinations = ["Tuscany", "Dolomites", "Lake Como", "Amalfi Coast"];

function SearchBar({
  destination,
  onDestinationChange,
  onSearch,
  onDestinationSelect,
}) {
  return (
    <section
      aria-label="Search for a trip"
      className="mx-auto max-w-360 px-5 sm:px-8 lg:px-14"
    >
      <form
        onSubmit={onSearch}
        className="relative z-10 -mt-8 grid grid-cols-1 gap-2 rounded-xl border border-[#eae7e0] bg-white p-3 shadow-[0_14px_44px_rgba(50,48,38,0.08)] sm:-mt-11 sm:grid-cols-[1.25fr_1fr_0.9fr_auto] sm:items-center sm:gap-0 sm:rounded-full sm:p-2"
      >
        <label className="flex min-h-13.5 items-center gap-3 px-4 sm:border-r sm:border-[#eceae5]">
          <Icon name="pin" className="shrink-0 text-[#64836b]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[1.1px] text-[#82837c]">
              Where to?
            </span>
            <input
              value={destination}
              onChange={(event) => onDestinationChange(event.target.value)}
              placeholder="Anywhere in Italy"
              aria-label="Destination"
              className="mt-0.5 w-full bg-transparent text-[13px] font-medium text-[#2f332e] outline-none placeholder:text-[#a0a19a]"
            />
          </span>
        </label>
        <label className="flex min-h-13.5 items-center gap-3 px-4 sm:border-r sm:border-[#eceae5]">
          <Icon name="calendar" className="shrink-0 text-[#64836b]" />
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[1.1px] text-[#82837c]">
              When
            </span>
            <input
              aria-label="Travel dates"
              type="text"
              placeholder="Pick your dates"
              onFocus={(event) => {
                event.target.type = "date";
              }}
              onBlur={(event) => {
                if (!event.target.value) event.target.type = "text";
              }}
              className="mt-0.5 w-full bg-transparent text-[13px] font-medium text-[#2f332e] outline-none placeholder:text-[#a0a19a]"
            />
          </span>
        </label>
        <label className="flex min-h-13.5 items-center gap-3 px-4">
          <Icon name="people" className="shrink-0 text-[#64836b]" />
          <span>
            <span className="block text-[10px] font-semibold uppercase tracking-[1.1px] text-[#82837c]">
              Who&apos;s coming?
            </span>
            <select
              aria-label="Number of travelers"
              defaultValue="2 travelers"
              className="mt-0.5 w-full appearance-none bg-transparent text-[13px] font-medium text-[#2f332e] outline-none"
            >
              <option>1 traveler</option>
              <option>2 travelers</option>
              <option>3 travelers</option>
              <option>4+ travelers</option>
            </select>
          </span>
        </label>
        <button
          type="submit"
          className="flex h-12.5 items-center justify-center gap-2 rounded-full bg-[#315b47] px-6 text-[13px] font-semibold text-white transition hover:bg-[#244936]"
        >
          <Icon name="search" size={17} />
          <span>Find a trip</span>
        </button>
      </form>
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pb-2 pt-5 text-[11px] text-[#85867f]">
        <span className="font-medium">A few places to start:</span>
        {suggestedDestinations.map((place, index) => (
          <span key={place}>
            <button
              type="button"
              onClick={() => onDestinationSelect(place)}
              className="text-[#596b58] underline decoration-[#aab9a5] underline-offset-2 transition hover:text-[#315b47]"
            >
              {place}
            </button>
            {index < suggestedDestinations.length - 1 && (
              <span className="ml-2">·</span>
            )}
          </span>
        ))}
      </div>
    </section>
  );
}

export default SearchBar;
