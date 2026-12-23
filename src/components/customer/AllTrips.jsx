import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import Icon from "../common/Icon.jsx";
import TourCard from "./TourCard.jsx";
import { getPackageStartingPrice } from "../../utils/packagePricing.js";
import { peso } from "../../utils/formatters.js";

const tripMarkerIcon = L.divIcon({
  className: "elsewhere-map-marker",
  html: '<span aria-hidden="true"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -26],
});

function getTourCoordinates(tour) {
  const latitude = Number(tour.latitude ?? tour.lat);
  const longitude = Number(tour.longitude ?? tour.lng);
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? [latitude, longitude]
    : null;
}

function FitMapBounds({ tours }) {
  const map = useMap();

  useEffect(() => {
    map.setMaxBounds([[4.5, 116], [21.2, 127]]);
    map.setMinZoom(5);
    const coordinates = tours
      .map(getTourCoordinates)
      .filter(Boolean);
    if (!coordinates.length) {
      map.setView([12.8797, 121.774], 6);
      return;
    }
    if (coordinates.length === 1) {
      map.setView(coordinates[0], 10);
      return;
    }
    map.fitBounds(coordinates, { padding: [36, 36], maxZoom: 10 });
  }, [map, tours]);

  return null;
}

function AllTrips({
  tours,
  isLoading,
  isOwnedByCurrentUser,
  onBook,
  onViewDetails,
  getBookingStatus,
  isCheckingBookings,
  bookingRestriction,
}) {
  const { search } = useLocation();
  const [activeCategory, setActiveCategory] = useState("All trips");
  const [viewMode, setViewMode] = useState("grid");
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
      className="min-h-[65vh] scroll-mt-8 pb-20 sm:pb-24"
    >
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-base)]">
          <div className="mx-auto flex min-h-[220px] w-full max-w-360 flex-col justify-center px-5 py-10 sm:min-h-[260px] sm:px-8 lg:px-14">
            <Link
              to="/"
              className="mb-5 inline-flex items-center gap-2 text-[12px] font-semibold text-[var(--accent-primary)] transition hover:text-[#0C4A4A]"
            >
              <Icon name="arrowRight" size={15} className="rotate-180" />
              Back home
            </Link>
            <div className="mb-3 text-[10px] font-semibold uppercase tracking-[2px] text-[var(--text-muted)]">
              Tour departures
            </div>
            <h1 className="font-serif text-4xl leading-[1.12] tracking-[var(--tracking-display)] text-[var(--text-primary)] sm:text-[52px]">
              Find a departure.
            </h1>
            <p className="mt-3 max-w-120 text-[14px] leading-6 text-[var(--text-muted)]">
              Filter by destination, travel date, or price per person.
            </p>
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-360 px-5 sm:mt-10 sm:px-8 lg:mt-12 lg:px-14">
        <div className="overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="grid lg:grid-cols-[minmax(220px,1.15fr)_1fr_1fr_1fr]">
          <label className="flex h-20 items-center gap-3 border-b border-[var(--border-subtle)] px-4 lg:border-b-0 lg:border-r">
            <Icon name="search" size={17} className="shrink-0 text-[var(--text-muted)]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search trips or places"
              aria-label="Search trips or places"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--text-muted)]"
            />
          </label>
          <label className="flex h-20 flex-col justify-center border-b border-[var(--border-subtle)] px-4 lg:border-b-0 lg:border-r">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Destination</span>
            <select
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              className="mt-1 w-full bg-transparent text-sm font-semibold text-[var(--text-primary)] outline-none"
            >
              <option value="">All destinations</option>
              {destinations.map((place) => (
                <option key={place} value={place}>{place}</option>
              ))}
            </select>
          </label>
          <label className="flex h-20 flex-col justify-center border-b border-[var(--border-subtle)] px-4 lg:border-b-0 lg:border-r">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Travel dates</span>
            <span className="mt-1 grid grid-cols-2 gap-2">
              <span className="sr-only">Travel date from</span>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
                aria-label="Travel date from"
                className="min-w-0 w-full bg-transparent text-xs font-semibold text-[var(--text-primary)] outline-none"
              />
              <span className="sr-only">Travel date to</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
                aria-label="Travel date to"
                className="min-w-0 w-full bg-transparent text-xs font-semibold text-[var(--text-primary)] outline-none"
              />
            </span>
          </label>
          <div className="flex h-20 flex-col justify-center px-4">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Price per person</span>
            <div className="mt-1 flex items-center gap-2">
              <label className="sr-only" htmlFor="trip-min-price">Minimum price</label>
              <input
                id="trip-min-price"
                type="number"
                min="0"
                step="0.01"
                value={minPrice}
                onChange={(event) => setMinPrice(event.target.value)}
                placeholder="Minimum"
                className="min-w-0 w-1/2 bg-transparent text-xs font-semibold text-[var(--text-primary)] outline-none placeholder:font-normal"
              />
              <span className="text-[var(--border-subtle)]">—</span>
              <label className="sr-only" htmlFor="trip-max-price">Maximum price</label>
              <input
                id="trip-max-price"
                type="number"
                min="0"
                step="0.01"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
                placeholder="Maximum"
                className="min-w-0 w-1/2 bg-transparent text-xs font-semibold text-[var(--text-primary)] outline-none placeholder:font-normal"
              />
            </div>
          </div>
          {invalidPriceRange && (
            <p className="text-xs text-[#a13e2b]" role="alert">
              Minimum price must not be greater than maximum price.
            </p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2 border-t border-[var(--border-subtle)] px-4 py-3 sm:flex-row sm:items-center">
          <span className="shrink-0 text-[11px] font-semibold text-[var(--text-muted)]">Tour type</span>
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1" aria-label="Filter by tour type">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              aria-pressed={activeCategory === category}
              className={`shrink-0 rounded-[8px] border px-4 py-2.5 text-[12px] font-medium transition ${activeCategory === category
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white"
                : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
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
        <p className="mt-5 text-sm text-[var(--text-muted)]" role="status">
          Loading available departures...
        </p>
      ) : tours.length === 0 ? (
        <div className="mt-5 rounded-[10px] border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[var(--text-muted)]" />
          <h2 className="mt-3 font-serif text-2xl">No published departures</h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            New tour packages will appear here when operators publish them.
          </p>
        </div>
      ) : filteredTours.length > 0 ? (
        <>
          <div className="mt-5 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <p className="text-[12px] text-[var(--text-muted)]" aria-live="polite">
              {filteredTours.length} {filteredTours.length === 1 ? "trip" : "trips"}
            </p>
            <div className="flex border border-[var(--border-subtle)]" role="group" aria-label="Choose trip view">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                className={`h-9 px-3 text-xs font-semibold ${viewMode === "grid" ? "bg-[var(--accent-primary)] text-white" : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"}`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                aria-pressed={viewMode === "map"}
                className={`h-9 border-l border-[var(--border-subtle)] px-3 text-xs font-semibold ${viewMode === "map" ? "bg-[var(--accent-primary)] text-white" : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"}`}
              >
                Map
              </button>
            </div>
          </div>
          {viewMode === "grid" ? (
            <div className="mt-5 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTours.map((tour) => (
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
            <div className="mt-5 overflow-hidden rounded-[6px] border border-[var(--border-subtle)]">
              {filteredTours.some((tour) => getTourCoordinates(tour)) ? (
                <MapContainer
                  center={[12.8797, 121.774]}
                  zoom={6}
                  minZoom={5}
                  maxBounds={[[4.5, 116], [21.2, 127]]}
                  maxBoundsViscosity={1}
                  scrollWheelZoom
                  className="h-[620px] w-full"
                  aria-label="Map of available tour departures"
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <FitMapBounds tours={filteredTours} />
                  {filteredTours.map((tour) => {
                    const coordinates = getTourCoordinates(tour);
                    if (!coordinates) return null;
                    return (
                      <Marker key={tour.id} position={coordinates} icon={tripMarkerIcon}>
                        <Popup>
                          <div className="min-w-48">
                            {tour.image && (
                              <img
                                src={tour.image}
                                alt=""
                                className="mb-3 h-24 w-full object-cover"
                              />
                            )}
                            <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                              {tour.place || "Destination"}
                            </p>
                            <p className="mt-1 font-serif text-lg text-[var(--text-primary)]">
                              {tour.name}
                            </p>
                            <p className="mt-2 text-xs text-[var(--text-muted)]">
                              {tour.days ? `${tour.days} days · ` : ""}
                              {peso.format(getPackageStartingPrice(tour))}
                            </p>
                            <button
                              type="button"
                              onClick={() => onViewDetails(tour)}
                              className="mt-3 h-9 w-full rounded-[6px] bg-[var(--accent-primary)] text-xs font-semibold text-white"
                            >
                              View details
                            </button>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>
              ) : (
                <div className="flex h-[420px] items-center justify-center px-6 text-center">
                  <div>
                    <p className="font-serif text-2xl">No mapped destinations</p>
                    <p className="mt-2 text-sm text-[var(--text-muted)]">
                      These results do not include saved map coordinates.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="mt-5 rounded-[10px] border border-dashed border-[var(--border-subtle)] px-6 py-14 text-center">
          <Icon name="search" size={24} className="mx-auto text-[var(--text-muted)]" />
          <h2 className="mt-3 font-serif text-2xl">No matching trips</h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Remove a filter or change the date range to find available tours.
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
      </div>
    </section>
  );
}

export default AllTrips;