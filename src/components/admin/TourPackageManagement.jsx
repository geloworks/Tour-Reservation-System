import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";

import { peso } from "../../utils/formatters.js";
import { getItinerarySchedule } from "../../utils/itinerary.js";

import { DeleteConfirmModal, Empty, Modal, Panel } from "./AdminShared.jsx";

const adminTourMarkerIcon = L.divIcon({
  className: "elsewhere-map-marker",
  html: '<span aria-hidden="true"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -26],
});

function getPackageCoordinates(tourPackage) {
  const latitude = Number(
    tourPackage.latitude ?? tourPackage.lat,
  );
  const longitude = Number(
    tourPackage.longitude ?? tourPackage.lng,
  );
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? [latitude, longitude]
    : null;
}

function FitAdminTourBounds({ packages }) {
  const map = useMap();

  useEffect(() => {
    map.setMaxBounds([[4.5, 116], [21.2, 127]]);
    map.setMinZoom(5);
    const coordinates = packages
      .map(getPackageCoordinates)
      .filter(Boolean);
    if (!coordinates.length) {
      map.setView([12.8797, 121.774], 6);
    } else if (coordinates.length === 1) {
      map.setView(coordinates[0], 10);
    } else {
      map.fitBounds(coordinates, { padding: [36, 36], maxZoom: 10 });
    }
  }, [map, packages]);

  return null;
}


export function TourPackageManagement({
  packages,
  onReview,
  onEditTourPackage,
  onSetPackageArchived,
  onDeleteTourPackage,
}) {
  const [search, setSearch] = useState("");
  const [updatingPackageId, setUpdatingPackageId] = useState(null);
  const [pendingPackageDeletion, setPendingPackageDeletion] = useState(null);
  const [viewingPackage, setViewingPackage] = useState(null);
  const [viewMode, setViewMode] = useState("list");
  const pendingPackages = packages.filter(
    (tourPackage) => tourPackage.status === "Pending" || tourPackage.pendingChanges,
  );
  const reviewedPackages = packages.filter(
    (tourPackage) => tourPackage.status !== "Pending" && !tourPackage.pendingChanges,
  );
  const matchesSearch = (tourPackage) => {
    const proposedPackage = tourPackage.pendingChanges
      ? { ...tourPackage, ...tourPackage.pendingChanges }
      : tourPackage;
    return `${proposedPackage.name || ""} ${proposedPackage.place || ""} ${tourPackage.createdByName || ""}`
      .toLowerCase()
      .includes(search.toLowerCase());
  };
  const filteredPending = pendingPackages.filter((tourPackage) =>
    matchesSearch(tourPackage),
  );
  const filteredReviewed = reviewedPackages.filter((tourPackage) =>
    matchesSearch(tourPackage),
  );

  async function handleReview(tourPackage, status) {
    setUpdatingPackageId(tourPackage.id);
    try {
      await onReview(tourPackage, status);
    } finally {
      setUpdatingPackageId(null);
    }
  }

  async function handleArchive(tourPackage, archived) {
    setUpdatingPackageId(tourPackage.id);
    try {
      await onSetPackageArchived(tourPackage, archived);
    } finally {
      setUpdatingPackageId(null);
    }
  }

  function renderList(items) {
    return Array.isArray(items) && items.length
      ? items.filter(Boolean).join(", ")
      : "Not provided";
  }

  function isProposedChange(field) {
    const changes = viewingPackage?.pendingChanges;
    const original = viewingPackage?.pendingChangesOriginal;
    return Boolean(
      changes
      && Object.prototype.hasOwnProperty.call(changes, field)
      && JSON.stringify(changes[field]) !== JSON.stringify(original?.[field]),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search packages or operators..."
          aria-label="Search tour packages or operators"
          className="w-full rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm outline-none focus:border-[var(--accent-primary)] sm:max-w-md"
        />
        <div className="flex overflow-hidden rounded-[6px] border border-[var(--border-subtle)]" role="group" aria-label="Choose package view">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-pressed={viewMode === "list"}
            className={`h-10 px-4 text-xs font-semibold ${viewMode === "list" ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-surface)] text-[var(--text-primary)]"}`}
          >
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("map")}
            aria-pressed={viewMode === "map"}
            className={`h-10 border-l border-[var(--border-subtle)] px-4 text-xs font-semibold ${viewMode === "map" ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-surface)] text-[var(--text-primary)]"}`}
          >
            Map
          </button>
        </div>
      </div>
      {viewMode === "map" && (
        <section className="overflow-hidden rounded-[6px] border border-[var(--border-subtle)]">
          {packages.some((tourPackage) => getPackageCoordinates(tourPackage)) ? (
            <MapContainer
              center={[12.8797, 121.774]}
              zoom={6}
              minZoom={5}
              maxBounds={[[4.5, 116], [21.2, 127]]}
              maxBoundsViscosity={1}
              scrollWheelZoom
              className="h-[520px] w-full"
              aria-label="Map of admin tour packages"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <FitAdminTourBounds
                packages={packages.filter((tourPackage) => matchesSearch(tourPackage))}
              />
              {packages.filter((tourPackage) => matchesSearch(tourPackage)).map((tourPackage) => {
                const coordinates = getPackageCoordinates(tourPackage);
                if (!coordinates) return null;
                return (
                  <Marker
                    key={tourPackage.id}
                    position={coordinates}
                    icon={adminTourMarkerIcon}
                  >
                    <Popup>
                      <div className="min-w-48">
                        <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                          {tourPackage.place || "Destination"}
                        </p>
                        <p className="mt-1 font-serif text-lg text-[var(--text-primary)]">
                          {tourPackage.name || "Unnamed package"}
                        </p>
                        <p className="mt-2 text-xs text-[var(--text-muted)]">
                          {tourPackage.status || "Status unavailable"} · {tourPackage.capacity || "—"} guests
                        </p>
                        <button
                          type="button"
                          onClick={() => setViewingPackage(tourPackage)}
                          className="mt-3 h-9 w-full rounded-[6px] bg-[var(--accent-primary)] text-xs font-semibold text-white"
                        >
                          View details
                        </button>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          ) : (
            <div className="flex h-[420px] items-center justify-center px-6 text-center">
              <div>
                <p className="font-serif text-2xl">No mapped packages</p>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Packages do not include saved map coordinates.
                </p>
              </div>
            </div>
          )}
        </section>
      )}
      {viewMode === "list" && (
        <>
      <Panel title={`Pending packages (${pendingPackages.length})`}>
        {filteredPending.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {filteredPending.map((tourPackage) => {
              const hasPendingChanges = Boolean(tourPackage.pendingChanges);
              const proposedPackage = hasPendingChanges
                ? { ...tourPackage, ...tourPackage.pendingChanges }
                : tourPackage;
              return (
              <article key={tourPackage.id} className="space-y-4 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row">
                  <div>
                    <h3 className="font-semibold">
                      {proposedPackage.name || "Unnamed package"}
                    </h3>
                    <p className="mt-1 text-sm text-[#718078]">
                      {proposedPackage.place || "Location not specified"} · Submitted by{" "}
                      {tourPackage.createdByName || "Operator"}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#a87526]">
                    {hasPendingChanges ? "Changes pending review" : "Pending review"}
                  </span>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Category</dt>
                    <dd className="mt-1">{proposedPackage.category || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Date and duration</dt>
                    <dd className="mt-1">
                      {proposedPackage.date || "Date not set"} · {proposedPackage.days || "—"} days
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Price</dt>
                    <dd className="mt-1 font-semibold">
                      {peso.format(Number(proposedPackage.adultPrice ?? proposedPackage.price ?? 0))}
                    </dd>
                  </div>
                  <div className="sm:col-span-3">
                    <dt className="text-xs font-semibold text-[#879289]">Itinerary</dt>
                    <dd className="mt-1 leading-6">
                      {proposedPackage.itineraries?.length
                        ? proposedPackage.itineraries
                            .map((stop) => stop.landmark)
                            .filter(Boolean)
                            .join(" · ")
                        : "No itinerary stops provided"}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setViewingPackage({
                        ...proposedPackage,
                        pendingChanges: tourPackage.pendingChanges,
                        pendingChangesOriginal: tourPackage,
                      })
                    }
                    className="rounded-lg border border-[#dfe7df] px-4 py-2.5 text-xs font-semibold text-[#315b47]"
                  >
                    View details
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(tourPackage, "Rejected")}
                    disabled={updatingPackageId === tourPackage.id}
                    className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                  >
                    {hasPendingChanges ? "Reject changes" : "Reject"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(tourPackage, "Active")}
                    disabled={updatingPackageId === tourPackage.id}
                    className="rounded-lg bg-[#315b47] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {updatingPackageId === tourPackage.id
                      ? "Saving..."
                      : hasPendingChanges
                        ? "Approve changes"
                        : "Approve and publish"}
                  </button>
                </div>
              </article>
              );
            })}
          </div>
        ) : (
          <Empty
            message={
              pendingPackages.length
                ? "No pending packages match your search."
                : "There are no packages awaiting review."
            }
          />
        )}
      </Panel>

      <Panel title="Reviewed packages">
        {filteredReviewed.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {filteredReviewed.map((tourPackage) => (
              <div
                key={tourPackage.id}
                className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-semibold">
                    {tourPackage.name || "Unnamed package"}
                  </p>
                  <p className="mt-1 text-sm text-[#718078]">
                    {tourPackage.place || "Location not specified"} ·{" "}
                    {tourPackage.createdByName || "Operator"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={`text-sm font-semibold ${
                      tourPackage.status === "Rejected"
                        ? "text-[#a24a43]"
                        : tourPackage.status === "Archived"
                          ? "text-[#7a8780]"
                          : "text-[#315b47]"
                    }`}
                  >
                    {tourPackage.status === "Rejected"
                      ? "Rejected"
                      : tourPackage.status === "Archived"
                        ? "Archived"
                        : "Published"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewingPackage(tourPackage)}
                    className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47]"
                  >
                    View details
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditTourPackage(tourPackage)}
                    className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                  >
                    Edit package
                  </button>
                  {(["Active", "Archived"].includes(tourPackage.status) || !tourPackage.status) && (
                    <button
                      type="button"
                      onClick={() => handleArchive(tourPackage, tourPackage.status === "Archived" ? false : true)}
                      disabled={updatingPackageId === tourPackage.id}
                      className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                    >
                      {updatingPackageId === tourPackage.id
                        ? "Saving..."
                        : tourPackage.status === "Archived"
                          ? "Restore"
                          : "Archive"}
                    </button>
                  )}
                  {["Active", "Archived"].includes(tourPackage.status) && (
                    <button
                      type="button"
                      onClick={() => setPendingPackageDeletion(tourPackage)}
                      className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43]"
                    >
                      Delete permanently
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty message="Reviewed packages will appear here." />
        )}
      </Panel>
        </>
      )}
      {viewingPackage && (
        <Modal
          title={
            <span className={isProposedChange("name") ? "text-[#23834a]" : ""}>
              {viewingPackage.name || "Tour package details"}
            </span>
          }
          onClose={() => setViewingPackage(null)}
          hideScrollbar
          zIndexClass="z-[70]"
        >
          <div className="mt-5 space-y-6">
            {viewingPackage.pendingChanges && (
              <p className="text-xs text-[#315b47]">
                Green text indicates proposed changes awaiting approval.
              </p>
            )}
            {viewingPackage.image && (
              <img
                src={viewingPackage.image}
                alt={viewingPackage.imageAlt || viewingPackage.name || "Tour package"}
                className="max-h-72 w-full rounded-xl object-cover"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={`text-sm ${isProposedChange("place") || isProposedChange("category") ? "font-semibold text-[#23834a]" : "text-[#718078]"}`}>
                {viewingPackage.place || "Location not specified"} · {viewingPackage.category || "Uncategorized"}
              </p>
              <span className="rounded-full bg-[#edf5ee] px-3 py-1 text-xs font-semibold text-[#315b47]">
                {viewingPackage.status || "Unknown status"}
              </span>
            </div>
            <p className={`whitespace-pre-wrap text-sm leading-6 ${isProposedChange("description") ? "text-[#23834a]" : "text-[#59635b]"}`}>
              {viewingPackage.description || "No description provided."}
            </p>

            <dl className="grid gap-4 rounded-xl bg-white p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-[#879289]">Created by</dt>
                <dd className="mt-1">{viewingPackage.createdByName || viewingPackage.assignedOperatorName || "Operator"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#879289]">Departure and duration</dt>
                <dd className={`mt-1 ${isProposedChange("days") ? "font-semibold text-[#23834a]" : ""}`}>{viewingPackage.date || "Not scheduled"} · {viewingPackage.days || "—"} days</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#879289]">Adult price</dt>
                <dd className={`mt-1 font-semibold ${isProposedChange("adultPrice") || isProposedChange("price") ? "text-[#23834a]" : ""}`}>{peso.format(Number(viewingPackage.adultPrice ?? viewingPackage.price ?? 0))}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#879289]">Child price</dt>
                <dd className={`mt-1 ${isProposedChange("childPrice") ? "font-semibold text-[#23834a]" : ""}`}>{viewingPackage.childPrice == null ? "Not set" : peso.format(Number(viewingPackage.childPrice))}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#879289]">Capacity</dt>
                <dd className={`mt-1 ${isProposedChange("capacity") ? "font-semibold text-[#23834a]" : ""}`}>{viewingPackage.capacity ?? "Not set"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#879289]">Booking deadline</dt>
                <dd className={`mt-1 ${isProposedChange("bookingDeadlineDays") ? "font-semibold text-[#23834a]" : ""}`}>{Number(viewingPackage.bookingDeadlineDays || 0)} day(s) before departure</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-[#879289]">Fees</dt>
                <dd className={`mt-1 ${isProposedChange("fees") ? "font-semibold text-[#23834a]" : ""}`}>
                  {viewingPackage.fees?.length
                    ? viewingPackage.fees.map((fee) => `${fee.name}: ${peso.format(Number(fee.amount || 0))}`).join(" · ")
                    : "No additional fees"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-[#879289]">Discount</dt>
                <dd className={`mt-1 ${isProposedChange("discount") ? "font-semibold text-[#23834a]" : ""}`}>
                  {viewingPackage.discount?.value
                    ? `${viewingPackage.discount.value}${viewingPackage.discount.type === "percent" ? "%" : ` (${peso.format(Number(viewingPackage.discount.value))})`}`
                    : "No discount"}
                </dd>
              </div>
            </dl>

            <section>
              <h3 className="font-semibold">Itinerary</h3>
              {viewingPackage.itineraries?.length ? (
                <ol className="mt-3 space-y-3">
                  {viewingPackage.itineraries.map((stop, index) => (
                    <li key={`${stop.day || "day"}-${stop.landmark || index}-${index}`} className={`rounded-xl border border-[#e3e9e3] bg-white p-4 ${isProposedChange("itineraries") ? "text-[#23834a]" : ""}`}>
                      <p className="text-xs font-semibold text-[#315b47]">Day {stop.day || "—"}</p>
                      <p className="mt-1 font-medium">{stop.landmark || "Activity not specified"}</p>
                      {getItinerarySchedule(stop) && (
                        <p className="mt-1 text-sm text-[#718078]">
                          {getItinerarySchedule(stop)}
                        </p>
                      )}
                      {stop.notes && <p className="mt-2 text-sm leading-5 text-[#59635b]">{stop.notes}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-[#718078]">No itinerary stops provided.</p>
              )}
            </section>

            <div className="grid gap-5 sm:grid-cols-2">
              <section>
                <h3 className="font-semibold text-[#315b47]">Inclusions</h3>
                <p className={`mt-2 text-sm leading-6 ${isProposedChange("inclusions") ? "font-semibold text-[#23834a]" : "text-[#59635b]"}`}>{renderList(viewingPackage.inclusions)}</p>
              </section>
              <section>
                <h3 className="font-semibold text-[#a24a43]">Exclusions</h3>
                <p className={`mt-2 text-sm leading-6 ${isProposedChange("exclusions") ? "font-semibold text-[#23834a]" : "text-[#59635b]"}`}>{renderList(viewingPackage.exclusions)}</p>
              </section>
            </div>

            <section className="space-y-2 text-sm text-[#59635b]">
              <h3 className="font-semibold text-[#20231f]">Rules and cancellation</h3>
              <p className={isProposedChange("rules") ? "text-[#23834a]" : ""}><strong>Age limits:</strong> {viewingPackage.rules?.ageLimit || "Not specified"}</p>
              <p className={isProposedChange("rules") ? "text-[#23834a]" : ""}><strong>What to bring:</strong> {renderList(viewingPackage.rules?.whatToBring)}</p>
              <p className={isProposedChange("cancellationPolicy") || isProposedChange("cancellationRefundPercentage") ? "text-[#23834a]" : ""}><strong>Cancellation policy:</strong> {viewingPackage.cancellationPolicy || "Not specified"}{viewingPackage.cancellationRefundPercentage != null ? ` (${viewingPackage.cancellationRefundPercentage}% refund)` : ""}</p>
              <p className={isProposedChange("meetingPoint") ? "text-[#23834a]" : ""}><strong>Meeting point:</strong> {viewingPackage.meetingPoint?.name || (typeof viewingPackage.meetingPoint === "string" ? viewingPackage.meetingPoint : "") || "Not specified"}{viewingPackage.meetingPoint?.country ? `, ${viewingPackage.meetingPoint.country}` : ""}</p>
            </section>

            {viewingPackage.gallery?.length > 0 && (
              <section>
                <h3 className="font-semibold">Gallery</h3>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {viewingPackage.gallery.map((image, index) => (
                    <img
                      key={`${image.src || image}-${index}`}
                      src={image.src || image}
                      alt={image.alt || `${viewingPackage.name || "Package"} gallery image ${index + 1}`}
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </Modal>
      )}
      {pendingPackageDeletion && (
        <DeleteConfirmModal
          itemName={
            pendingPackageDeletion.name ||
            (pendingPackageDeletion.status === "Active"
              ? "this published package"
              : "this archived package")
          }
          eyebrow={
            pendingPackageDeletion.status === "Active"
              ? "Delete published package"
              : "Delete archived package"
          }
          title="Delete this package and its reviews?"
          message="This permanently removes the package and its customer reviews and reports from Firestore. Booking history will be kept. This cannot be undone."
          actionLabel="Delete permanently"
          onCancel={() => setPendingPackageDeletion(null)}
          onConfirm={async () => {
            const deleted = await onDeleteTourPackage(pendingPackageDeletion);
            if (deleted) setPendingPackageDeletion(null);
          }}
        />
      )}
    </div>
  );
}
