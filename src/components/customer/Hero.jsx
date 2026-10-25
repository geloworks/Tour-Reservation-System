import { useEffect, useMemo, useState } from "react";
import Icon from "../common/Icon.jsx";

function Hero({ tours = [], isLoading = false }) {
  const slides = useMemo(
    () => tours.filter((tour) => tour.image).slice(0, 5),
    [tours],
  );
  const [activeSlide, setActiveSlide] = useState(0);
  const slideIndex = slides.length ? activeSlide % slides.length : 0;
  const slide = slides[slideIndex];

  useEffect(() => {
    if (slides.length < 2) return undefined;

    const intervalId = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 6000);

    return () => window.clearInterval(intervalId);
  }, [slides.length]);

  function showPreviousSlide() {
    setActiveSlide((current) => (current - 1 + slides.length) % slides.length);
  }

  function showNextSlide() {
    setActiveSlide((current) => (current + 1) % slides.length);
  }

  function preloadNextSlide() {
    if (slides.length < 2) return;
    const nextSlide = slides[(slideIndex + 1) % slides.length];
    const image = new Image();
    image.src = nextSlide.image;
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
          Find your next memorable escape.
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

      <div className="group relative min-h-90 overflow-hidden rounded-[5px] bg-[#eeece5] sm:min-h-117.5 lg:min-h-135">
        {slide ? (
          <>
            <img
              src={slide.image}
              alt={slide.imageAlt || slide.name}
              fetchPriority="high"
              onLoad={preloadNextSlide}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-black/55 via-transparent to-black/10" />
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-[#fcfaf6]/95 px-3.5 py-2 text-[11px] font-semibold text-[#394d3d] shadow-sm sm:left-7 sm:top-7">
              <span className="h-1.5 w-1.5 rounded-full bg-[#6a916e]" />
              {slide.category || "Featured trip"}
            </div>
            {slides.length > 1 && (
              <div className="absolute right-5 top-5 flex gap-2 sm:right-7 sm:top-7">
                <button
                  type="button"
                  aria-label="Previous tour package"
                  onClick={showPreviousSlide}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fcfaf6]/95 text-[#315b47] shadow-sm transition hover:bg-white"
                >
                  <span aria-hidden="true">←</span>
                </button>
                <button
                  type="button"
                  aria-label="Next tour package"
                  onClick={showNextSlide}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fcfaf6]/95 text-[#315b47] shadow-sm transition hover:bg-white"
                >
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
            <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between text-white sm:bottom-8 sm:left-8 sm:right-8">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[2px] text-white/75">
                  {slide.place || "Discover somewhere new"}
                </div>
                <div
                  aria-live="polite"
                  className="mt-1 line-clamp-2 font-serif text-3xl tracking-[-0.7px] sm:text-4xl"
                >
                  {slide.name || "Explore this trip"}
                </div>
              </div>
              <a
                href="#experiences"
                aria-label={`Discover ${slide.name || "this tour package"}`}
                className="ml-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#315b47] transition hover:scale-105"
              >
                <Icon name="arrow" />
              </a>
            </div>
            {slides.length > 1 && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 sm:bottom-4">
                {slides.map((item, index) => (
                  <button
                    key={item.id || item.name}
                    type="button"
                    aria-label={`Show tour ${index + 1}: ${item.name || item.place}`}
                    aria-current={index === slideIndex ? "true" : undefined}
                    onClick={() => setActiveSlide(index)}
                    className={`h-1.5 rounded-full transition-all ${index === slideIndex ? "w-6 bg-white" : "w-1.5 bg-white/60 hover:bg-white/90"}`}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_top_left,#b8cbb8,#315b47)] px-8 text-center text-white"
            role="status"
          >
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[2px] text-white/75">
                {isLoading ? "Finding your next trip" : "New trips are on their way"}
              </p>
              <p className="mt-3 font-serif text-3xl italic">
                {isLoading
                  ? "A little patience..."
                  : "Explore somewhere new."}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default Hero;
