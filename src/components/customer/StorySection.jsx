import Icon from "../common/Icon.jsx";

function StorySection() {
  return (
    <section
      id="our-story"
      className="mx-auto grid max-w-360 items-center gap-8 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:gap-14 lg:px-14"
    >
      <div className="mx-auto max-w-180 lg:mx-0">
        <div className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
          Our story
        </div>
        <h2 className="mt-4 font-serif text-4xl leading-tight tracking-[-1.3px] sm:text-[48px]">
          Take the long way.
          <br />
          <span className="italic text-[#71866f]">
            It&apos;s usually shorter.
          </span>
        </h2>
        <p className="mt-4 max-w-120 text-[14px] leading-7 text-[#74766f]">
          We believe the best way to know a place is through the people who
          call it home. Our trips make room for local stories, unhurried
          moments, and the kind of connection that stays with you.
        </p>
        <a
          href="#experiences"
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#315b47] px-6 py-3.5 text-[13px] font-semibold text-white transition hover:bg-[#244936]"
        >
          Find your elsewhere <Icon name="arrowRight" size={17} />
        </a>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-[5px] bg-[#eeece5]">
        <img
          src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=85"
          alt="A peaceful mountain lake surrounded by green hills"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute bottom-5 left-5 rounded-full bg-[#fcfaf6]/95 px-4 py-2 text-[11px] font-semibold text-[#445444]">
          The best places don&apos;t make the guidebook.
        </div>
      </div>
    </section>
  );
}

export default StorySection;
