import { addDoc, collection, onSnapshot, serverTimestamp } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import AllTrips from "../components/customer/AllTrips.jsx";
import Footer from "../components/customer/Footer.jsx";
import Hero from "../components/customer/Hero.jsx";
import HowItWorks from "../components/customer/HowItWorks.jsx";
import Navbar from "../components/customer/Navbar.jsx";
import SearchBar from "../components/customer/SearchBar.jsx";
import StorySection from "../components/customer/StorySection.jsx";
import TourList from "../components/customer/TourList.jsx";
import { db } from "../firebase/firebase.js";
import { auth } from "../firebase/firebase.js";
import { recordActivity } from "../firebase/activity.js";
import {
  getNearbyPlaceDetails,
  getNearbyPlaces,
  searchPlacesByName,
} from "../services/opentripmap.js";

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function Customer() {
  const isTripsPage = window.location.pathname === "/trips";
  const [destination, setDestination] = useState("");
  const [savedTours, setSavedTours] = useState([]);
  const [firestoreTours, setFirestoreTours] = useState([]);
  const [isLoadingTours, setIsLoadingTours] = useState(true);
  const [user, setUser] = useState(null);
  const [bookingTour, setBookingTour] = useState(null);
  const [bookingError, setBookingError] = useState("");
  const [isBooking, setIsBooking] = useState(false);
  const [detailsTour, setDetailsTour] = useState(null);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [detailsError, setDetailsError] = useState("");
  const [isLoadingPlaces, setIsLoadingPlaces] = useState(false);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "tourPackages"),
      (snapshot) => {
        setFirestoreTours(
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })),
        );
        setIsLoadingTours(false);
      },
      (error) => {
        console.error("Unable to load customer tours:", error);
        setFirestoreTours([]);
        setIsLoadingTours(false);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  async function handleViewDetails(tour) {
    setDetailsTour(tour);
    setNearbyPlaces([]);
    setDetailsError("");
    setIsLoadingPlaces(true);

    try {
      let latitude = Number(tour.latitude);
      let longitude = Number(tour.longitude);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        const destinations = await searchPlacesByName(tour.place || tour.name);
        const destination = destinations[0];
        latitude = Number(destination?.point?.lat);
        longitude = Number(destination?.point?.lon);
      }

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new Error("OpenTripMap did not return coordinates for this tour.");
      }

      const places = await getNearbyPlaces({
        latitude,
        longitude,
        radius: 5000,
        limit: 6,
      });
      setNearbyPlaces(await getNearbyPlaceDetails(places));
    } catch (error) {
      console.error("Unable to load nearby places:", error);
      setDetailsError(
        "We could not load nearby places right now. Please try again later.",
      );
    } finally {
      setIsLoadingPlaces(false);
    }
  }

  function handleSearch(event) {
    event.preventDefault();
    const query = destination.trim();
    window.location.href = query
      ? `/trips?search=${encodeURIComponent(query)}`
      : "/trips";
  }

  function handleDestinationSelect(place) {
    window.location.href = `/trips?search=${encodeURIComponent(place)}`;
  }

  function toggleSaved(id) {
    setSavedTours((current) =>
      current.includes(id)
        ? current.filter((tourId) => tourId !== id)
        : [...current, id],
    );
  }

  function handleBook(tour) {
    setBookingError("");
    if (!user) {
      window.dispatchEvent(
        new CustomEvent("open-auth", { detail: { mode: "login" } }),
      );
      return;
    }
    setBookingTour(tour);
  }

  async function handleBookingSubmit(event) {
    event.preventDefault();
    if (!bookingTour || !user) return;
    setBookingError("");
    setIsBooking(true);
    const form = new FormData(event.currentTarget);
    const guests = Number(form.get("guests"));
    const amount = Number(bookingTour.price || 0) * guests;

    try {
      const bookingReference = await addDoc(collection(db, "bookings"), {
        userId: user.uid,
        customerName: user.displayName || user.email || "Customer",
        customerEmail: user.email || "",
        tourId: bookingTour.id,
        packageId: bookingTour.id,
        tourName: bookingTour.name,
        place: bookingTour.place || "",
        tourDate: bookingTour.date || "",
        guests,
        amount,
        notes: String(form.get("notes") || "").trim(),
        status: "Pending",
        createdAt: serverTimestamp(),
      });
      await recordActivity(
        user,
        "booking_created",
        `Booked ${bookingTour.name} for ${guests} ${guests === 1 ? "guest" : "guests"}`,
        {
          bookingId: bookingReference.id,
          tourId: bookingTour.id,
          tourName: bookingTour.name,
          amount,
        },
      ).catch((error) =>
        console.error("Unable to record booking activity:", error),
      );
      setBookingTour(null);
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: { message: "Your booking request has been submitted." },
        }),
      );
    } catch (error) {
      console.error("Unable to create booking:", error);
      setBookingError(
        error?.code === "permission-denied"
          ? "We could not create your booking. Please check your account permissions."
          : "We could not create your booking. Please try again.",
      );
    } finally {
      setIsBooking(false);
    }
  }

  return (
    <div className="min-h-screen overflow-hidden bg-[#fcfaf6] text-[#20231f]">
      <Navbar />
      <main>
        {isTripsPage ? (
          <AllTrips
            tours={firestoreTours}
            isLoading={isLoadingTours}
            savedTours={savedTours}
            onToggleSaved={toggleSaved}
            onBook={handleBook}
            onViewDetails={handleViewDetails}
          />
        ) : (
          <>
            <Hero />
            <SearchBar
              destination={destination}
              onDestinationChange={setDestination}
              onSearch={handleSearch}
              onDestinationSelect={handleDestinationSelect}
            />
            <TourList
              tours={firestoreTours}
              isLoading={isLoadingTours}
              savedTours={savedTours}
              onToggleSaved={toggleSaved}
              onBook={handleBook}
              onViewDetails={handleViewDetails}
            />
            <HowItWorks />
            <StorySection />
          </>
        )}
      </main>
      <Footer />
      {detailsTour && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#20231f]/45 px-5 py-8">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-details-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                  Discover nearby
                </p>
                <h2 id="tour-details-title" className="mt-2 font-serif text-3xl">
                  {detailsTour.name}
                </h2>
                <p className="mt-2 text-sm text-[#7a7b75]">
                  {detailsTour.place}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close tour details"
                onClick={() => setDetailsTour(null)}
                className="text-2xl leading-none text-[#686b64]"
              >
                ×
              </button>
            </div>
            <div className="mt-7 border-t border-[#e4e2db] pt-6">
              {detailsTour.itineraries?.length > 0 && (
                <section className="mb-7">
                  <h3 className="font-serif text-2xl">Your itinerary</h3>
                  <ol className="mt-4 space-y-3">
                    {detailsTour.itineraries.map((stop, index) => (
                      <li key={`${stop.landmark}-${index}`} className="flex items-start justify-between gap-4 border-b border-[#e4e2db] pb-3 text-sm">
                        <span><span className="mr-2 text-xs font-semibold text-[#71866f]">{String(index + 1).padStart(2, "0")}</span>{stop.landmark}</span>
                        <span className="shrink-0 text-xs text-[#7a7b75]">
                          {[stop.hours ? `${stop.hours}h` : "", stop.minutes ? `${stop.minutes}m` : ""].filter(Boolean).join(" ")}
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <h3 className="font-serif text-2xl">Nearby places to explore</h3>
              {isLoadingPlaces && (
                <p className="mt-4 text-sm text-[#7a7b75]" role="status">
                  Finding places near {detailsTour.place}...
                </p>
              )}
              {!isLoadingPlaces && detailsError && (
                <div className="mt-4 rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]">
                  {detailsError}
                </div>
              )}
              {!isLoadingPlaces && !detailsError && nearbyPlaces.length === 0 && (
                <p className="mt-4 text-sm text-[#7a7b75]">
                  No nearby places were found for this destination.
                </p>
              )}
              {!isLoadingPlaces && nearbyPlaces.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {nearbyPlaces.map((place) => (
                    <article
                      key={place.xid}
                      className="overflow-hidden rounded-xl border border-[#e4e2db] bg-white"
                    >
                      {place.preview?.source && (
                        <img
                          src={place.preview.source}
                          alt=""
                          loading="lazy"
                          className="h-36 w-full object-cover"
                        />
                      )}
                      <div className="p-4">
                        <h4 className="font-semibold text-[#315b47]">
                          {place.name || "Unnamed place"}
                        </h4>
                        {place.kinds && (
                          <p className="mt-2 text-xs leading-5 text-[#7a7b75]">
                            {place.kinds
                              .split(",")
                              .slice(0, 2)
                              .join(" · ")
                              .replaceAll("_", " ")}
                          </p>
                        )}
                        {place.address && (
                          <p className="mt-2 text-xs leading-5 text-[#686d64]">
                            {[
                              [
                                place.address.house_number,
                                place.address.road,
                              ]
                                .filter(Boolean)
                                .join(" "),
                              place.address.city,
                              place.address.state,
                              place.address.country,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        )}
                        {(place.wikipedia_extracts?.text || place.info?.descr) && (
                          <p className="mt-3 text-xs leading-5 text-[#7a7b75]">
                            {place.wikipedia_extracts?.text || place.info?.descr}
                          </p>
                        )}
                        {place.dist && (
                          <p className="mt-2 text-xs text-[#81827b]">
                            {(place.dist / 1000).toFixed(1)} km away
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setDetailsTour(null);
                handleBook(detailsTour);
              }}
              className="mt-7 w-full rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#244936]"
            >
              Book this trip
            </button>
          </section>
        </div>
      )}
      {bookingTour && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#20231f]/45 px-5 py-8">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-title"
            className="w-full max-w-lg rounded-2xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                  Book your trip
                </p>
                <h2 id="booking-title" className="mt-2 font-serif text-3xl">
                  {bookingTour.name}
                </h2>
                <p className="mt-2 text-sm text-[#7a7b75]">
                  {bookingTour.place} · {bookingTour.date || "Date to be confirmed"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close booking form"
                onClick={() => setBookingTour(null)}
                className="text-2xl leading-none text-[#686b64]"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleBookingSubmit} className="mt-7 space-y-5">
              <label className="block text-sm font-medium">
                Number of guests
                <input
                  name="guests"
                  type="number"
                  min="1"
                  max="20"
                  defaultValue="1"
                  required
                  className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 outline-none focus:border-[#66816c]"
                />
              </label>
              <label className="block text-sm font-medium">
                Notes (optional)
                <textarea
                  name="notes"
                  rows="3"
                  placeholder="Anything we should know?"
                  className="mt-2 w-full resize-none rounded-xl border border-[#dfe7df] bg-white px-4 py-3 outline-none focus:border-[#66816c]"
                />
              </label>
              <div className="flex items-center justify-between border-t border-[#e4e2db] pt-5">
                <span className="text-sm text-[#7a7b75]">
                  Price:{" "}
                  <strong className="text-base text-[#20231f]">
                    {peso.format(Number(bookingTour.price || 0))}
                  </strong>{" "}
                  / guest
                </span>
                <button
                  type="submit"
                  disabled={isBooking}
                  className="rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#244936] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isBooking ? "Booking..." : "Confirm booking"}
                </button>
              </div>
              {bookingError && (
                <p role="alert" className="text-sm text-[#a13e2b]">
                  {bookingError}
                </p>
              )}
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default Customer;
