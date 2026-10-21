import { useEffect, useState } from "react";
import Icon from "../common/Icon.jsx";

function TourGallery({ tour }) {
  const images = [
    tour.image
      ? { src: tour.image, alt: tour.imageAlt || tour.name, label: tour.name }
      : null,
    ...(tour.gallery || []).map((image) => ({
      src: image.src || image,
      alt: image.alt || tour.name,
      label: image.label || tour.name,
    })),
    ...(tour.itineraries || [])
      .filter((stop) => stop.image)
      .map((stop) => ({
        src: stop.image,
        alt: stop.landmark,
        label: stop.landmark,
      })),
  ].filter(Boolean);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [tour.id]);

  if (!images.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl bg-[radial-gradient(circle_at_top_left,#b8cbb8,#315b47)] px-6 text-center text-white sm:h-80">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#dce9dc]">
            {tour.place || "Explore somewhere new"}
          </p>
          <p className="mt-3 font-serif text-3xl italic">{tour.name}</p>
        </div>
      </div>
    );
  }

  const activeImage = images[activeIndex];
  const move = (direction) => {
    setActiveIndex(
      (current) => (current + direction + images.length) % images.length,
    );
  };

  return (
    <div className="space-y-3">
      <div className="group relative overflow-hidden rounded-2xl bg-[#e8eee7]">
        <img
          src={activeImage.src}
          alt={activeImage.alt}
          className="h-64 w-full object-cover transition duration-500 sm:h-96"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-5 pb-5 pt-16">
          <p className="text-sm font-medium text-white">{activeImage.label}</p>
          <p className="mt-1 text-xs text-white/75">
            {activeIndex + 1} of {images.length}
          </p>
        </div>
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="Previous tour image"
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#315b47] shadow-md transition hover:bg-white"
            >
              <Icon name="arrowRight" size={19} className="rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="Next tour image"
              className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#315b47] shadow-md transition hover:bg-white"
            >
              <Icon name="arrowRight" size={19} />
            </button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <button
              type="button"
              key={`${image.src}-${index}`}
              onClick={() => setActiveIndex(index)}
              aria-label={`Show ${image.label}`}
              aria-pressed={activeIndex === index}
              className={`shrink-0 overflow-hidden rounded-lg border-2 transition ${
                activeIndex === index
                  ? "border-[#315b47]"
                  : "border-transparent opacity-70 hover:opacity-100"
              }`}
            >
              <img
                src={image.src}
                alt=""
                className="h-16 w-24 object-cover"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default TourGallery;
