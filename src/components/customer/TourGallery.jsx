import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../common/Icon.jsx";

function TourGallery({ tour }) {
  const images = [
    tour.image
      ? { src: tour.image, alt: tour.imageAlt || tour.name }
      : null,
    ...(tour.gallery || []).map((image) => ({
      src: image.src || image,
      alt: image.alt || tour.name,
    })),
    ...(tour.itineraries || [])
      .filter((stop) => stop.image)
      .map((stop) => ({
        src: stop.image,
        alt: stop.landmark,
      })),
  ].filter(Boolean);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const fullscreenDialogRef = useRef(null);

  useEffect(() => {
    setActiveIndex(0);
    setIsFullscreenOpen(false);
  }, [tour.id]);

  useEffect(() => {
    const dialog = fullscreenDialogRef.current;
    if (isFullscreenOpen && dialog && !dialog.open) {
      dialog.showModal();
    } else if (!isFullscreenOpen && dialog?.open) {
      dialog.close();
    }
  }, [isFullscreenOpen]);

  if (!images.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--accent-primary)] px-6 text-center text-white sm:h-80">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#dce9dc]">
            {tour.place || "Destination to be announced"}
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
      <div className="group relative overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
        <button
          type="button"
          onClick={() => setIsFullscreenOpen(true)}
          aria-label={`View ${activeImage.alt} full screen`}
          title="View full screen"
          className="block w-full cursor-zoom-in"
        >
          <img
            src={activeImage.src}
            alt={activeImage.alt}
            className="h-64 w-full object-cover transition duration-500 sm:h-96"
          />
        </button>
        <div className="absolute inset-x-0 bottom-0 bg-[rgba(24,34,38,0.72)] px-5 pb-5 pt-4">
          <p className="text-xs text-white/75">
            {activeIndex + 1} of {images.length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsFullscreenOpen(true)}
          aria-label={`View ${activeImage.alt} full screen`}
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#315b47] shadow-md transition hover:bg-white"
        >
          <Icon name="fullscreen" size={20} />
        </button>
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="Previous tour image"
              title="Previous image"
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#315b47] shadow-md transition hover:bg-white"
            >
              <Icon name="arrowRight" size={19} className="rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="Next tour image"
              title="Next image"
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
              aria-label={`Show image ${index + 1}`}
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
      {createPortal(
        <dialog
          ref={fullscreenDialogRef}
          aria-label={`${tour.name} photos`}
          className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#111]/95 p-0 text-white backdrop:bg-black/95"
          onCancel={(event) => {
            event.preventDefault();
            setIsFullscreenOpen(false);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsFullscreenOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              setActiveIndex((current) =>
                (current - 1 + images.length) % images.length,
              );
            }
            if (event.key === "ArrowRight") {
              setActiveIndex((current) => (current + 1) % images.length);
            }
          }}
        >
          <div className="flex h-full flex-col items-center justify-center gap-4 p-4 sm:p-8">
            <div className="flex w-full max-w-7xl items-center justify-between">
              <p className="text-sm text-white/75">{activeIndex + 1} of {images.length}</p>
              <button
                type="button"
                onClick={() => setIsFullscreenOpen(false)}
                aria-label="Close full-screen photo viewer"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
              >
                <Icon name="close" size={24} />
              </button>
            </div>
            <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-2">
              {images.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((current) =>
                      (current - 1 + images.length) % images.length,
                    )
                  }
                  aria-label="Previous tour image"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 sm:h-12 sm:w-12"
                >
                  <Icon name="arrowRight" size={22} className="rotate-180" />
                </button>
              )}
              <div className="h-[calc(100dvh-8rem)] w-full max-w-[calc(100vw-7rem)] overflow-hidden">
                <img
                  src={activeImage.src}
                  alt={activeImage.alt}
                  className="h-full w-full object-cover"
                />
              </div>
              {images.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((current) => (current + 1) % images.length)
                  }
                  aria-label="Next tour image"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 sm:h-12 sm:w-12"
                >
                  <Icon name="arrowRight" size={22} />
                </button>
              )}
            </div>
            <p className="max-w-7xl text-center text-sm text-white/75">
              {activeImage.alt}
            </p>
          </div>
        </dialog>,
        document.body,
      )}
    </div>
  );
}

export default TourGallery;
