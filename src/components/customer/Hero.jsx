import { useEffect, useState } from "react";
import Icon from "../common/Icon.jsx";

const heroSlides = [
  {
    image:
      "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1800&q=90",
    alt: "A sunlit village in the Italian countryside",
    eyebrow: "A softer kind of summer",
    title: "Meet us in Tuscany",
    badge: "The slow way is the good way",
  },
  {
    image:
      "https://images.unsplash.com/photo-1533104816931-20fa691ff6ca?auto=format&fit=crop&w=1800&q=90",
    alt: "Colorful homes overlooking the Mediterranean coast",
    eyebrow: "A coastline worth taking slowly",
    title: "Find your Amalfi",
    badge: "Made for the long way round",
  },
  {
    image:
      "https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?auto=format&fit=crop&w=1800&q=90",
    alt: "A quiet street in an old Italian town",
    eyebrow: "A little room to roam",
    title: "Wander through Puglia",
    badge: "Good days, guided by locals",
  },
];

function Hero() {
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = heroSlides[activeSlide];

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % heroSlides.length);
    }, 6000);

    return () => window.clearInterval(intervalId);
  }, []);

  function showPreviousSlide() {
    setActiveSlide((current) => (current - 1 + heroSlides.length) % heroSlides.length);
  }

  function showNextSlide() {
    setActiveSlide((current) => (current + 1) % heroSlides.length);
  }

  return (
    <section className="mx-auto grid max-w-360 items-center gap-9 px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[0.88fr_1.12fr] lg:gap-10 lg:px-14 lg:pb-24 lg:pt-18">
      <div className="relative z-10 pb-1 lg:pb-8">
        <div className="mb-6 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[2px] text-[#53765d]">
          <span className="h-px w-7 bg-[#53765d]" />
          Good trips, good people
        </div>
        <h1 className="max-w-152.5 font-serif text-[clamp(3.5rem,8vw,6.3rem)] leading-[0.96] tracking-[-0.065em] text-[#20231f]">
          Go a little
          <br />
          <span className="text-[#66856a] italic">elsewhere.</span>
        </h1>
        <p className="mt-6 max-w-108.75 text-[15px] leading-7 text-[#74766f] sm:text-base">
          Thoughtful little trips, hosted by people who know a place by heart.
          Find the kind of Italy you didn&apos;t know you were looking for.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12px] font-medium text-[#52564f]">
          <span className="flex items-center gap-2">
            <span className="text-[#c49555]">✳</span> Small groups, always
          </span>
          <span className="flex items-center gap-2">
            <span className="text-[#c49555]">✳</span> Local hosts
          </span>
        </div>
      </div>

      <div className="group relative min-h-90 overflow-hidden rounded-[5px] sm:min-h-117.5 lg:min-h-135">
        {heroSlides.map((item, index) => (
          <img
            key={item.image}
            src={item.image}
            alt={index === activeSlide ? item.alt : ""}
            aria-hidden={index !== activeSlide}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${index === activeSlide ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div className="absolute inset-0 bg-linear-to-t from-black/40 via-transparent to-black/5" />
        <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-[#fcfaf6]/95 px-3.5 py-2 text-[11px] font-semibold text-[#394d3d] shadow-sm sm:left-7 sm:top-7">
          <span className="h-1.5 w-1.5 rounded-full bg-[#6a916e]" />
          {slide.badge}
        </div>
        <div className="absolute right-5 top-5 flex gap-2 sm:right-7 sm:top-7">
          <button
            type="button"
            aria-label="Previous destination"
            onClick={showPreviousSlide}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fcfaf6]/95 text-[#315b47] shadow-sm transition hover:bg-white"
          >
            <span aria-hidden="true">←</span>
          </button>
          <button
            type="button"
            aria-label="Next destination"
            onClick={showNextSlide}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fcfaf6]/95 text-[#315b47] shadow-sm transition hover:bg-white"
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between text-white sm:bottom-8 sm:left-8 sm:right-8">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[2px] text-white/75">
              {slide.eyebrow}
            </div>
            <div aria-live="polite" className="mt-1 font-serif text-3xl tracking-[-0.7px] sm:text-4xl">
              {slide.title}
            </div>
          </div>
          <a
            href="#experiences"
            aria-label="Discover Tuscany trips"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#315b47] transition hover:scale-105"
          >
            <Icon name="arrow" />
          </a>
        </div>
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 sm:bottom-4">
          {heroSlides.map((item, index) => (
            <button
              key={item.title}
              type="button"
              aria-label={`Show destination ${index + 1}: ${item.title}`}
              aria-current={index === activeSlide ? "true" : undefined}
              onClick={() => setActiveSlide(index)}
              className={`h-1.5 rounded-full transition-all ${index === activeSlide ? "w-6 bg-white" : "w-1.5 bg-white/60 hover:bg-white/90"}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default Hero;
