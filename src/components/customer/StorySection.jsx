import Icon from "../common/Icon.jsx";

function StorySection() {
  return (
    <section
      id="our-story"
      className="mx-auto max-w-360 px-5 py-16 text-center sm:px-8 sm:py-20 lg:px-14"
    >
      <div className="mx-auto max-w-180">
        <div className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
          A note from us
        </div>
        <h2 className="mt-4 font-serif text-4xl leading-tight tracking-[-1.3px] sm:text-[48px]">
          Take the long way.
          <br />
          <span className="italic text-[#71866f]">
            It&apos;s usually shorter.
          </span>
        </h2>
        <p className="mx-auto mt-4 max-w-120 text-[14px] leading-7 text-[#74766f]">
          A little less rushing. A little more staying. Here&apos;s to trips
          that feel like they couldn&apos;t have happened any other way.
        </p>
        <a
          href="#experiences"
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#315b47] px-6 py-3.5 text-[13px] font-semibold text-white transition hover:bg-[#244936]"
        >
          Find your elsewhere <Icon name="arrowRight" size={17} />
        </a>
      </div>
    </section>
  );
}

export default StorySection;
