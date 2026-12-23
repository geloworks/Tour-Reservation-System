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
    <section className="relative w-full border-b border-[var(--border-subtle)] bg-[var(--bg-base)]">
      <div className="mx-auto grid min-h-[620px] w-full max-w-360 items-stretch lg:grid-cols-[0.82fr_1.18fr]">
        <div className="flex flex-col justify-center px-5 py-16 sm:px-8 lg:px-14">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-warm)]">
            Scheduled tours
          </p>
          <h1 className="mt-5 max-w-[620px] font-serif text-[clamp(3.25rem,7vw,5.75rem)] leading-[1.02] tracking-[var(--tracking-display)] text-[var(--text-primary)]">
            Choose a departure.
          </h1>
          <p className="mt-6 max-w-[520px] text-[16px] leading-7 text-[var(--text-muted)]">
            Review dates, capacity, itinerary, and price before sending a booking request.
          </p>
          <a
            href="#experiences"
            className="mt-8 inline-flex h-12 w-fit items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white transition hover:bg-[#0C4A4A]"
          >
            Browse departures
          </a>
        </div>

        <div className="group relative min-h-[420px] overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] lg:min-h-[620px] lg:border-l lg:border-t-0">
        {slide ? (
          <>
            <img
              src={slide.image}
              alt={slide.imageAlt || slide.name}
              fetchPriority="high"
              onLoad={preloadNextSlide}
              className="absolute inset-0 h-full w-full object-cover"
            />
            {slides.length > 1 && (
              <div className="absolute right-5 top-5 flex gap-2 sm:right-7 sm:top-7">
                <button
                  type="button"
                  aria-label="Previous tour package"
                  onClick={showPreviousSlide}
                  className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
                >
                  <span aria-hidden="true">←</span>
                </button>
                <button
                  type="button"
                  aria-label="Next tour package"
                  onClick={showNextSlide}
                  className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
                >
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] sm:bottom-7 sm:left-7 sm:right-7">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[2px] text-[var(--text-muted)]">
                  {slide.place || "Destination to be announced"}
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
                className="ml-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-white text-[var(--accent-primary)] transition hover:-translate-y-0.5"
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
            className="absolute inset-0 flex items-center justify-center bg-[var(--bg-subtle)] px-8 text-center text-[var(--text-primary)]"
            role="status"
          >
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[var(--text-muted)]">
                {isLoading ? "Loading departures" : "No departures published"}
              </p>
              <p className="mt-3 font-serif text-3xl italic">
                {isLoading
                  ? "Loading packages..."
                  : "Published tours will appear here."}
              </p>
            </div>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}

export default Hero;
