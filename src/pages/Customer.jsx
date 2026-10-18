import { addDoc, collection, onSnapshot, serverTimestamp } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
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

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function Customer() {
  const [activeCategory, setActiveCategory] = useState("All trips");
  const [destination, setDestination] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [savedTours, setSavedTours] = useState([]);
  const [firestoreTours, setFirestoreTours] = useState([]);
  const [user, setUser] = useState(null);
  const [bookingTour, setBookingTour] = useState(null);
  const [bookingError, setBookingError] = useState("");
  const [isBooking, setIsBooking] = useState(false);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "tours"),
      (snapshot) => {
        setFirestoreTours(
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })),
        );
      },
      (error) => {
        console.error("Unable to load customer tours:", error);
        setFirestoreTours([]);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const availableTours = firestoreTours;
  const categories = [
    "All trips",
    ...new Set(availableTours.map((tour) => tour.category).filter(Boolean)),
  ];

  const filteredTours = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return availableTours.filter((tour) => {
      const matchesCategory =
        activeCategory === "All trips" || tour.category === activeCategory;
      const matchesDestination =
        !query ||
        `${tour.name} ${tour.place} ${tour.category}`
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesDestination;
    });
  }, [activeCategory, availableTours, searchTerm]);

  function handleSearch(event) {
    event.preventDefault();
    setSearchTerm(destination);
    document
      .getElementById("experiences")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  function handleDestinationSelect(place) {
    setDestination(place);
    setSearchTerm(place);
    document
      .getElementById("experiences")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  function toggleSaved(id) {
    setSavedTours((current) =>
      current.includes(id)
        ? current.filter((tourId) => tourId !== id)
        : [...current, id],
    );
  }

  function resetFilters() {
    setDestination("");
    setSearchTerm("");
    setActiveCategory("All trips");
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
      await addDoc(collection(db, "bookings"), {
        userId: user.uid,
        customerName: user.displayName || user.email || "Customer",
        customerEmail: user.email || "",
        tourId: bookingTour.id,
        tourName: bookingTour.name,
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
        <Hero />
        <SearchBar
          destination={destination}
          onDestinationChange={setDestination}
          onSearch={handleSearch}
          onDestinationSelect={handleDestinationSelect}
        />
        <TourList
          tours={filteredTours}
          categories={categories}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
          savedTours={savedTours}
          onToggleSaved={toggleSaved}
          onBook={handleBook}
          onResetFilters={resetFilters}
        />
        <HowItWorks />
        <StorySection />
      </main>
      <Footer />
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
