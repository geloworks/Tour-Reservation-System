import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import Footer from "../components/customer/Footer.jsx";
import Hero from "../components/customer/Hero.jsx";
import HowItWorks from "../components/customer/HowItWorks.jsx";
import Navbar from "../components/customer/Navbar.jsx";
import SearchBar from "../components/customer/SearchBar.jsx";
import StorySection from "../components/customer/StorySection.jsx";
import TourList from "../components/customer/TourList.jsx";
import { db } from "../firebase/firebase.js";

function Customer() {
  const [activeCategory, setActiveCategory] = useState("All trips");
  const [destination, setDestination] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [savedTours, setSavedTours] = useState([]);
  const [firestoreTours, setFirestoreTours] = useState([]);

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
          onResetFilters={resetFilters}
        />
        <HowItWorks />
        <StorySection />
      </main>
      <Footer />
    </div>
  );
}

export default Customer;
