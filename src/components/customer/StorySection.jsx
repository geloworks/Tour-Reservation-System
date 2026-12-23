import Icon from "../common/Icon.jsx";

function StorySection() {
  return (
    <section
      id="our-story"
      className="mx-auto grid max-w-360 items-center gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-14 lg:px-14"
    >
      <div className="mx-auto max-w-180 lg:mx-0">
        <div className="text-[10px] font-semibold uppercase tracking-[2px] text-[var(--text-muted)]">
          Trip planning
        </div>
        <h2 className="mt-4 font-serif text-4xl leading-[1.15] tracking-[var(--tracking-display)] sm:text-[48px]">
          Plan the route.
          <br />
          <span className="italic text-[var(--accent-primary)]">
            Know the schedule.
          </span>
        </h2>
        <p className="mt-4 max-w-120 text-[14px] leading-7 text-[var(--text-muted)]">
          Compare departure dates, activity durations, inclusions, and
          cancellation terms before sending a booking request.
        </p>
        <a
          href="#experiences"
          className="mt-7 inline-flex items-center gap-2 rounded-[10px] bg-[var(--accent-primary)] px-6 py-3.5 text-[13px] font-semibold text-white transition hover:bg-[#0C4A4A]"
        >
          Browse departures <Icon name="arrowRight" size={17} />
        </a>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
        <img
          src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=85"
          alt="A peaceful mountain lake surrounded by green hills"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute bottom-5 left-5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[11px] font-semibold text-[var(--text-primary)]">
          Itinerary, departure time, and cancellation policy
        </div>
      </div>
    </section>
  );
}

export default StorySection;
