import { useEffect, useState } from "react";
import AdminPackageWizard from "../admin/AdminPackageWizard.jsx";
import { Messages } from "../admin/AdminContent.jsx";
import { getNearbyPlaces } from "../../services/places/opentripmap.js";
import { peso } from "../../utils/formatters.js";

function EmptyState({ children }) {
  return (
    <div className="rounded-xl border border-dashed border-[#d8d9cf] px-6 py-12 text-center text-sm text-[#7a7b75]">
      {children}
    </div>
  );
}

export function StaffDashboard({ packages, bookings }) {
  const pendingBookings = bookings.filter(
    (booking) => String(booking.status || "Pending").toLowerCase() === "pending",
  ).length;
  const approvedBookings = bookings.filter((booking) =>
    ["approved", "confirmed"].includes(String(booking.status || "").toLowerCase()),
  );
  const cards = [
    ["Tour packages", packages.length],
    ["Pending package reviews", packages.filter((tourPackage) => tourPackage.status === "Pending").length],
    ["Booking requests", pendingBookings],
    ["Approved tours", new Set(approvedBookings.map((booking) => booking.packageId || booking.tourId)).size],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <article key={label} className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm">
            <p className="text-xs text-[#7b8980]">{label}</p>
            <p className="mt-4 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function StaffDepartures({ packages, bookings, onSaveDeparture }) {
  const [search, setSearch] = useState("");
  const [draftDates, setDraftDates] = useState({});
  const [savingPackageId, setSavingPackageId] = useState(null);
  const bookingsByPackage = new Map();
  bookings.forEach((booking) => {
    const packageId = booking.packageId || booking.tourId;
    if (packageId) {
      bookingsByPackage.set(
        packageId,
        (bookingsByPackage.get(packageId) || 0) + 1,
      );
    }
  });
  const [today] = useState(() => {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  });
  const filteredPackages = packages
    .filter((tourPackage) =>
      `${tourPackage.name || ""} ${tourPackage.place || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .slice()
    .sort((first, second) =>
      String(first.date || "").localeCompare(String(second.date || ""))
      || String(first.name || "").localeCompare(String(second.name || "")),
    );

  async function saveDeparture(tourPackage, date) {
    setSavingPackageId(tourPackage.id);
    try {
      const saved = await onSaveDeparture(tourPackage, date);
      if (saved) {
        setDraftDates((current) => {
          const next = { ...current };
          delete next[tourPackage.id];
          return next;
        });
      }
    } finally {
      setSavingPackageId(null);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-base font-semibold">Manage departures</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#7a8780]">
            Set a departure date for each package you operate. Each package has one departure date.
            Dates are locked after a booking is made.
          </p>
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search your packages..."
          aria-label="Search packages for departure management"
          className="rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
        />
      </div>

      {filteredPackages.length ? (
        <div className="overflow-x-auto rounded-xl border border-[#e3e9e3] bg-white">
          <table className="w-full min-w-220 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-5 py-3">Package</th>
                <th className="px-5 py-3">Departure date</th>
                <th className="px-5 py-3">Schedule</th>
                <th className="px-5 py-3">Bookings</th>
                <th className="px-5 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredPackages.map((tourPackage) => {
                const bookingCount = bookingsByPackage.get(tourPackage.id) || 0;
                const date = draftDates[tourPackage.id] ?? String(tourPackage.date || "").slice(0, 10);
                const hasChanged = date !== String(tourPackage.date || "").slice(0, 10);
                const unavailable = ["Archived", "Rejected"].includes(tourPackage.status);
                const locked = bookingCount > 0;
                const saving = savingPackageId === tourPackage.id;

                return (
                  <tr key={tourPackage.id} className="border-b border-[#edf0eb] last:border-0">
                    <td className="px-5 py-4">
                      <p className="font-semibold">{tourPackage.name || "Unnamed package"}</p>
                      <p className="mt-1 text-xs text-[#718078]">{tourPackage.place || "Location not specified"}</p>
                    </td>
                    <td className="px-5 py-4">
                      <input
                        type="date"
                        min={today}
                        value={date}
                        disabled={unavailable || locked || saving}
                        onChange={(event) =>
                          setDraftDates((current) => ({
                            ...current,
                            [tourPackage.id]: event.target.value,
                          }))
                        }
                        aria-label={`Departure date for ${tourPackage.name || "package"}`}
                        className="rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm disabled:bg-[#f2f4f1] disabled:text-[#8b958d]"
                      />
                    </td>
                    <td className="px-5 py-4">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${date ? "bg-[#edf5ee] text-[#315b47]" : "bg-[#fff4e5] text-[#94621b]"}`}>
                        {date ? "Scheduled" : "Needs scheduling"}
                      </span>
                      {unavailable && (
                        <p className="mt-1 text-[11px] text-[#a24a43]">{tourPackage.status}</p>
                      )}
                      {locked && (
                        <p className="mt-1 max-w-44 text-[11px] text-[#718078]">
                          Date locked because this package has bookings.
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">{bookingCount}</td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!hasChanged || unavailable || locked || saving}
                          onClick={() => saveDeparture(tourPackage, date)}
                          className="rounded-lg bg-[#315b47] px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {saving ? "Saving..." : date ? "Save date" : "Remove date"}
                        </button>
                        {date && !locked && !unavailable && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setDraftDates((current) => ({
                              ...current,
                              [tourPackage.id]: "",
                            }))}
                            className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#718078] disabled:opacity-40"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState>
          {packages.length
            ? "No packages match your search."
            : "No assigned or operated packages are available to schedule."}
        </EmptyState>
      )}
    </section>
  );
}

export function StaffTourPackages({
  categories,
  user,
  packages,
  bookings,
  reviews,
  onCreatePackage,
  onUpdatePackage,
  onDeletePackage,
}) {
  const [search, setSearch] = useState("");
  const [showPackageWizard, setShowPackageWizard] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null);
  const [pendingDeletion, setPendingDeletion] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const bookingCounts = new Map();
  bookings.forEach((booking) => {
    const packageId = booking.packageId || booking.tourId;
    if (!packageId) return;
    bookingCounts.set(packageId, (bookingCounts.get(packageId) || 0) + 1);
  });
  const filteredPackages = packages.filter((tourPackage) =>
    `${tourPackage.name || ""} ${tourPackage.place || ""} ${tourPackage.category || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-base font-semibold">Your tour packages</h2>
            <p className="mt-1 text-sm text-[#7a8780]">Create and submit packages for admin approval.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search packages..."
              aria-label="Search packages"
              className="rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
            />
            <button
              type="button"
              onClick={() => setShowPackageWizard(true)}
              className="rounded-xl bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
            >
              Create tour package
            </button>
          </div>
        </div>
        {packages.length ? (
          <div className="overflow-x-auto rounded-xl border border-[#e3e9e3] bg-white">
            <table className="w-full min-w-225 text-left text-sm">
              <thead>
                <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                  <th className="px-5 py-3">Package</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Duration</th>
                  <th className="px-5 py-3">Price</th>
                  <th className="px-5 py-3">Stops</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Bookings</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPackages.map((tourPackage) => (
                  <tr key={tourPackage.id} className="border-b border-[#edf0eb] last:border-0">
                    <td className="px-5 py-4">
                      <p className="font-semibold">{tourPackage.name}</p>
                      <p className="mt-1 text-xs text-[#718078]">{tourPackage.place}</p>
                    </td>
                    <td className="px-5 py-4">{tourPackage.date || "—"}</td>
                    <td className="px-5 py-4">{tourPackage.days} days</td>
                    <td className="px-5 py-4 font-semibold">{peso.format(Number(tourPackage.price || 0))}</td>
                    <td className="px-5 py-4">{tourPackage.itineraries?.length || 0}</td>
                    <td className="px-5 py-4">{tourPackage.status || "Active"}</td>
                    <td className="px-5 py-4">{bookingCounts.get(tourPackage.id) || 0}</td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPackage(tourPackage)}
                          className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeletion(tourPackage)}
                          disabled={Boolean(bookingCounts.get(tourPackage.id))}
                          title={
                            bookingCounts.get(tourPackage.id)
                              ? "Packages with booking history cannot be deleted."
                              : undefined
                          }
                          className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>
            {packages.length
              ? "No packages match your search."
              : "You have not created any packages yet."}
          </EmptyState>
        )}
      </section>

      {showPackageWizard && (
        <AdminPackageWizard
          categories={categories}
          operatorMode
          currentOperator={{
            id: user.uid,
            name: user.displayName || user.email || "Tour operator",
            email: user.email || "",
          }}
          onClose={() => setShowPackageWizard(false)}
          onSave={onCreatePackage}
        />
      )}
      {editingPackage && (
        <AdminPackageWizard
          key={`edit-${editingPackage.id}`}
          categories={categories}
          operatorMode
          initialPackage={editingPackage}
          currentOperator={{
            id: user.uid,
            name: user.displayName || user.email || "Tour operator",
            email: user.email || "",
          }}
          onClose={() => setEditingPackage(null)}
          onSave={async (packageData) => {
            const saved = await onUpdatePackage(editingPackage, packageData);
            if (saved) setEditingPackage(null);
            return saved;
          }}
        />
      )}
      {pendingDeletion && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-package-title"
            className="w-full max-w-sm rounded-3xl bg-[#fcfaf6] p-7 shadow-2xl"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a24a43]">
              Delete package
            </p>
            <h2 id="delete-package-title" className="mt-2 text-2xl font-bold">
              Remove this package?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#686d64]">
              <strong>{pendingDeletion.name}</strong> will be removed. Packages
              with booking history cannot be deleted so reservation records stay intact.
            </p>
            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingDeletion(null)}
                disabled={isDeleting}
                className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53]"
              >
                Keep package
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  try {
                    const deleted = await onDeletePackage(pendingDeletion);
                    if (deleted) setPendingDeletion(null);
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="rounded-full bg-[#a24a43] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {isDeleting ? "Deleting..." : "Delete package"}
              </button>
            </div>
          </section>
        </div>
      )}
      <section>
        <h2 className="mb-4 text-base font-semibold">Customer feedback</h2>
        {reviews.some(
          (review) =>
            review.status !== "Hidden"
            && Number(review.rating) >= 1
            && Number(review.rating) <= 5,
        ) ? (
          <div className="space-y-3">
            {reviews
              .filter((review) => review.status !== "Hidden")
              .filter(
                (review) =>
                  Number(review.rating) >= 1 && Number(review.rating) <= 5,
              )
              .sort((first, second) => {
                const firstDate = first.createdAt?.toDate?.()?.getTime() || 0;
                const secondDate = second.createdAt?.toDate?.()?.getTime() || 0;
                return secondDate - firstDate;
              })
              .map((review) => {
                const tourPackage = packages.find(
                  (item) => item.id === review.tourId,
                );
                const reviewDate =
                  review.createdAt?.toDate?.() || new Date(review.createdAt || 0);
                return (
                  <article
                    key={review.id}
                    className="rounded-xl border border-[#e3e9e3] bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">
                        {review.customerName || review.userName || "Traveler"}
                      </p>
                      <p className="text-sm font-semibold text-[#a87526]">
                        {"★".repeat(Math.max(0, Math.min(5, Number(review.rating) || 0)))}{" "}
                        {review.rating} / 5
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-[#718078]">
                      {tourPackage?.name || "Tour package"} ·{" "}
                      {Number.isNaN(reviewDate.getTime())
                        ? "Date unavailable"
                        : reviewDate.toLocaleDateString()}
                    </p>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#59635b]">
                      {review.comment || "No written comment."}
                    </p>
                  </article>
                );
              })}
          </div>
        ) : (
          <EmptyState>No feedback has been submitted for your packages yet.</EmptyState>
        )}
      </section>
    </div>
  );
}

export function PackageModal({ destination, initialPackage, onClose, onSave }) {
  const [itineraries, setItineraries] = useState(() =>
    initialPackage?.itineraries?.length
      ? initialPackage.itineraries.map((item) => ({
          day: String(item.day ?? "1"),
          landmark: item.landmark || "",
          hours: String(item.hours ?? ""),
          minutes: String(item.minutes ?? ""),
          duration: item.duration || "",
          notes: item.notes || "",
        }))
      : [{ day: "1", landmark: "", hours: "", minutes: "", duration: "", notes: "" }],
  );
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [placesError, setPlacesError] = useState(false);
  const [activeLandmarkIndex, setActiveLandmarkIndex] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const hasCoordinates = destination.latitude != null && destination.longitude != null
    && Number.isFinite(Number(destination.latitude)) && Number.isFinite(Number(destination.longitude));

  useEffect(() => {
    if (!hasCoordinates) return undefined;

    const latitude = Number(destination.latitude);
    const longitude = Number(destination.longitude);

    let isCurrent = true;
    setPlacesLoading(true);
    getNearbyPlaces({ latitude, longitude, radius: 10000, limit: 30 })
      .then((places) => {
        if (isCurrent) setNearbyPlaces(places.filter((place) => place.name));
      })
      .catch((placesLoadError) => {
        console.error("Unable to load nearby itinerary suggestions:", placesLoadError);
        if (isCurrent) setPlacesError(true);
      })
      .finally(() => {
        if (isCurrent) setPlacesLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [destination.latitude, destination.longitude, hasCoordinates]);

  function updateItinerary(index, field, value) {
    setError("");
    setItineraries((current) =>
      current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    );
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const price = Number(form.get("price"));
    const date = String(form.get("date") || "");
    const days = Number(form.get("days"));
    const capacity = Number(form.get("capacity"));

    if (!name) {
      setError("Enter a package name.");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setError("Enter a valid price of zero or more.");
      return;
    }
    if (!date) {
      setError("Choose a package date.");
      return;
    }
    if (!Number.isInteger(days) || days < 1) {
      setError("Package duration must be a whole number of at least one day.");
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
      setError("Package capacity must be a whole number between 1 and 500.");
      return;
    }
    if (itineraries.some((item) => !item.landmark.trim())) {
      setError("Enter a landmark for every itinerary stop.");
      return;
    }
    if (itineraries.some((item) => {
      const hours = Number(item.hours || 0);
      const minutes = Number(item.minutes || 0);
      return item.duration
        ? false
        : !Number.isInteger(hours) || hours < 0
          || !Number.isInteger(minutes) || minutes < 0 || minutes > 59
          || hours + minutes === 0;
    })) {
      setError("Each stop needs a valid duration; hours must be whole numbers and minutes must be from 0 to 59.");
      return;
    }
    const totalMinutes = itineraries.reduce(
      (total, item) => total + Number(item.hours || 0) * 60 + Number(item.minutes || 0),
      0,
    );
    if (totalMinutes > days * 24 * 60) {
      setError(`Total itinerary time cannot exceed ${days} days (${days * 24} hours).`);
      return;
    }

    setSaving(true);
    try {
      const saved = await onSave({
        destination,
        name,
        price,
        date,
        days,
        capacity,
        itineraries: itineraries.map((item) => ({
          day: Number(item.day || 1),
          landmark: item.landmark.trim(),
          hours: Number(item.hours || 0),
          minutes: Number(item.minutes || 0),
          duration: item.duration || "",
          notes: item.notes || "",
        })),
      });
      if (!saved) setError("We could not save the package. Please try again.");
    } catch (saveError) {
      console.error("Unable to save tour package:", saveError);
      setError("We could not save the package. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function getSuggestions(landmark) {
    const query = landmark.trim().toLowerCase();
    return nearbyPlaces
      .filter((place) => place.name.toLowerCase().includes(query))
      .slice(0, 6);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="package-modal-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">{destination.place}</p>
            <h2 id="package-modal-title" className="mt-2 font-serif text-3xl">
              {initialPackage ? "Edit tour package" : "Build a tour package"}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close package form" className="text-2xl leading-none text-[#686b64]">×</button>
        </div>
        <form onSubmit={submit} className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-xs font-semibold text-[#59675e] sm:col-span-3">
              Package name
              <input name="name" defaultValue={initialPackage?.name || `${destination.name} Highlights`} required maxLength={100} className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal" />
            </label>
            <label className="text-xs font-semibold text-[#59675e]">
              Price per person (PHP)
              <input name="price" type="number" min="0" step="0.01" defaultValue={initialPackage?.price ?? ""} required className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal" />
            </label>
            <label className="text-xs font-semibold text-[#59675e]">
              Date
              <input name="date" type="date" defaultValue={initialPackage?.date || ""} required className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal" />
            </label>
            <label className="text-xs font-semibold text-[#59675e]">
              Days
              <input name="days" type="number" min="1" step="1" defaultValue={initialPackage?.days ?? ""} required className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal" />
            </label>
            <label className="text-xs font-semibold text-[#59675e]">
              Guest capacity
              <input name="capacity" type="number" min="1" max="500" step="1" defaultValue={initialPackage?.capacity ?? ""} required className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal" />
            </label>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">Itinerary</h3>
                <p className="mt-1 text-xs text-[#7a8780]">Add landmarks and time planned at each stop.</p>
              </div>
              <button type="button" onClick={() => setItineraries((current) => [...current, { landmark: "", hours: "", minutes: "" }])} className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47]">
                Add stop
              </button>
            </div>
            <div className="space-y-3">
              {itineraries.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-[#e3e9e3] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_5rem_5rem_auto] sm:items-end">
                  <div className="relative">
                    <label className="text-[11px] font-semibold text-[#59675e]">
                      Landmark
                      <input
                        value={item.landmark}
                        onFocus={() => setActiveLandmarkIndex(index)}
                        onChange={(event) => updateItinerary(index, "landmark", event.target.value)}
                        onBlur={() => setActiveLandmarkIndex(null)}
                        required
                        maxLength={120}
                        placeholder="e.g. Historic city center"
                        className="mt-1 block w-full rounded-lg border border-[#e1e7e1] px-3 py-2 text-sm font-normal"
                      />
                    </label>
                    {activeLandmarkIndex === index && (
                      <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-52 overflow-y-auto rounded-lg border border-[#dfe7df] bg-white p-1 shadow-lg">
                        {getSuggestions(item.landmark).map((place) => (
                          <button
                            key={place.xid || place.name}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              updateItinerary(index, "landmark", place.name);
                              setActiveLandmarkIndex(null);
                            }}
                            className="block w-full rounded-md px-3 py-2 text-left text-xs font-normal text-[#26352c] hover:bg-[#f2f6f1]"
                          >
                            <span className="block font-medium">{place.name}</span>
                            {Number.isFinite(place.dist) && (
                              <span className="mt-0.5 block text-[10px] text-[#7a8780]">
                                {(place.dist / 1000).toFixed(1)} km away
                              </span>
                            )}
                          </button>
                        ))}
                        {getSuggestions(item.landmark).length === 0 && (
                          <p className="px-3 py-2 text-xs font-normal text-[#7a8780]">
                            {placesLoading
                              ? "Loading nearby places..."
                              : placesError
                                ? "Nearby suggestions are unavailable."
                                : !hasCoordinates
                                  ? "Location coordinates are unavailable."
                                  : nearbyPlaces.length === 0
                                    ? "No nearby places found."
                                    : "No matching nearby places."}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <label className="text-[11px] font-semibold text-[#59675e]">
                    Hours
                    <input type="number" min="0" step="1" value={item.hours} onChange={(event) => updateItinerary(index, "hours", event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e1e7e1] px-2 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-[11px] font-semibold text-[#59675e]">
                    Minutes
                    <input type="number" min="0" max="59" step="1" value={item.minutes} onChange={(event) => updateItinerary(index, "minutes", event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e1e7e1] px-2 py-2 text-sm font-normal" />
                  </label>
                  <button type="button" onClick={() => setItineraries((current) => current.filter((_, itemIndex) => itemIndex !== index))} disabled={itineraries.length === 1} aria-label={`Remove stop ${index + 1}`} className="h-9 rounded-lg px-3 text-xs font-semibold text-[#a24a43] hover:bg-[#fff1ef] disabled:opacity-40">Remove</button>
                </div>
              ))}
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-[#a24a43]">{error}</p>}
          <div className="flex justify-end gap-3 border-t border-[#e4e2db] pt-5">
            <button type="button" onClick={onClose} className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53]">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {saving ? "Saving..." : initialPackage ? "Save changes" : "Create package"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function StaffBookingRequests({ bookings, onStatusChange, updatingBookingId }) {
  const requests = bookings.filter(
    (booking) => String(booking.status || "Pending").toLowerCase() === "pending",
  );
  return (
    <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
      <div className="border-b border-[#edf0eb] p-5 sm:p-6">
        <h2 className="text-base font-semibold">Booking requests ({requests.length})</h2>
      </div>
      {requests.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-225 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-5 py-3">Customer</th><th className="px-5 py-3">Package</th><th className="px-5 py-3">Travel date</th><th className="px-5 py-3">Guests</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Decision</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((booking) => (
                <tr key={booking.id} className="border-b border-[#edf0eb] last:border-0">
                  <td className="px-5 py-4"><p className="font-semibold">{booking.customerName || "Customer"}</p><p className="text-xs text-[#718078]">{booking.customerEmail}</p></td>
                  <td className="px-5 py-4">{booking.tourName || "Tour package"}</td>
                  <td className="px-5 py-4">{booking.tourDate || "—"}</td>
                  <td className="px-5 py-4">{booking.guests || 1}</td>
                  <td className="px-5 py-4 font-semibold">{peso.format(Number(booking.amount || 0))}</td>
                  <td className="px-5 py-4"><div className="flex gap-2">
                    <button type="button" onClick={() => onStatusChange(booking, "Confirmed")} disabled={updatingBookingId === booking.id} className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50">Approve</button>
                    <button type="button" onClick={() => onStatusChange(booking, "Declined")} disabled={updatingBookingId === booking.id} className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-50">Decline</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 py-12 text-center text-sm text-[#7a7b75]">There are no booking requests waiting for a decision.</p>
      )}
    </section>
  );
}

export function StaffPendingTours({ packages, bookings }) {
  const approvedStatuses = new Set(["approved", "confirmed"]);
  const approved = bookings.filter((booking) =>
    approvedStatuses.has(String(booking.status || "").toLowerCase()),
  );
  const packageById = new Map(packages.map((tourPackage) => [tourPackage.id, tourPackage]));
  const counts = new Map();
  approved.forEach((booking) => {
    const packageId = booking.packageId || booking.tourId;
    if (packageById.has(packageId)) counts.set(packageId, (counts.get(packageId) || 0) + 1);
  });
  const approvedPackages = [...counts].map(([id, requests]) => ({ package: packageById.get(id), requests }));

  return (
    <section>
      <div className="mb-4">
        <h2 className="text-base font-semibold">Tours with approved requests</h2>
        <p className="mt-1 text-sm text-[#7a8780]">Packages appear here after a customer request is approved.</p>
      </div>
      {approvedPackages.length ? (
        <div className="overflow-x-auto rounded-xl border border-[#e3e9e3] bg-white">
          <table className="w-full min-w-160 text-left text-sm">
            <thead><tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]"><th className="px-5 py-3">Tour package</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Duration</th><th className="px-5 py-3">Approved requests</th></tr></thead>
            <tbody>{approvedPackages.map(({ package: tourPackage, requests }) => (
              <tr key={tourPackage.id} className="border-b border-[#edf0eb] last:border-0">
                <td className="px-5 py-4"><p className="font-semibold">{tourPackage.name}</p><p className="mt-1 text-xs text-[#718078]">{tourPackage.place}</p></td>
                <td className="px-5 py-4">{tourPackage.date || "—"}</td>
                <td className="px-5 py-4">{tourPackage.days} days</td>
                <td className="px-5 py-4">{requests}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <EmptyState>Approved tours will appear here after a booking request is accepted.</EmptyState>
      )}
    </section>
  );
}

export function StaffMessages({ messages }) {
  return <Messages messages={messages} />;
}