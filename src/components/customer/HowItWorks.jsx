function HowItWorks() {
  const highlights = [
    ["01", "People over plans", "Meet the locals who make a place."],
    ["02", "Small by nature", "More connection, less crowd."],
    ["03", "Good from the start", "Thoughtful trips, no guesswork."],
  ];

  return (
    <section id="how-it-works" className="bg-[#f1f0e9]">
      <div className="mx-auto grid max-w-360 gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.88fr_1.12fr] lg:items-center lg:gap-20 lg:px-14 lg:py-24">
        <div className="relative min-h-75 overflow-hidden rounded-[5px] bg-[#20231f] [container-type:size] sm:min-h-100">
          <iframe
            className="absolute left-1/2 top-1/2 h-[max(100cqh,56.25cqw)] w-[max(100cqw,177.78cqh)] -translate-x-1/2 -translate-y-1/2"
            src="https://www.youtube-nocookie.com/embed/y5vX8ZqkHaY?autoplay=1&mute=1&loop=1&playlist=y5vX8ZqkHaY&controls=1&playsinline=1&rel=0&iv_load_policy=3&cc_load_policy=0"
            title="Our Story"
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; picture-in-picture; web-share"
          />
        </div>
        <div>
          <div className="mb-4 text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
            Not your usual getaway
          </div>
          <h2 className="max-w-130 font-serif text-4xl leading-[1.12] tracking-[-1.4px] sm:text-[50px]">
            Come for the place.
            <br />
            <span className="italic text-[#71866f]">Stay for the people.</span>
          </h2>
          <p className="mt-5 max-w-115 text-[14px] leading-7 text-[#74766f]">
            We find the generous locals, the hidden paths, the table that turns
            into a three-hour lunch. Then we make it easy for you to be there,
            too.
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-3 sm:gap-4">
            {highlights.map(([number, title, description]) => (
              <div key={number} className="border-t border-[#d8d8cf] pt-4">
                <div className="text-[10px] font-semibold tracking-[1px] text-[#82937c]">
                  {number}
                </div>
                <h3 className="mt-2 text-[13px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[11px] leading-5 text-[#7b7d75]">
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
