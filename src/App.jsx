import { useMemo, useState } from 'react'
import Footer from './components/Footer.jsx'
import Hero from './components/Hero.jsx'
import HowItWorks from './components/HowItWorks.jsx'
import Navbar from './components/Navbar.jsx'
import SearchBar from './components/SearchBar.jsx'
import StorySection from './components/StorySection.jsx'
import TourList from './components/TourList.jsx'
import { tours } from './data/tours.js'

function App() {
  const [activeCategory, setActiveCategory] = useState('All trips')
  const [destination, setDestination] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [savedTours, setSavedTours] = useState([])

  const filteredTours = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    return tours.filter((tour) => {
      const matchesCategory =
        activeCategory === 'All trips' || tour.category === activeCategory
      const matchesDestination =
        !query ||
        `${tour.name} ${tour.place} ${tour.category}`.toLowerCase().includes(query)
      return matchesCategory && matchesDestination
    })
  }, [activeCategory, searchTerm])

  function handleSearch(event) {
    event.preventDefault()
    setSearchTerm(destination)
    document.getElementById('experiences')?.scrollIntoView({ behavior: 'smooth' })
  }

  function handleDestinationSelect(place) {
    setDestination(place)
    setSearchTerm(place)
    document.getElementById('experiences')?.scrollIntoView({ behavior: 'smooth' })
  }

  function toggleSaved(id) {
    setSavedTours((current) =>
      current.includes(id)
        ? current.filter((tourId) => tourId !== id)
        : [...current, id],
    )
  }

  function resetFilters() {
    setDestination('')
    setSearchTerm('')
    setActiveCategory('All trips')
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
  )
}

export default App
