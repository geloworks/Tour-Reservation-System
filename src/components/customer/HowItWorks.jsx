function HowItWorks() {
  const highlights = [
    ["01", "Clear schedules", "Review departure dates and itinerary timing."],
    ["02", "Defined group limits", "Check maximum capacity before requesting a booking."],
    ["03", "Transparent terms", "Review prices, inclusions, and cancellation policies."],
  ];

  return (
    <section id="how-it-works" className="border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
      <div className="mx-auto grid max-w-360 gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.88fr_1.12fr] lg:items-center lg:gap-20 lg:px-14 lg:py-24">
        <div className="relative min-h-75 overflow-hidden border-y border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-7 sm:min-h-100 sm:px-8 sm:py-9">
          <p className="font-mono text-[10px] uppercase tracking-[2px] text-[var(--text-muted)]">
            Details shown per tour
          </p>
          <dl className="mt-6">
            {[
              ["Departure", "Date, location, and meeting point"],
              ["Schedule", "Trip duration and itinerary"],
              ["Capacity", "Maximum group size"],
              ["Terms", "Inclusions and cancellation policy"],
            ].map(([term, detail]) => (
              <div key={term} className="grid grid-cols-[100px_1fr] gap-4 border-t border-[var(--border-subtle)] py-4 first:border-t-0">
                <dt className="text-xs font-semibold text-[var(--accent-primary)]">{term}</dt>
                <dd className="text-sm text-[var(--text-primary)]">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <div className="mb-4 text-[10px] font-semibold uppercase tracking-[2px] text-[var(--text-muted)]">
            Planning checklist
          </div>
          <h2 className="max-w-130 font-serif text-4xl leading-[1.15] tracking-[var(--tracking-display)] sm:text-[50px]">
            Know the details
            <br />
            <span className="italic text-[var(--accent-primary)]">before you reserve.</span>
          </h2>
          <p className="mt-5 max-w-115 text-[14px] leading-7 text-[var(--text-muted)]">
            Each departure shows the route, schedule, guest limits, and booking
            conditions so you can choose with the right information.
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-3 sm:gap-4">
            {highlights.map(([number, title, description]) => (
              <div key={number} className="border-t border-[var(--border-subtle)] pt-4">
                <div className="text-[10px] font-semibold tracking-[1px] text-[var(--accent-warm)]">
                  {number}
                </div>
                <h3 className="mt-2 text-[13px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[11px] leading-5 text-[var(--text-muted)]">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
