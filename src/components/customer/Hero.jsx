import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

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
    <section className="bg-[var(--bg-base)]">
      <div className="mx-auto grid w-full max-w-360 gap-0 lg:min-h-[620px] lg:grid-cols-[43%_57%]">
        <div className="flex flex-col justify-center px-5 py-14 pr-8 sm:px-8 sm:pr-12 lg:px-14 lg:pr-16 lg:py-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent-warm)]">
            Philippine tour departures
          </p>
          <h1 className="mt-5 max-w-[570px] font-serif text-[clamp(3rem,5vw,4.5rem)] leading-[1.04] tracking-[var(--tracking-display)] text-[var(--text-primary)]">
            Find a departure
            <span className="block italic text-[var(--accent-primary)]">that fits your dates.</span>
          </h1>
          <p className="mt-6 max-w-[470px] text-[15px] leading-7 text-[var(--text-muted)]">
            Compare destinations, durations, group limits, and starting prices
            before requesting a booking.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/trips"
              className="inline-flex h-12 items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white transition hover:bg-[#0C4A4A]"
            >
              Explore tours
            </Link>
            <Link
              to="/about"
              className="inline-flex h-12 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] px-5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              How booking works
            </Link>
          </div>
        </div>

        <div className="relative min-h-[420px] overflow-hidden rounded-[6px] border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] lg:my-6 lg:ml-2 lg:min-h-[608px] lg:border-l lg:border-t-0">
          {slide ? (
            <>
              <img
                src={slide.image}
                alt={slide.imageAlt || slide.name}
                fetchPriority="high"
                onLoad={preloadNextSlide}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute bottom-5 left-5 right-5 grid items-end border border-[var(--border-subtle)] bg-[rgba(250,248,245,0.96)] p-5 sm:bottom-7 sm:left-7 sm:right-7 sm:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    {slide.place || "Destination to be announced"}
                  </p>
                  <p
                    aria-live="polite"
                    className="mt-2 font-serif text-[28px] leading-[1.08] tracking-[var(--tracking-display)] text-[var(--text-primary)] sm:text-[34px]"
                  >
                    {slide.name || "Explore this trip"}
                  </p>
                </div>
                <Link
                  to="/trips"
                  aria-label={`View departures for ${slide.name || "this tour"}`}
                  className="mt-4 flex h-11 items-center justify-center border-t border-[var(--border-subtle)] text-sm font-semibold text-[var(--accent-primary)] sm:ml-6 sm:mt-0 sm:min-w-28 sm:border-l sm:border-t-0"
                >
                  View tour
                </Link>
              </div>
              {slides.length > 1 && (
                <div className="absolute right-5 top-5 flex border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:right-7 sm:top-7">
                  <button
                    type="button"
                    aria-label="Previous tour package"
                    title="Previous tour"
                    onClick={showPreviousSlide}
                    className="flex h-10 w-10 items-center justify-center text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
                  >
                    <span aria-hidden="true">←</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next tour package"
                    title="Next tour"
                    onClick={showNextSlide}
                    className="-ml-px flex h-10 w-10 items-center justify-center border-l border-[var(--border-subtle)] text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)]"
                  >
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center px-8 text-center" role="status">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {isLoading ? "Loading departures" : "No published departures"}
                </p>
                <p className="mt-3 font-serif text-3xl text-[var(--text-primary)]">
                  {isLoading ? "Loading tour packages..." : "Tour departures will appear here."}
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
