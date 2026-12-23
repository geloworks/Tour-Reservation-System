import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import L from "leaflet";
import {
  getNearbyPlaces,
  getPlaceDetails,
  getPlaceImageUrl,
  searchPlacesByName,
} from "../../services/places/opentripmap.js";
import { getUserDisplayName } from "../../utils/adminUtils.js";
import { peso } from "../../utils/formatters.js";
import { hasValidItineraryTimeRange } from "../../utils/itinerary.js";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_IMAGE_DATA_LENGTH = 140000;
const MAX_GALLERY_IMAGES = 4;
const POLICIES = {
  Flexible: 100,
  Moderate: 75,
  Strict: 50,
};
const EMPTY_STOP = {
  day: "1",
  landmark: "",
  placeXid: "",
  image: "",
  imageSource: "",
  startTime: "",
  endTime: "",
  duration: "",
  notes: "",
};
const LANDMARK_SEARCH_RADIUS_METERS = 100_000;
const EMPTY_FEE = { name: "", amount: "" };

const packageLocationMarker = L.divIcon({
  className: "elsewhere-map-marker",
  html: '<span aria-hidden="true"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

function PackageLocationClickHandler({ onChange }) {
  useMapEvents({
    async click(event) {
      const latitude = Number(event.latlng.lat.toFixed(6));
      const longitude = Number(event.latlng.lng.toFixed(6));
      onChange({ name: "Resolving location...", country: "Philippines", lat: latitude, lng: longitude, placeId: `map:${latitude}:${longitude}` });
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1&accept-language=en`,
          { headers: { Accept: "application/json" } },
        );
        if (!response.ok) throw new Error(`Reverse geocoding failed: ${response.status}`);
        const result = await response.json();
        const address = result.address || {};
        const name =
          address.city
          || address.town
          || address.village
          || address.municipality
          || address.county
          || address.state_district
          || address.state
          || String(result.display_name || "Selected destination").split(",")[0]
          || "Selected destination";
        onChange({
          name,
          country: address.country || "Philippines",
          lat: latitude,
          lng: longitude,
          placeId: `map:${latitude}:${longitude}`,
        });
      } catch (error) {
        console.error("Unable to resolve selected map location:", error);
        onChange({
          name: "Selected destination",
          country: "Philippines",
          lat: latitude,
          lng: longitude,
          placeId: `map:${latitude}:${longitude}`,
        });
      }
    },
  });
  return null;
}

function PackageLocationPicker({ value, onChange }) {
  const center = value
    ? [Number(value.lat), Number(value.lng)]
    : [12.8797, 121.774];

  return (
    <div className="sm:col-span-2">
      <p className="text-xs font-semibold text-[#59675e]">Pin destination on the map</p>
      <p className="mt-1 text-[11px] text-[#718078]">
        Click a location to set its latitude and longitude.
      </p>
      <div className="mt-2 overflow-hidden rounded-[6px] border border-[var(--border-subtle)]">
        <MapContainer
          center={center}
          zoom={value ? 10 : 6}
          minZoom={5}
          maxBounds={[[4.5, 116], [21.2, 127]]}
          maxBoundsViscosity={1}
          scrollWheelZoom
          className="h-72 w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <PackageLocationClickHandler onChange={onChange} />
          {value && (
            <Marker
              position={[Number(value.lat), Number(value.lng)]}
              icon={packageLocationMarker}
            />
          )}
        </MapContainer>
      </div>
      {value && (
        <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">
          {Number(value.lat).toFixed(6)}, {Number(value.lng).toFixed(6)}
        </p>
      )}
    </div>
  );
}

const inputClass =
  "mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal text-[#26352c]";
const labelClass = "block text-xs font-semibold text-[#59675e]";

function getSelectedPlace(packageData) {
  if (!packageData) return null;
  const lat = Number(packageData.latitude ?? packageData.lat);
  const lng = Number(packageData.longitude ?? packageData.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const name = packageData.placeName
    || String(packageData.place || packageData.name || "").split(",")[0].trim();
  const placeId = packageData.placeId || `${name}:${lat}:${lng}`;
  const placeXid = packageData.placeXid
    || packageData.xid
    || (/^[A-Za-z]\d+$/.test(String(placeId)) ? placeId : "");
  return {
    name,
    country: packageData.country || "",
    lat,
    lng,
    placeId,
    placeXid,
  };
}

function uploadImage(file) {
  return new Promise((resolve, reject) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      reject(new Error("Choose a JPG, PNG, or WebP image."));
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      reject(new Error("Each image must be no larger than 5 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read this image."));
    reader.onload = () => {
      const source = new Image();
      source.onerror = () => reject(new Error("Unable to open this image."));
      source.onload = () => {
        const scale = Math.min(1, 1600 / source.width, 1600 / source.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(source.width * scale));
        canvas.height = Math.max(1, Math.round(source.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Unable to process this image."));
          return;
        }
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
        let result = "";
        let quality = 0.82;
        while (result.length > MAX_IMAGE_DATA_LENGTH || !result) {
          result = canvas.toDataURL("image/jpeg", quality);
          if (result.length <= MAX_IMAGE_DATA_LENGTH) break;
          if (quality > 0.24) {
            quality = Math.max(0.24, quality - 0.04);
            continue;
          }

          const nextWidth = Math.max(1, Math.floor(canvas.width * 0.9));
          const nextHeight = Math.max(1, Math.floor(canvas.height * 0.9));
          if (nextWidth === canvas.width && nextHeight === canvas.height) break;
          canvas.width = nextWidth;
          canvas.height = nextHeight;
          context.drawImage(source, 0, 0, canvas.width, canvas.height);
          quality = 0.82;
        }
        if (result.length > MAX_IMAGE_DATA_LENGTH) {
          reject(new Error("This image is too large after compression. Choose a smaller image."));
          return;
        }
        resolve({ src: result, name: file.name });
      };
      source.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function PlaceAutocomplete({ label, value, onChange, required = false }) {
  const [query, setQuery] = useState(value?.name || "");
  const [suggestions, setSuggestions] = useState([]);
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setQuery(value?.name || "");
  }, [value?.name]);

  useEffect(() => {
    const term = query.trim();
    if (!focused || term.length < 3) return undefined;
    let current = true;
    const timeoutId = window.setTimeout(() => {
      setLoading(true);
      setError("");
      searchPlacesByName(term)
        .then((results) => {
          if (!current) return;
          setSuggestions(
            results.filter(
              (place) =>
                place.name
                && Number.isFinite(Number(place.point?.lat))
                && Number.isFinite(Number(place.point?.lon)),
            ),
          );
        })
        .catch((searchError) => {
          console.error("Unable to search OpenTripMap places:", searchError);
          if (current) {
            setSuggestions([]);
            setError("Place suggestions are unavailable. Please try again.");
          }
        })
        .finally(() => {
          if (current) setLoading(false);
        });
    }, 350);
    return () => {
      current = false;
      window.clearTimeout(timeoutId);
    };
  }, [focused, query]);

  function changeQuery(nextQuery) {
    setQuery(nextQuery);
    setSuggestions([]);
    setError("");
    onChange(null);
  }

  return (
    <label className={labelClass}>
      {label}{required && <span className="ml-1 text-[#a24a43]">*</span>}
      <div className="relative">
        <input
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 150)}
          placeholder="Search and select a place..."
          autoComplete="off"
          required={required && !value}
          className={inputClass}
        />
        {focused && (loading || suggestions.length > 0 || query.trim().length >= 3) && (
          <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[#dfe7df] bg-white p-1 shadow-lg">
            {loading ? (
              <p className="px-3 py-2 text-xs text-[#7a8780]">Searching OpenTripMap...</p>
            ) : suggestions.length ? (
              suggestions.map((place, index) => (
                <button
                  key={`${place.xid || place.name}-${index}`}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    const selected = {
                      name: place.name,
                      country: place.country || "",
                      lat: Number(place.point.lat),
                      lng: Number(place.point.lon),
                    };
                    selected.placeXid = place.xid || "";
                    selected.placeId =
                      selected.placeXid
                      || place.geonameId
                      || place.id
                      || `${selected.name}:${selected.lat}:${selected.lng}`;
                    setQuery([selected.name, selected.country].filter(Boolean).join(", "));
                    setSuggestions([]);
                    setFocused(false);
                    onChange(selected);
                  }}
                  className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-[#f2f6f1]"
                >
                  <span className="block font-medium">{place.name}</span>
                  {place.country && (
                    <span className="mt-0.5 block text-[11px] text-[#7a8780]">
                      {place.country}
                    </span>
                  )}
                </button>
              ))
            ) : !error ? (
              <p className="px-3 py-2 text-xs text-[#7a8780]">No matching places found.</p>
            ) : null}
          </div>
        )}
      </div>
      {value && (
        <span className="mt-1 block text-[11px] font-normal text-[#315b47]">
          Selected: {value.name}{value.country ? `, ${value.country}` : ""}
        </span>
      )}
      {error && <span role="status" className="mt-1 block text-[11px] font-normal text-[#a24a43]">{error}</span>}
      {required && !value && (
        <span className="mt-1 block text-[11px] font-normal text-[#718078]">
          Select a place from the suggestions to continue.
        </span>
      )}
    </label>
  );
}

function ChipList({ title, items, onChange, placeholder }) {
  const [draft, setDraft] = useState("");
  function addItem() {
    const item = draft.trim();
    if (item && !items.includes(item)) onChange([...items, item]);
    setDraft("");
  }
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold text-[#59675e]">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {items.map((item, index) => (
          <span key={`${item}-${index}`} className="inline-flex items-center gap-2 rounded-full bg-[#edf5ee] px-3 py-1.5 text-xs text-[#315b47]">
            {item}
            <button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}>×</button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          maxLength={100}
          className="min-w-0 flex-1 rounded-lg border border-[#e1e7e1] bg-white px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={addItem}
          className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47]"
        >
          Add
        </button>
      </div>
    </div>
  );
}

export default function AdminPackageWizard({
  categories = [],
  operators = [],
  operatorMode = false,
  currentOperator = null,
  initialPackage = null,
  onClose,
  onSave,
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialPackage?.name || "");
  const [place, setPlace] = useState(() => getSelectedPlace(initialPackage));
  const [category, setCategory] = useState(() => {
    if (!initialPackage) return "";
    if (initialPackage.categoryId) return initialPackage.categoryId;
    const categoryName = String(initialPackage.category || "").trim().toLowerCase();
    return categories.find((item) =>
      String(item.name || item.label || item.title || item.categoryName || item.category || "")
        .trim()
        .toLowerCase() === categoryName,
    )?.id || categoryName;
  });
  const [description, setDescription] = useState(initialPackage?.description || "");
  const [days, setDays] = useState(String(initialPackage?.days || "1"));
  const [operatorId, setOperatorId] = useState(
    initialPackage?.assignedOperatorId || "",
  );
  const [itineraries, setItineraries] = useState(() =>
    initialPackage?.itineraries?.length
      ? initialPackage.itineraries.map((stop) => ({
          day: String(stop.day ?? "1"),
          landmark: stop.landmark || "",
          placeXid: stop.placeXid || stop.xid || "",
          image: stop.image || "",
          imageSource: stop.imageSource || "",
          startTime: stop.startTime || "",
          endTime: stop.endTime || "",
          duration: stop.duration || "",
          notes: stop.notes || "",
        }))
      : [{ ...EMPTY_STOP }],
  );
  const [nearbyPlaceResults, setNearbyPlaceResults] = useState({
    locationKey: "",
    places: [],
  });
  const [nearbyPlaceRequest, setNearbyPlaceRequest] = useState({
    locationKey: "",
    status: "idle",
  });
  const [activeLandmarkIndex, setActiveLandmarkIndex] = useState(null);
  const [inclusions, setInclusions] = useState(initialPackage?.inclusions || []);
  const [exclusions, setExclusions] = useState(initialPackage?.exclusions || []);
  const [ageLimit, setAgeLimit] = useState(initialPackage?.rules?.ageLimit || "");
  const [whatToBring, setWhatToBring] = useState(
    Array.isArray(initialPackage?.rules?.whatToBring)
      ? initialPackage.rules.whatToBring.join("\n")
      : initialPackage?.rules?.whatToBring || "",
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    POLICIES[initialPackage?.cancellationPolicy] != null
      ? initialPackage.cancellationPolicy
      : "Flexible",
  );
  const [bookingDeadlineDays, setBookingDeadlineDays] = useState(
    String(initialPackage?.bookingDeadlineDays ?? 1),
  );
  const [adultPrice, setAdultPrice] = useState(
    String(initialPackage?.adultPrice ?? initialPackage?.price ?? ""),
  );
  const [childPrice, setChildPrice] = useState(
    initialPackage?.childPrice == null ? "" : String(initialPackage.childPrice),
  );
  const [fees, setFees] = useState(
    (initialPackage?.fees || []).map((fee) => ({
      name: fee.name || "",
      amount: String(fee.amount ?? ""),
    })),
  );
  const [discountType, setDiscountType] = useState(
    initialPackage?.discount?.type === "fixed" ? "fixed" : "percent",
  );
  const [discountValue, setDiscountValue] = useState(
    initialPackage?.discount?.value == null ? "" : String(initialPackage.discount.value),
  );
  const [capacity, setCapacity] = useState(String(initialPackage?.capacity ?? ""));
  const [coverImage, setCoverImage] = useState(
    initialPackage?.image
      ? {
          src: initialPackage.image,
          name: "Current cover image",
          source: initialPackage.imageSource || "",
          isAutomatic: Boolean(initialPackage.imageSource),
        }
      : null,
  );
  const [autoCoverImage, setAutoCoverImage] = useState(null);
  const [autoCoverImageStatus, setAutoCoverImageStatus] = useState("idle");
  const [gallery, setGallery] = useState(
    (initialPackage?.gallery || []).map((image, index) => ({
      src: image.src || image,
      name: image.label || image.name || `Gallery image ${index + 1}`,
      alt: image.alt || "",
    })).filter((image) => image.src),
  );
  const [meetingPoint, setMeetingPoint] = useState(() =>
    typeof initialPackage?.meetingPoint === "string"
      ? initialPackage.meetingPoint
      : initialPackage?.meetingPoint?.name || "",
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const categoryOptions = categories
    .filter((item) => item.active !== false)
    .map((item) => ({
      id: item.id,
      name: String(item.name || item.label || item.title || item.categoryName || item.category || "").trim(),
    }))
    .filter((item) => item.name);
  if (
    initialPackage?.category
    && !categoryOptions.some((item) => item.id === category)
  ) {
    categoryOptions.push({
      id: category || initialPackage.categoryId || initialPackage.category,
      name: initialPackage.category,
    });
  }
  const placeLatitude = Number.isFinite(place?.lat) ? place.lat : null;
  const placeLongitude = Number.isFinite(place?.lng) ? place.lng : null;
  const placeXid = place?.placeXid || place?.xid || "";
  const hasPlaceCoordinates =
    placeLatitude !== null && placeLongitude !== null;
  const placeLocationKey = hasPlaceCoordinates
    ? `${placeLatitude},${placeLongitude}`
    : "";
  const nearbyPlaces = nearbyPlaceResults.locationKey === placeLocationKey
    ? nearbyPlaceResults.places
    : [];
  const placesLoading =
    nearbyPlaceRequest.locationKey === placeLocationKey
    && nearbyPlaceRequest.status === "loading";
  const placesError =
    nearbyPlaceRequest.locationKey === placeLocationKey
    && nearbyPlaceRequest.status === "error";
  const pricePreview = useMemo(() => {
    const subtotal =
      Number(adultPrice || 0) * 2
      + Number(childPrice === "" ? adultPrice || 0 : childPrice)
      + fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0) * 3;
    const discount = Number(discountValue || 0);
    const discounted =
      discountType === "percent"
        ? subtotal * (1 - Math.min(Math.max(discount, 0), 100) / 100)
        : subtotal - discount;
    return Math.max(0, discounted);
  }, [adultPrice, childPrice, fees, discountType, discountValue]);

  useEffect(() => {
    if (!hasPlaceCoordinates) {
      setNearbyPlaceResults({ locationKey: "", places: [] });
      setNearbyPlaceRequest({ locationKey: "", status: "idle" });
      return undefined;
    }

    let isCurrent = true;
    const locationKey = `${placeLatitude},${placeLongitude}`;
    setNearbyPlaceRequest({ locationKey, status: "loading" });
    getNearbyPlaces({
      latitude: placeLatitude,
      longitude: placeLongitude,
      radius: LANDMARK_SEARCH_RADIUS_METERS,
      limit: 100,
    })
      .then((places) => {
        if (!isCurrent) return;
        const nearby = places
          .filter((item) => typeof item.name === "string" && item.name.trim())
          .filter((item) => (
            item.dist !== null
            && item.dist !== undefined
            && Number.isFinite(Number(item.dist))
            && Number(item.dist) <= LANDMARK_SEARCH_RADIUS_METERS
          ))
          .sort((first, second) => {
            const firstDistance = Number(first.dist);
            const secondDistance = Number(second.dist);
            if (!Number.isFinite(firstDistance)) return 1;
            if (!Number.isFinite(secondDistance)) return -1;
            return firstDistance - secondDistance;
          });
        setNearbyPlaceResults({ locationKey, places: nearby });
        setNearbyPlaceRequest({ locationKey, status: "loaded" });
      })
      .catch((placesLoadError) => {
        console.error("Unable to load nearby itinerary suggestions:", placesLoadError);
        if (isCurrent) setNearbyPlaceRequest({ locationKey, status: "error" });
      });

    return () => {
      isCurrent = false;
    };
  }, [hasPlaceCoordinates, placeLatitude, placeLongitude]);

  useEffect(() => {
    if (!placeXid) {
      setAutoCoverImage(null);
      setAutoCoverImageStatus("idle");
      return undefined;
    }

    let isCurrent = true;
    setAutoCoverImage(null);
    setAutoCoverImageStatus("loading");
    getPlaceDetails(placeXid)
      .then((details) => {
        if (!isCurrent) return;
        const image = getPlaceImageUrl(details);
        setAutoCoverImage(image
          ? {
              src: image,
              name: `${place.name} destination photo`,
              source: image,
              isAutomatic: true,
            }
          : null);
        setAutoCoverImageStatus(image ? "loaded" : "empty");
      })
      .catch((imageLoadError) => {
        console.error("Unable to load destination photo:", imageLoadError);
        if (isCurrent) {
          setAutoCoverImage(null);
          setAutoCoverImageStatus("error");
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [place?.name, placeXid]);

  function updateStop(index, field, value) {
    setItineraries((current) =>
      current.map((stop, stopIndex) =>
        stopIndex === index ? { ...stop, [field]: value } : stop,
      ),
    );
  }

  function updateLandmark(index, value) {
    setItineraries((current) =>
      current.map((stop, stopIndex) =>
        stopIndex === index
          ? {
              ...stop,
              landmark: value,
              placeXid: "",
              image: "",
              imageSource: "",
            }
          : stop,
      ),
    );
  }

  async function selectLandmarkSuggestion(index, item) {
    const placeXid = item.xid || "";
    updateStop(index, "landmark", item.name);
    updateStop(index, "placeXid", placeXid);
    updateStop(index, "image", "");
    updateStop(index, "imageSource", "");
    setActiveLandmarkIndex(null);

    if (!placeXid) return;

    try {
      const details = await getPlaceDetails(placeXid);
      const image = getPlaceImageUrl(details);
      if (!image) return;
      setItineraries((current) =>
        current.map((stop, stopIndex) =>
          stopIndex === index && stop.placeXid === placeXid
            ? { ...stop, image, imageSource: image }
            : stop,
        ),
      );
    } catch (imageLoadError) {
      console.error("Unable to load itinerary photo:", imageLoadError);
    }
  }

  function handlePlaceChange(nextPlace) {
    setPlace(nextPlace);
    setError("");
    if (coverImage?.isAutomatic) setCoverImage(null);
  }

  function getLandmarkSuggestions(landmark) {
    const query = landmark.trim().toLowerCase();
    return nearbyPlaces
      .filter((item) => item.name.toLowerCase().includes(query))
      .slice(0, 6);
  }

  async function handleImageFiles(event, isCover) {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    if (!files.length) return;
    setError("");
    if (!isCover && files.length + gallery.length > MAX_GALLERY_IMAGES) {
      setError(`Choose up to ${MAX_GALLERY_IMAGES} gallery images.`);
      return;
    }
    try {
      const uploaded = await Promise.all(files.map(uploadImage));
        const nextCover = isCover ? uploaded[0] : coverImage;
        const nextGallery = isCover ? gallery : [...gallery, ...uploaded];
        const totalLength =
          (nextCover?.src.length || 0)
          + nextGallery.reduce((total, item) => total + item.src.length, 0);
      if (totalLength > 760000) {
        throw new Error("The compressed images exceed the package size limit. Choose fewer or smaller images.");
      }
      if (isCover) setCoverImage(uploaded[0]);
      else setGallery((current) => [...current, ...uploaded]);
    } catch (imageError) {
      setError(imageError.message);
    }
  }

  function validateStep() {
    if (step === 0) {
      if (!name.trim()) return "Enter a package name.";
      if (!place?.placeId || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) {
        return "Select a place from the OpenTripMap suggestions.";
      }
      if (!category || !categoryOptions.some((item) => item.id === category)) return "Choose a category.";
      if (!Number.isInteger(Number(days)) || Number(days) < 1) return "Duration must be at least one whole day.";
      if (!description.trim()) return "Enter a package description.";
      if (!operatorMode && !operatorId) return "Assign this package to an operator.";
    }
    if (step === 1) {
      if (!itineraries.length) return "Add at least one itinerary stop.";
      if (itineraries.some((stop) => !stop.landmark.trim())) return "Enter a landmark or activity for every stop.";
      if (itineraries.some((stop) => !Number.isInteger(Number(stop.day)) || Number(stop.day) < 1 || Number(stop.day) > Number(days))) {
        return `Each stop must be assigned to a day between 1 and ${days}.`;
      }
      if (itineraries.some((stop) => !hasValidItineraryTimeRange(stop.startTime, stop.endTime))) {
        return "Enter both a valid start and end time, with the end time after the start time.";
      }
    }
    if (step === 3) {
      if (!Number.isFinite(Number(adultPrice)) || Number(adultPrice) < 0) return "Enter a valid adult price.";
      if (childPrice !== "" && (!Number.isFinite(Number(childPrice)) || Number(childPrice) < 0)) return "Enter a valid child price.";
      if (!Number.isInteger(Number(capacity)) || Number(capacity) < 1 || Number(capacity) > 500) return "Capacity must be a whole number between 1 and 500.";
      if (fees.some((fee) => !fee.name.trim() || !Number.isFinite(Number(fee.amount)) || Number(fee.amount) < 0)) return "Enter a name and valid amount for each fee.";
      if (discountValue !== "" && (!Number.isFinite(Number(discountValue)) || Number(discountValue) < 0 || (discountType === "percent" && Number(discountValue) > 100))) return "Enter a valid discount.";
      if (pricePreview <= 0) return "The selected prices and discount must leave a positive package price.";
    }
    if (step === 4) {
      if (!coverImage && !autoCoverImage) return "Choose a cover image or select a place with a destination photo.";
      if (!meetingPoint.trim()) return "Enter a meeting point.";
    }
    return "";
  }

  async function submit(event) {
    event.preventDefault();
    const validationMessage = validateStep();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    if (step < 4) {
      setError("");
      setStep((current) => current + 1);
      return;
    }

    const selectedCategory = categoryOptions.find((item) => item.id === category);
    const operator = operatorMode
      ? currentOperator
      : operators.find((item) => item.id === operatorId);
    const operatorDisplayName = getUserDisplayName(operator);
    const basePrice = Number(adultPrice);
    const childBasePrice = Number(childPrice || adultPrice);
    const totalFees = fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    const subtotal = basePrice + totalFees;
    const discount = Number(discountValue || 0);
    const price =
      discountType === "percent"
        ? subtotal * (1 - Math.min(discount, 100) / 100)
        : subtotal - discount;
    const selectedCoverImage = coverImage || autoCoverImage;

    setSaving(true);
    setError("");
    try {
      const saved = await onSave({
        name: name.trim(),
        place: `${place.name}${place.country ? `, ${place.country}` : ""}`,
        placeName: place.name,
        country: place.country,
        placeId: place.placeId,
        placeXid,
        latitude: place.lat,
        longitude: place.lng,
        lat: place.lat,
        lng: place.lng,
        category: selectedCategory?.name || initialPackage?.category || "",
        categoryId: selectedCategory?.id || initialPackage?.categoryId || "",
        description: description.trim(),
        days: Number(days),
        ...(operator
          ? {
              assignedOperatorId: operator.id,
              assignedOperatorName: operatorDisplayName.includes("@")
                ? ""
                : operatorDisplayName,
            }
          : {}),
        ...(!operatorMode && !initialPackage ? { createdByRole: "admin" } : {}),
        itineraries: itineraries.map((stop) => ({
          day: Number(stop.day),
          landmark: stop.landmark.trim(),
          ...(stop.placeXid ? { placeXid: stop.placeXid } : {}),
          ...(stop.image ? { image: stop.image } : {}),
          ...(stop.imageSource ? { imageSource: stop.imageSource } : {}),
          startTime: stop.startTime,
          endTime: stop.endTime,
          duration: stop.startTime && stop.endTime ? "" : stop.duration.trim(),
          notes: stop.notes.trim(),
        })),
        inclusions,
        exclusions,
        rules: {
          ageLimit: ageLimit.trim(),
          whatToBring: whatToBring.split("\n").map((item) => item.trim()).filter(Boolean),
        },
        cancellationPolicy,
        cancellationRefundPercentage: POLICIES[cancellationPolicy],
        bookingDeadlineDays: Number(bookingDeadlineDays || 0),
        adultPrice: basePrice,
        childPrice: childBasePrice,
        fees: fees.map((fee) => ({
          name: fee.name.trim(),
          amount: Number(fee.amount),
        })),
        discount: {
          type: discountType,
          value: discount,
        },
        price: Math.max(0, price),
        capacity: Number(capacity),
        image: selectedCoverImage?.src || "",
        imageAlt: name.trim(),
        imageSource: selectedCoverImage?.source || "",
        gallery: gallery.map((item) => ({
          src: item.src,
          alt: name.trim(),
          label: item.name,
        })),
        meetingPoint: {
          ...(typeof initialPackage?.meetingPoint === "object"
            && initialPackage.meetingPoint?.name === meetingPoint.trim()
            ? initialPackage.meetingPoint
            : {}),
          name: meetingPoint.trim(),
        },
      });
      if (saved) onClose();
      else {
        setError(
          initialPackage
            ? "Unable to submit package changes for admin approval. Please try again."
            : "Unable to create the package. Check permissions and try again.",
        );
      }
    } catch (saveError) {
      console.error("Unable to create admin tour package:", saveError);
      setError(saveError.message || "Unable to create the package. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="admin-package-title" className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-[#fcfaf6] p-5 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
              {operatorMode ? "Operator package builder" : "Admin package builder"}
            </p>
            <h2 id="admin-package-title" className="mt-2 font-serif text-3xl">
              {initialPackage
                ? "Edit tour package"
                : operatorMode ? "Submit a tour package" : "Create a tour package"}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close package builder" className="rounded-full px-3 py-1 text-2xl text-[#718078]">×</button>
        </div>
        <ol className="mt-6 grid grid-cols-5 gap-2" aria-label="Package creation steps">
          {["Package", "Itinerary", "Policies", "Pricing", "Images"].map((title, index) => (
            <li key={title} className={`rounded-lg px-2 py-2 text-center text-[10px] font-semibold sm:text-xs ${step === index ? "bg-[#315b47] text-white" : "bg-[#edf1eb] text-[#718078]"}`}>
              {index + 1}. {title}
            </li>
          ))}
        </ol>
        <form onSubmit={submit} className="mt-6 space-y-5">
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                Package name*
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required className={inputClass} />
              </label>
              <PlaceAutocomplete label="Place" value={place} onChange={handlePlaceChange} required />
              <PackageLocationPicker value={place} onChange={handlePlaceChange} />
              <label className={labelClass}>
                Category*
                <select value={category} onChange={(event) => setCategory(event.target.value)} required className={inputClass}>
                  <option value="">Select a category</option>
                  {categoryOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                Duration (days)*
                <input type="number" min="1" max="60" step="1" value={days} onChange={(event) => setDays(event.target.value)} required className={inputClass} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Description*
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1500} rows={4} required className={inputClass} />
              </label>
              {!operatorMode && (
                <label className={`${labelClass} sm:col-span-2`}>
                  Assign to operator*
                  <select value={operatorId} onChange={(event) => setOperatorId(event.target.value)} required className={inputClass}>
                    <option value="">Select an operator</option>
                    {operators.map((item) => <option key={item.id} value={item.id}>{item.name || item.displayName || item.email}</option>)}
                  </select>
                </label>
              )}
              {operatorMode && (
                <p className="rounded-lg bg-[#edf5ee] px-4 py-3 text-xs text-[#315b47] sm:col-span-2">
                  Your package will be submitted to the admin team for approval before it is published.
                </p>
              )}
            </div>
          )}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Itinerary stops</h3>
                  <p className="mt-1 text-xs text-[#718078]">Add activities in order, assign each to a day, and optionally set the start and end times.</p>
                </div>
                <button type="button" onClick={() => setItineraries((current) => [...current, { ...EMPTY_STOP }])} className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47]">Add stop</button>
              </div>
              {itineraries.map((stop, index) => (
                <div key={index} className="grid gap-3 rounded-xl border border-[#e3e9e3] bg-white p-4 sm:grid-cols-[5rem_minmax(0,1fr)_minmax(0,1.3fr)_auto]">
                  <label className={labelClass}>Day
                    <input type="number" min="1" max={days || 1} value={stop.day} onChange={(event) => updateStop(index, "day", event.target.value)} className={inputClass} />
                  </label>
                  <div className="relative">
                    <label className={labelClass}>Landmark or activity
                      <input
                        value={stop.landmark}
                        onFocus={() => setActiveLandmarkIndex(index)}
                         onChange={(event) => updateLandmark(index, event.target.value)}
                        onBlur={() => window.setTimeout(() => setActiveLandmarkIndex(null), 150)}
                        maxLength={120}
                        autoComplete="off"
                        placeholder="Search nearby landmarks or enter an activity"
                        className={inputClass}
                      />
                    </label>
                    {activeLandmarkIndex === index && (
                      <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-[#dfe7df] bg-white p-1 shadow-lg">
                        {getLandmarkSuggestions(stop.landmark).map((item, suggestionIndex) => (
                          <button
                            key={item.xid || `${item.name}-${suggestionIndex}`}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                             onClick={() => selectLandmarkSuggestion(index, item)}
                            className="block w-full rounded-md px-3 py-2 text-left text-xs text-[#26352c] hover:bg-[#f2f6f1]"
                          >
                            <span className="block font-medium">{item.name}</span>
                            {Number.isFinite(Number(item.dist)) && (
                              <span className="mt-0.5 block text-[10px] text-[#7a8780]">
                                {(Number(item.dist) / 1000).toFixed(1)} km away
                              </span>
                            )}
                          </button>
                        ))}
                        {getLandmarkSuggestions(stop.landmark).length === 0 && (
                          <p className="px-3 py-2 text-xs text-[#7a8780]">
                            {placesLoading
                              ? "Loading nearby landmarks..."
                              : placesError
                                ? "Nearby suggestions are unavailable."
                                : !hasPlaceCoordinates
                                  ? "Select a package place first to see nearby landmarks."
                                  : nearbyPlaces.length === 0
                                    ? "No nearby landmarks found."
                                    : "No matching nearby landmarks."}
                          </p>
                        )}
                      </div>
                    )}
                    <span className="mt-1 block text-[10px] font-normal text-[#718078]">
                      {place
                        ? `Nearby landmark suggestions around ${place.name}.`
                        : "Select a package place to get nearby landmark suggestions."}
                    </span>
                    {stop.image && (
                      <div className="mt-2 flex items-center gap-2 rounded-lg bg-[#f5f8f4] p-2">
                        <img src={stop.image} alt={`${stop.landmark} preview`} className="h-12 w-16 rounded-md object-cover" loading="lazy" />
                        <span className="text-[10px] font-normal text-[#718078]">Photo pulled for this itinerary stop.</span>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className={labelClass}>Start time
                      <input type="time" value={stop.startTime} onChange={(event) => updateStop(index, "startTime", event.target.value)} className={inputClass} />
                    </label>
                    <label className={labelClass}>End time
                      <input type="time" value={stop.endTime} onChange={(event) => updateStop(index, "endTime", event.target.value)} className={inputClass} />
                    </label>
                    {stop.duration && !stop.startTime && !stop.endTime && (
                      <p className="col-span-2 text-[10px] font-normal text-[#718078]">
                        Previously saved schedule: {stop.duration}
                      </p>
                    )}
                  </div>
                  <button type="button" onClick={() => setItineraries((current) => current.filter((_, stopIndex) => stopIndex !== index))} disabled={itineraries.length === 1} className="self-end rounded-lg px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-40">Remove</button>
                  <label className={`${labelClass} sm:col-span-4`}>Optional notes
                    <input value={stop.notes} onChange={(event) => updateStop(index, "notes", event.target.value)} maxLength={300} className={inputClass} />
                  </label>
                </div>
              ))}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-5">
              <ChipList title="Inclusions" items={inclusions} onChange={setInclusions} placeholder="e.g. Local guide" />
              <ChipList title="Exclusions" items={exclusions} onChange={setExclusions} placeholder="e.g. Personal expenses" />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Age limits
                  <input value={ageLimit} onChange={(event) => setAgeLimit(event.target.value)} maxLength={160} placeholder="e.g. Ages 6 and up" className={inputClass} />
                </label>
                <label className={labelClass}>What to bring
                  <textarea value={whatToBring} onChange={(event) => setWhatToBring(event.target.value)} rows={3} placeholder="One item per line" className={inputClass} />
                </label>
                <label className={labelClass}>Cancellation policy*
                  <select value={cancellationPolicy} onChange={(event) => setCancellationPolicy(event.target.value)} className={inputClass}>
                    {Object.entries(POLICIES).map(([policy, refund]) => <option key={policy} value={policy}>{policy} — {refund}% refund</option>)}
                  </select>
                </label>
                <label className={labelClass}>Booking deadline (days before departure)*
                  <input type="number" min="0" max="365" step="1" value={bookingDeadlineDays} onChange={(event) => setBookingDeadlineDays(event.target.value)} className={inputClass} />
                </label>
              </div>
              <p className="rounded-lg bg-[#edf5ee] px-4 py-3 text-xs leading-5 text-[#315b47]">
                Refunds shown: Flexible 100%, Moderate 75%, Strict 50%. Set a departure date later from the Departures page.
              </p>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Adult price (PHP)*
                  <input type="number" min="0" step="0.01" value={adultPrice} onChange={(event) => setAdultPrice(event.target.value)} required className={inputClass} />
                </label>
                <label className={labelClass}>Child price (PHP)
                  <input type="number" min="0" step="0.01" value={childPrice} onChange={(event) => setChildPrice(event.target.value)} className={inputClass} />
                </label>
                <label className={labelClass}>Discount type
                  <select value={discountType} onChange={(event) => setDiscountType(event.target.value)} className={inputClass}>
                    <option value="percent">Percent</option>
                    <option value="fixed">Fixed amount (PHP)</option>
                  </select>
                </label>
                <label className={labelClass}>Discount value
                  <input type="number" min="0" max={discountType === "percent" ? 100 : undefined} step="0.01" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} className={inputClass} />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>Default capacity*
                  <input type="number" min="1" max="500" step="1" value={capacity} onChange={(event) => setCapacity(event.target.value)} required className={inputClass} />
                </label>
              </div>
              <div className="rounded-xl border border-[#e3e9e3] bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-[#59675e]">Fees</h3>
                    <p className="mt-1 text-[11px] text-[#718078]">Fees are applied per traveler.</p>
                  </div>
                  <button type="button" onClick={() => setFees((current) => [...current, { ...EMPTY_FEE }])} className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47]">Add fee</button>
                </div>
                {fees.map((fee, index) => (
                  <div key={index} className="mb-2 grid grid-cols-[minmax(0,1fr)_8rem_auto] gap-2">
                    <input value={fee.name} onChange={(event) => setFees((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} placeholder="e.g. Environmental fee" className="min-w-0 rounded-lg border border-[#e1e7e1] px-3 py-2 text-sm" />
                    <input type="number" min="0" step="0.01" value={fee.amount} onChange={(event) => setFees((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, amount: event.target.value } : item))} placeholder="Amount" className="min-w-0 rounded-lg border border-[#e1e7e1] px-3 py-2 text-sm" />
                    <button type="button" onClick={() => setFees((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove fee ${index + 1}`} className="px-2 text-xs font-semibold text-[#a24a43]">Remove</button>
                  </div>
                ))}
              </div>
              <p className="rounded-xl bg-[#edf5ee] p-4 text-sm text-[#315b47]">
                Price preview · 2 adults + 1 child: <strong>{peso.format(pricePreview)}</strong>
              </p>
            </div>
          )}
          {step === 4 && (
            <div className="space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Cover image*<span className="mt-1 block text-[11px] font-normal text-[#718078]">JPG, PNG, or WebP · Maximum file size: 5 MB</span></label>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handleImageFiles(event, true)} className="mt-2 block w-full text-xs" />
                   {autoCoverImageStatus === "loading" && !coverImage && <p className="mt-3 text-xs text-[#718078]">Pulling a destination photo...</p>}
                   {(coverImage || autoCoverImage) && <div className="mt-3 overflow-hidden rounded-xl border border-[#e1e7e1]"><img src={(coverImage || autoCoverImage).src} alt="Package cover preview" className="h-48 w-full object-cover" /><p className="p-2 text-xs text-[#718078]">{coverImage?.isAutomatic || (!coverImage && autoCoverImage) ? "Destination photo pulled from OpenTripMap" : coverImage.name}</p></div>}
                   {autoCoverImageStatus === "error" && !coverImage && <p className="mt-3 text-xs text-[#a24a43]">The destination photo could not be pulled. You can upload a cover image instead.</p>}
                </div>
                <div>
                  <label className={labelClass}>Gallery images<span className="mt-1 block text-[11px] font-normal text-[#718078]">Up to {MAX_GALLERY_IMAGES} images · JPG, PNG, or WebP · Maximum file size: 5 MB each</span></label>
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => handleImageFiles(event, false)} className="mt-2 block w-full text-xs" />
                  {gallery.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2">{gallery.map((image, index) => <div key={`${image.name}-${index}`} className="relative overflow-hidden rounded-lg"><img src={image.src} alt={`Gallery image ${index + 1}`} className="h-24 w-full object-cover" /><button type="button" onClick={() => setGallery((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-1 top-1 rounded-full bg-white px-2 py-1 text-xs text-[#a24a43]">Remove</button></div>)}</div>}
                </div>
              </div>
              <label className={labelClass}>
                Meeting point*
                <input
                  value={meetingPoint}
                  onChange={(event) => setMeetingPoint(event.target.value)}
                  maxLength={200}
                  placeholder="Enter an address or recognizable meeting location"
                  required
                  className={inputClass}
                />
                <span className="mt-1 block text-[11px] font-normal text-[#718078]">
                  Enter the address or location where guests should meet the tour.
                </span>
              </label>
            </div>
          )}
          {error && <p role="alert" className="rounded-lg bg-[#fff1ef] px-4 py-3 text-sm text-[#a24a43]">{error}</p>}
          <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#e8ebe5] pt-4 sm:flex-row">
            <button type="button" onClick={step === 0 ? onClose : () => { setError(""); setStep((current) => current - 1); }} className="rounded-lg border border-[#dfe7df] px-5 py-3 text-sm font-semibold text-[#718078]">
              {step === 0 ? "Cancel" : "Back"}
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {saving
                ? initialPackage
                  ? "Saving changes..."
                  : operatorMode ? "Submitting package..." : "Creating package..."
                : step === 4
                  ? initialPackage
                    ? "Save changes for approval"
                    : operatorMode ? "Submit for approval" : "Create and publish package"
                  : "Continue"}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}
