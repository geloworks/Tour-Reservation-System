import { useEffect, useMemo, useState } from "react";
import AdminPackageWizard from "../admin/AdminPackageWizard.jsx";
import { Sales } from "../admin/AdminContent.jsx";
import { Modal } from "../admin/AdminShared.jsx";
import { getNearbyPlaces } from "../../services/places/opentripmap.js";
import { peso } from "../../utils/formatters.js";
import {
  hasValidItineraryTimeRange,
} from "../../utils/itinerary.js";
import { calculatePackageTotal } from "../../utils/packagePricing.js";
import ConfirmActionModal from "../common/ConfirmActionModal.jsx";

function EmptyState({ children }) {
  return (
    <div className="rounded-xl border border-dashed border-[#d8d9cf] px-6 py-12 text-center text-sm text-[#7a7b75]">
      {children}
    </div>
  );
}

function activityDate(value) {
  const date = value?.toDate?.() || (value ? new Date(value) : null);
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function StaffDashboard({ packages, bookings, reviews }) {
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
  const packageNames = new Map(
    packages.map((tourPackage) => [tourPackage.id, tourPackage.name || "Tour package"]),
  );
  const recentActivities = [
    ...bookings.flatMap((booking) => {
      const packageId = booking.packageId || booking.tourId;
      const packageName = packageNames.get(packageId);
      if (!packageName) return [];
      const activities = [];
      const createdAt = activityDate(booking.createdAt);
      if (createdAt) {
        activities.push({
          id: `${booking.id}-booking`,
          date: createdAt,
          customer: booking.customerName || booking.customerEmail || "A customer",
          packageName,
          description: "placed a booking",
        });
      }
      const cancellationDate = activityDate(booking.cancellationRequestedAt);
      if (cancellationDate) {
        activities.push({
          id: `${booking.id}-cancellation`,
          date: cancellationDate,
          customer: booking.customerName || booking.customerEmail || "A customer",
          packageName,
          description: "requested a cancellation",
        });
      }
      const modificationRequest = booking.modificationRequest;
      const modificationDate = activityDate(modificationRequest?.requestedAt);
      if (modificationDate) {
        activities.push({
          id: `${booking.id}-modification`,
          date: modificationDate,
          customer: booking.customerName || booking.customerEmail || "A customer",
          packageName,
          description: "requested a booking modification",
        });
      }
      return activities;
    }),
    ...reviews.flatMap((review) => {
      const packageName = packageNames.get(review.tourId);
      const date = activityDate(review.createdAt);
      if (!packageName || !date || review.status === "Hidden") return [];
      return [{
        id: `${review.id}-review`,
        date,
        customer: review.customerName || review.userName || "A customer",
        packageName,
        description: `left a ${Number(review.rating) || 0}-star review`,
      }];
    }),
  ]
    .sort((first, second) => second.date - first.date)
    .slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <article key={label} className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <p className="text-xs text-[#7b8980]">{label}</p>
            <p className="mt-4 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>
      <section className="overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Recent customer activity</h2>
          <p className="mt-1 text-sm text-[#7a8780]">
            Latest activity on tour packages you manage.
          </p>
        </div>
        {recentActivities.length ? (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recentActivities.map((activity) => (
              <li
                key={activity.id}
                className="flex flex-col justify-between gap-1 px-5 py-4 sm:flex-row sm:items-center"
              >
                <p className="text-sm text-[#424a40]">
                  <span className="font-semibold">{activity.customer}</span>{" "}
                  {activity.description} for{" "}
                  <span className="font-semibold">{activity.packageName}</span>
                </p>
                <time
                  className="shrink-0 text-xs text-[#879289]"
                  dateTime={activity.date.toISOString()}
                >
                  {activity.date.toLocaleString("en-PH", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>
            Customer bookings, requests, and reviews for your packages will appear here.
          </EmptyState>
        )}
      </section>
    </div>
  );
}

function getOperatorRevenueBookings(packages, bookings) {
  const packageIds = new Set(packages.map((tourPackage) => tourPackage.id));
  return bookings.filter((booking) => {
    const packageId = booking.packageId || booking.tourId;
    const bookingStatus = String(booking.status || "").toLowerCase();
    return packageIds.has(packageId)
      && ["confirmed", "completed"].includes(bookingStatus)
      && booking.paymentStatus === "Paid";
  });
}

export function StaffEarningsReports({ packages, bookings }) {
  const confirmedPaidBookings = useMemo(
    () => getOperatorRevenueBookings(packages, bookings),
    [packages, bookings],
  );
  const packageReports = useMemo(() => {
    const packagesById = new Map(
      packages.map((tourPackage) => [tourPackage.id, tourPackage]),
    );
    const reports = new Map();
    confirmedPaidBookings.forEach((booking) => {
      const packageId = booking.packageId || booking.tourId;
      const report = reports.get(packageId) || {
        id: packageId,
        name: packagesById.get(packageId)?.name || booking.tourName || "Tour package",
        bookings: 0,
        travelers: 0,
        revenue: 0,
      };
      report.bookings += 1;
      report.travelers += Number(booking.guests) || 1;
      report.revenue += Number(booking.amount) || 0;
      reports.set(packageId, report);
    });
    return [...reports.values()].sort((first, second) => second.revenue - first.revenue);
  }, [confirmedPaidBookings, packages]);
  const totalRevenue = confirmedPaidBookings.reduce(
    (total, booking) => total + (Number(booking.amount) || 0),
    0,
  );
  const totalTravelers = confirmedPaidBookings.reduce(
    (total, booking) => total + (Number(booking.guests) || 1),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Completed and confirmed revenue", peso.format(totalRevenue)],
          ["Paid bookings", confirmedPaidBookings.length],
          ["Travelers", totalTravelers],
        ].map(([label, value]) => (
          <article
            key={label}
            className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm"
          >
            <p className="text-xs text-[#7b8980]">{label}</p>
            <p className="mt-4 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>

      <Sales
        bookings={confirmedPaidBookings}
        title="Earnings report"
        description="Revenue from your confirmed or completed, paid bookings. Amounts are before platform commissions or payout adjustments."
      />

      <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
        <div className="border-b border-[#edf0eb] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Revenue by tour package</h2>
          <p className="mt-1 text-sm text-[#7a8780]">
            All-time totals for confirmed or completed, paid bookings.
          </p>
        </div>
        {packageReports.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-160 text-left text-sm">
              <thead>
                <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                  <th className="px-5 py-3">Tour package</th>
                  <th className="px-5 py-3">Bookings</th>
                  <th className="px-5 py-3">Travelers</th>
                  <th className="px-5 py-3">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {packageReports.map((report) => (
                  <tr key={report.id} className="border-b border-[#edf0eb] last:border-0">
                    <td className="px-5 py-4 font-semibold">{report.name}</td>
                    <td className="px-5 py-4">{report.bookings}</td>
                    <td className="px-5 py-4">{report.travelers}</td>
                    <td className="px-5 py-4 font-semibold">
                      {peso.format(report.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>
            Confirmed or completed, paid bookings will appear here when available.
          </EmptyState>
        )}
      </section>
    </div>
  );
}

export function StaffDepartures({
  packages,
  bookings,
  onSaveDeparture,
  onSetDepartureStatus,
  onRequestDepartureChange,
}) {
  const [search, setSearch] = useState("");
  const [draftDates, setDraftDates] = useState({});
  const [draftStatuses, setDraftStatuses] = useState({});
  const [savingPackageId, setSavingPackageId] = useState(null);
  const [requestingPackage, setRequestingPackage] = useState(null);
  const [requestReason, setRequestReason] = useState("");
  const [proposedDate, setProposedDate] = useState("");
  const [requestError, setRequestError] = useState("");
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [customerListDeparture, setCustomerListDeparture] = useState(null);
  function getDepartureBookings(packageId, date, includeCompleted = false) {
    const departureDate = String(date || "").slice(0, 10);
    return bookings.filter((booking) => {
      const bookingStatus = String(booking.status || "").toLowerCase();
      const paymentStatus = String(booking.paymentStatus || "").toLowerCase();
      return (booking.packageId || booking.tourId) === packageId
        && String(booking.tourDate || "").slice(0, 10) === departureDate
        && !["cancelled", "declined"].includes(bookingStatus)
        && (includeCompleted || bookingStatus !== "completed")
        && booking.cancellationStatus !== "Approved"
        && !["refunded", "partially refunded"].includes(paymentStatus);
    });
  }
  function getPackageBookings(packageId) {
    return bookings.filter(
      (booking) => booking.packageId === packageId || booking.tourId === packageId,
    );
  }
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
  const activePackages = filteredPackages.filter(
    (tourPackage) => tourPackage.scheduleStatus !== "Completed",
  );
  const completedDepartures = filteredPackages.flatMap((tourPackage) => {
    const history = Array.isArray(tourPackage.completedDepartures)
      ? tourPackage.completedDepartures
      : [];
    const rows = history.map((departure) => ({
      ...departure,
      packageId: tourPackage.id,
      packageName: departure.name || tourPackage.name || "Tour package",
      place: departure.place || tourPackage.place || "",
      isCurrent:
        tourPackage.scheduleStatus === "Completed"
        && String(tourPackage.date || "").slice(0, 10)
        === String(departure.date || "").slice(0, 10),
    }));
    if (
      tourPackage.scheduleStatus === "Completed"
      && !rows.some(
        (departure) =>
          String(departure.date || "").slice(0, 10)
          === String(tourPackage.date || "").slice(0, 10),
      )
    ) {
      rows.push({
        departureId: `current-${tourPackage.id}`,
        packageId: tourPackage.id,
        packageName: tourPackage.name || "Tour package",
        place: tourPackage.place || "",
        date: String(tourPackage.date || "").slice(0, 10),
        isCurrent: true,
      });
    }
    return rows;
  }).sort((first, second) =>
    (activityDate(second.completedAt || second.date)?.getTime() || 0)
    - (activityDate(first.completedAt || first.date)?.getTime() || 0)
    || String(second.date || "").localeCompare(String(first.date || "")),
  );

  async function saveDepartureChanges(
    tourPackage,
    date,
    status,
    hasDateChanged,
    hasStatusChanged,
  ) {
    setSavingPackageId(tourPackage.id);
    try {
      if (hasDateChanged) {
        const saved = await onSaveDeparture(tourPackage, date);
        if (!saved) return;
        setDraftDates((current) => {
          const next = { ...current };
          delete next[tourPackage.id];
          return next;
        });
      }
      if (hasStatusChanged) {
        const saved = await onSetDepartureStatus(tourPackage, status);
        if (!saved) return;
        setDraftStatuses((current) => {
          const next = { ...current };
          delete next[tourPackage.id];
          return next;
        });
      }
    } finally {
      setSavingPackageId(null);
    }
  }

  async function submitDepartureChange(event) {
    event.preventDefault();
    if (!requestingPackage) return;
    const reason = requestReason.trim();
    if (!reason) {
      setRequestError("Explain why this departure needs to change.");
      return;
    }
    if (!proposedDate) {
      setRequestError("Choose a proposed departure date.");
      return;
    }
    if (
      proposedDate === String(requestingPackage.date || "").slice(0, 10)
    ) {
      setRequestError("Choose a date different from the current departure.");
      return;
    }

    setIsSubmittingRequest(true);
    setRequestError("");
    try {
      await onRequestDepartureChange(requestingPackage, {
        type: "reschedule",
        reason,
        proposedDate,
      });
      setRequestingPackage(null);
      setRequestReason("");
      setProposedDate("");
    } catch (error) {
      setRequestError(error.message || "Unable to submit this departure request.");
    } finally {
      setIsSubmittingRequest(false);
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-base font-semibold">Manage departures</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#7a8780]">
            Set a departure date for each package you operate. Completed departures stay in the
            archive below when you schedule a new departure for the same package.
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

      {activePackages.length ? (
        <div className="overflow-x-auto rounded-xl border border-[#e3e9e3] bg-white">
          <table className="w-full min-w-240 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-5 py-3">Package</th>
                <th className="px-5 py-3">Departure date</th>
                <th className="px-5 py-3">Departure status</th>
                <th className="px-5 py-3">Bookings</th>
                <th className="px-5 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {activePackages.map((tourPackage) => {
                const savedDate = String(tourPackage.date || "").slice(0, 10);
                const date = draftDates[tourPackage.id] ?? savedDate;
                const departureBookings = getDepartureBookings(
                  tourPackage.id,
                  savedDate,
                );
                const bookingCount = departureBookings.length;
                const packageBookingCount = getPackageBookings(tourPackage.id).length;
                const hasChanged = date !== savedDate;
                const cancelledDeparture =
                  tourPackage.scheduleStatus === "Cancelled";
                const locked = packageBookingCount > 0 && !cancelledDeparture;
                const unavailable =
                  ["Archived", "Rejected"].includes(tourPackage.status)
                  || (tourPackage.status === "Cancelled" && !cancelledDeparture);
                const saving = savingPackageId === tourPackage.id;
                const currentStatus = ["Scheduled", "Ongoing", "Completed", "Cancelled"].includes(tourPackage.scheduleStatus)
                  ? tourPackage.scheduleStatus
                  : date ? "Scheduled" : "Unscheduled";
                const status = draftStatuses[tourPackage.id] ?? currentStatus;
                const hasStatusChanged = status !== currentStatus;
                const hasChanges = hasChanged || hasStatusChanged;
                const departureChangePending =
                  tourPackage.departureChangeRequest?.status === "Requested";
                const statusLocked = unavailable
                  || !date
                  || currentStatus === "Cancelled"
                  || currentStatus === "Completed"
                  || departureChangePending;
                const hasInvalidChange =
                  (hasChanged && (unavailable || locked))
                  || (hasStatusChanged && statusLocked);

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
                      <select
                        value={status}
                        disabled={statusLocked || saving}
                        onChange={(event) =>
                          setDraftStatuses((current) => ({
                            ...current,
                            [tourPackage.id]: event.target.value,
                          }))
                        }
                        aria-label={`Departure status for ${tourPackage.name || "package"}`}
                        className="rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm font-semibold text-[#315b47] disabled:bg-[#f2f4f1] disabled:text-[#8b958d]"
                      >
                        <option value="Unscheduled" disabled>Unscheduled</option>
                        <option value="Cancelled" disabled>Cancelled</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Ongoing">Ongoing</option>
                        <option value="Completed">Completed</option>
                      </select>
                      {unavailable && (
                        <p className="mt-1 text-[11px] text-[#a24a43]">{tourPackage.status}</p>
                      )}
                      {tourPackage.status === "Cancelled" && !cancelledDeparture && (
                        <p className="mt-1 text-[11px] text-[#a24a43]">
                          Cancellation approved by admin
                        </p>
                      )}
                      {statusLocked && tourPackage.departureChangeRequest?.status === "Requested" && (
                        <p className="mt-1 text-[11px] font-semibold text-[#94621b]">
                          Status locked while admin reviews the request
                        </p>
                      )}
                      {tourPackage.departureChangeRequest?.status === "Requested" && (
                        <p className="mt-1 text-[11px] font-semibold text-[#94621b]">
                          Change request pending admin review
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() =>
                          setCustomerListDeparture({
                            packageId: tourPackage.id,
                            packageName: tourPackage.name || "Tour package",
                            date: savedDate,
                          })
                        }
                        disabled={!bookingCount}
                        className="font-semibold text-[#315b47] underline-offset-2 hover:underline disabled:cursor-default disabled:no-underline disabled:text-[#20231f]"
                        aria-label={`View ${bookingCount} customers booked for ${tourPackage.name || "package"}`}
                      >
                        {bookingCount} {bookingCount === 1 ? "booking" : "bookings"}
                      </button>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!hasChanges || hasInvalidChange || saving}
                          onClick={() =>
                            saveDepartureChanges(
                              tourPackage,
                              date,
                              status,
                              hasChanged,
                              hasStatusChanged,
                            )
                          }
                          className="rounded-lg bg-[#315b47] px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {saving ? "Saving..." : "Save changes"}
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
                        {savedDate && !unavailable && !cancelledDeparture && (
                          <>
                            <button
                              type="button"
                              disabled={saving || departureChangePending}
                              onClick={() => {
                                setRequestReason("");
                                setProposedDate("");
                                setRequestError("");
                                setRequestingPackage(tourPackage);
                              }}
                              className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {tourPackage.departureChangeRequest?.status === "Requested"
                                ? "Request pending"
                                : "Request reschedule"}
                            </button>
                          </>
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
            ? filteredPackages.length
              ? "No active departures to manage. Completed departures are listed below."
              : "No packages match your search."
            : "No assigned or operated packages are available to schedule."}
        </EmptyState>
      )}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-semibold">
            Completed departures ({completedDepartures.length})
          </h3>
          <p className="mt-1 text-sm text-[#7a8780]">
            Completed trips stay archived here when you schedule the package for another departure.
          </p>
        </div>
        {completedDepartures.length ? (
          <div className="overflow-x-auto rounded-xl border border-[#e3e9e3] bg-white">
            <table className="w-full min-w-180 text-left text-sm">
              <thead>
                <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                  <th className="px-5 py-3">Package</th>
                  <th className="px-5 py-3">Departure date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {completedDepartures.map((departure) => {
                  const tourPackage = packages.find(
                    (item) => item.id === departure.packageId,
                  );
                  const saving = savingPackageId === departure.packageId;
                  const nextDate = draftDates[departure.packageId] || "";
                  return (
                    <tr
                      key={`${departure.packageId}-${departure.departureId}`}
                      className="border-b border-[#edf0eb] last:border-0"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold">{departure.packageName}</p>
                        <p className="mt-1 text-xs text-[#718078]">{departure.place || "Location not specified"}</p>
                      </td>
                      <td className="px-5 py-4">{departure.date || "Date unavailable"}</td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-[#e8f2e8] px-3 py-1 text-xs font-semibold text-[#315b47]">
                          Completed
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCustomerListDeparture({
                                packageId: departure.packageId,
                                packageName: departure.packageName,
                                date: departure.date,
                                includeCompleted: true,
                              })
                            }
                            disabled={!getDepartureBookings(
                              departure.packageId,
                              departure.date,
                              true,
                            ).length}
                            className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:cursor-default disabled:opacity-50"
                          >
                            View customers ({getDepartureBookings(
                              departure.packageId,
                              departure.date,
                              true,
                            ).length})
                          </button>
                          {departure.isCurrent && tourPackage && (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="date"
                                min={today}
                                value={nextDate}
                                onChange={(event) =>
                                  setDraftDates((current) => ({
                                    ...current,
                                    [departure.packageId]: event.target.value,
                                  }))
                                }
                                aria-label={`New departure date for ${departure.packageName}`}
                                className="rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm"
                              />
                              <button
                                type="button"
                                disabled={
                                  saving
                                  || !nextDate
                                  || nextDate === departure.date
                                  || ["Archived", "Rejected"].includes(tourPackage.status)
                                }
                                onClick={() =>
                                  saveDepartureChanges(
                                    tourPackage,
                                    nextDate,
                                    null,
                                    true,
                                    false,
                                  )
                                }
                                className="rounded-lg bg-[#315b47] px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {saving ? "Saving..." : "Schedule new departure"}
                              </button>
                            </div>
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
          <EmptyState>No completed departures yet.</EmptyState>
        )}
      </section>
      {customerListDeparture && (
        <Modal
          title={`Customers · ${customerListDeparture.packageName}`}
          onClose={() => setCustomerListDeparture(null)}
        >
          <p className="mt-2 text-sm text-[#718078]">
            Departure date: {customerListDeparture.date || "Date unavailable"}
          </p>
          {getDepartureBookings(
            customerListDeparture.packageId,
            customerListDeparture.date,
            customerListDeparture.includeCompleted,
          ).length ? (
            <div className="mt-5 overflow-x-auto rounded-xl border border-[#e3e9e3] bg-white">
              <table className="w-full min-w-140 text-left text-sm">
                <thead>
                  <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Guests</th>
                    <th className="px-4 py-3">Booking status</th>
                    <th className="px-4 py-3">Payment</th>
                  </tr>
                </thead>
                <tbody>
                  {getDepartureBookings(
                    customerListDeparture.packageId,
                    customerListDeparture.date,
                    customerListDeparture.includeCompleted,
                  ).map((booking) => (
                    <tr key={booking.id} className="border-b border-[#edf0eb] last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{booking.customerName || "Customer"}</p>
                        <p className="mt-1 text-xs text-[#718078]">{booking.customerEmail || "No email"}</p>
                      </td>
                      <td className="px-4 py-3">{booking.guests || 1}</td>
                      <td className="px-4 py-3">{booking.status || "Pending"}</td>
                      <td className="px-4 py-3">{booking.paymentStatus || "Unpaid"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>No active customer bookings for this departure.</EmptyState>
          )}
        </Modal>
      )}
      {requestingPackage && (
        <Modal
          title="Request departure reschedule"
          onClose={() => {
            if (!isSubmittingRequest) setRequestingPackage(null);
          }}
        >
          <form onSubmit={submitDepartureChange} className="mt-5 space-y-4">
            <p className="text-sm text-[#718078]">
              {requestingPackage.name} · Current departure {requestingPackage.date}
            </p>
            <label className="block text-sm font-semibold text-[#394d3d]">
              Proposed new date
              <input
                type="date"
                min={today}
                value={proposedDate}
                onChange={(event) => setProposedDate(event.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal"
              />
            </label>
            <label className="block text-sm font-semibold text-[#394d3d]">
              Reason for the request
              <textarea
                value={requestReason}
                onChange={(event) => setRequestReason(event.target.value)}
                maxLength={1000}
                rows={4}
                required
                placeholder="Tell the admin why this departure needs to be rescheduled."
                className="mt-1.5 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal"
              />
            </label>
            <p className="text-xs leading-5 text-[#718078]">
              The departure and existing bookings remain unchanged unless an admin approves this request.
            </p>
            {requestError && (
              <p role="alert" className="text-sm text-[#a24a43]">{requestError}</p>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isSubmittingRequest}
                onClick={() => setRequestingPackage(null)}
                className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingRequest}
                className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {isSubmittingRequest
                  ? "Submitting..."
                  : "Submit request"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

export function StaffTourPackages({
  view = "packages",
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
      {view === "packages" && <section>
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
                    <td className="px-5 py-4">
                      {tourPackage.pendingChanges
                        ? "Changes pending approval"
                        : tourPackage.status || "Active"}
                    </td>
                    <td className="px-5 py-4">{bookingCounts.get(tourPackage.id) || 0}</td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPackage(tourPackage)}
                          disabled={Boolean(tourPackage.pendingChanges)}
                          title={
                            tourPackage.pendingChanges
                              ? "This package already has changes awaiting admin review."
                              : undefined
                          }
                          className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {tourPackage.pendingChanges ? "Pending approval" : "Edit"}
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
      </section>}

      {view === "packages" && showPackageWizard && (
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
      {view === "packages" && editingPackage && (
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
      {view === "packages" && pendingDeletion && (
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
      {view === "reviews" && <section>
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
      </section>}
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
        startTime: item.startTime || "",
        endTime: item.endTime || "",
        duration: item.duration || "",
        notes: item.notes || "",
      }))
      : [{
        day: "1",
        landmark: "",
        hours: "",
        minutes: "",
        startTime: "",
        endTime: "",
        duration: "",
        notes: "",
      }],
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
    if (itineraries.some((item) => !hasValidItineraryTimeRange(item.startTime, item.endTime))) {
      setError("Enter both a valid start and end time, with the end time after the start time.");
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
          hours: item.startTime && item.endTime ? 0 : Number(item.hours || 0),
          minutes: item.startTime && item.endTime ? 0 : Number(item.minutes || 0),
          startTime: item.startTime,
          endTime: item.endTime,
          duration: item.startTime && item.endTime ? "" : item.duration || "",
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
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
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
                <p className="mt-1 text-xs text-[#7a8780]">Add landmarks and optional start and end times for each stop.</p>
              </div>
              <button type="button" onClick={() => setItineraries((current) => [...current, { landmark: "", hours: "", minutes: "" }])} className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#315b47]">
                Add stop
              </button>
            </div>
            <div className="space-y-3">
              {itineraries.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-[#e3e9e3] bg-white p-3 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,0.7fr)_minmax(8rem,0.7fr)_auto] sm:items-end">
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
                    Start time
                    <input type="time" value={item.startTime} onChange={(event) => updateItinerary(index, "startTime", event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e1e7e1] px-2 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-[11px] font-semibold text-[#59675e]">
                    End time
                    <input type="time" value={item.endTime} onChange={(event) => updateItinerary(index, "endTime", event.target.value)} className="mt-1 block w-full rounded-lg border border-[#e1e7e1] px-2 py-2 text-sm font-normal" />
                  </label>
                  <button type="button" onClick={() => setItineraries((current) => current.filter((_, itemIndex) => itemIndex !== index))} disabled={itineraries.length === 1} aria-label={`Remove stop ${index + 1}`} className="h-9 rounded-lg px-3 text-xs font-semibold text-[#a24a43] hover:bg-[#fff1ef] disabled:opacity-40">Remove</button>
                  {item.duration && !item.startTime && !item.endTime && (
                    <p className="text-[10px] text-[#718078] sm:col-span-4">
                      Previously saved schedule: {item.duration}
                    </p>
                  )}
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

export function StaffBookingHistory({ packages, bookings, user }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [packageFilter, setPackageFilter] = useState("");
  const operatorPackages = packages.filter(
    (tourPackage) =>
      tourPackage.createdBy === user.uid
      || tourPackage.assignedOperatorId === user.uid,
  );
  const packageNames = new Map(
    operatorPackages.map((tourPackage) => [
      tourPackage.id,
      tourPackage.name || "Tour package",
    ]),
  );
  const packageIds = new Set(packageNames.keys());
  const operatorBookings = bookings.filter((booking) =>
    packageIds.has(booking.packageId || booking.tourId),
  );
  const statuses = [...new Set(
    operatorBookings.map((booking) => booking.status || "Pending"),
  )].sort((first, second) => first.localeCompare(second));
  const searchQuery = searchTerm.trim().toLowerCase();
  const filteredBookings = operatorBookings
    .filter((booking) => {
      const packageId = booking.packageId || booking.tourId;
      const searchableText = [
        booking.id,
        booking.customerName,
        booking.customerEmail,
        packageNames.get(packageId),
      ].filter(Boolean).join(" ").toLowerCase();
      return (
        (!searchQuery || searchableText.includes(searchQuery))
        && (!statusFilter || (booking.status || "Pending") === statusFilter)
        && (!packageFilter || packageId === packageFilter)
      );
    })
    .slice()
    .sort((first, second) =>
      (activityDate(second.createdAt)?.getTime() || 0)
      - (activityDate(first.createdAt)?.getTime() || 0),
    );

  return (
    <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
      <div className="border-b border-[#edf0eb] p-5 sm:p-6">
        <h2 className="text-base font-semibold">
          Booking history ({filteredBookings.length})
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="text-xs font-semibold text-[#59675e]">
            Search bookings
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Customer, email, package, or ID"
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Booking status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            >
              <option value="">All statuses</option>
              {statuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Tour package
            <select
              value={packageFilter}
              onChange={(event) => setPackageFilter(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            >
              <option value="">All your packages</option>
              {[...operatorPackages]
                .sort((first, second) =>
                  String(first.name || "").localeCompare(String(second.name || "")),
                )
                .map((tourPackage) => (
                  <option key={tourPackage.id} value={tourPackage.id}>
                    {tourPackage.name || "Tour package"}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </div>
      {filteredBookings.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-240 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Tour package</th>
                <th className="px-5 py-3">Departure</th>
                <th className="px-5 py-3">Guests</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Booked</th>
              </tr>
            </thead>
            <tbody>
              {filteredBookings.map((booking) => {
                const bookedAt = activityDate(booking.createdAt);
                return (
                  <tr key={booking.id} className="border-b border-[#edf0eb] last:border-0">
                    <td className="px-5 py-4">
                      <p className="font-semibold">{booking.customerName || "Customer"}</p>
                      <p className="text-xs text-[#718078]">{booking.customerEmail || "—"}</p>
                    </td>
                    <td className="px-5 py-4">
                      {packageNames.get(booking.packageId || booking.tourId)}
                    </td>
                    <td className="px-5 py-4">{booking.tourDate || "—"}</td>
                    <td className="px-5 py-4">{booking.guests || 1}</td>
                    <td className="px-5 py-4 font-semibold">
                      {peso.format(Number(booking.amount || 0))}
                    </td>
                    <td className="px-5 py-4">{booking.paymentStatus || "Unpaid"}</td>
                    <td className="px-5 py-4">{booking.status || "Pending"}</td>
                    <td className="px-5 py-4">
                      {bookedAt ? bookedAt.toLocaleDateString() : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 py-12 text-center text-sm text-[#7a7b75]">
          {operatorBookings.length
            ? "No bookings match your search or filters."
            : "Bookings for your tour packages will appear here."}
        </p>
      )}
    </section>
  );
}

export function StaffBookingRequests({ bookings, onStatusChange, updatingBookingId }) {
  const [pendingDecline, setPendingDecline] = useState(null);
  const requests = bookings.filter(
    (booking) => String(booking.status || "Pending").toLowerCase() === "pending",
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("");
  const [departureFrom, setDepartureFrom] = useState("");
  const [departureTo, setDepartureTo] = useState("");
  const paymentStatuses = [...new Set(
    requests
      .map((booking) => String(booking.paymentStatus || "").trim())
      .filter(Boolean),
  )].sort((first, second) => first.localeCompare(second));
  const searchQuery = searchTerm.trim().toLowerCase();
  const filteredRequests = requests.filter((booking) => {
    const searchableText = [
      booking.id,
      booking.customerName,
      booking.customerEmail,
      booking.tourName,
      booking.tourId,
      booking.packageId,
    ].filter(Boolean).join(" ").toLowerCase();
    const paymentStatus = String(booking.paymentStatus || "").trim();
    const departureDate = String(booking.tourDate || "").slice(0, 10);

    return (
      (!searchQuery || searchableText.includes(searchQuery))
      && (!paymentStatusFilter || paymentStatus === paymentStatusFilter)
      && (!departureFrom || (departureDate && departureDate >= departureFrom))
      && (!departureTo || (departureDate && departureDate <= departureTo))
    );
  });
  const hasFilters = searchTerm
    || paymentStatusFilter
    || departureFrom
    || departureTo;

  function clearFilters() {
    setSearchTerm("");
    setPaymentStatusFilter("");
    setDepartureFrom("");
    setDepartureTo("");
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
      <div className="border-b border-[#edf0eb] p-5 sm:p-6">
        <h2 className="text-base font-semibold">
          Booking requests ({filteredRequests.length})
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-xs font-semibold text-[#59675e] sm:col-span-2 xl:col-span-1">
            Search requests
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Customer, email, tour, or ID"
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Payment status
            <select
              value={paymentStatusFilter}
              onChange={(event) => setPaymentStatusFilter(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            >
              <option value="">All payment statuses</option>
              {paymentStatuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Departure from
            <input
              type="date"
              value={departureFrom}
              max={departureTo || undefined}
              onChange={(event) => setDepartureFrom(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Departure to
            <input
              type="date"
              value={departureTo}
              min={departureFrom || undefined}
              onChange={(event) => setDepartureTo(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#718078]" aria-live="polite">
            Showing {filteredRequests.length} of {requests.length} pending{" "}
            {requests.length === 1 ? "request" : "requests"}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-[#315b47] underline underline-offset-4"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>
      {filteredRequests.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-225 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-5 py-3">Customer</th><th className="px-5 py-3">Package</th><th className="px-5 py-3">Travel date</th><th className="px-5 py-3">Guests</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Decision</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map((booking) => (
                <tr key={booking.id} className="border-b border-[#edf0eb] last:border-0">
                  <td className="px-5 py-4"><p className="font-semibold">{booking.customerName || "Customer"}</p><p className="text-xs text-[#718078]">{booking.customerEmail}</p></td>
                  <td className="px-5 py-4">{booking.tourName || "Tour package"}</td>
                  <td className="px-5 py-4">{booking.tourDate || "—"}</td>
                  <td className="px-5 py-4">{booking.guests || 1}</td>
                  <td className="px-5 py-4 font-semibold">{peso.format(Number(booking.amount || 0))}</td>
                  <td className="px-5 py-4"><div className="flex gap-2">
                    <button type="button" onClick={() => onStatusChange(booking, "Confirmed")} disabled={updatingBookingId === booking.id} className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50">Approve</button>
                    <button type="button" onClick={() => setPendingDecline(booking)} disabled={updatingBookingId === booking.id} className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-50">Decline</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 py-12 text-center text-sm text-[#7a7b75]">
          {requests.length
            ? "No booking requests match your search or filters."
            : "There are no booking requests waiting for a decision."}
        </p>
      )}
      {pendingDecline && (
        <ConfirmActionModal
          eyebrow="Decline booking"
          title="Decline this booking request?"
          message={`This will decline ${pendingDecline.customerName || "the customer's"} request for ${pendingDecline.tourName || "this tour"}. No payment refund will be issued by this action.`}
          actionLabel="Decline booking"
          isDestructive
          isSubmitting={updatingBookingId === pendingDecline.id}
          onCancel={() => setPendingDecline(null)}
          onConfirm={async () => {
            await onStatusChange(pendingDecline, "Declined");
            setPendingDecline(null);
          }}
        />
      )}
    </section>
  );
}

export function StaffModificationRequests({
  packages,
  bookings,
  onReview,
  updatingBookingId,
}) {
  const requests = bookings
    .filter((booking) => booking.modificationRequest?.status)
    .slice()
    .sort((first, second) => {
      const firstDate =
        first.modificationRequest.requestedAt?.toDate?.()?.getTime() || 0;
      const secondDate =
        second.modificationRequest.requestedAt?.toDate?.()?.getTime() || 0;
      return secondDate - firstDate;
    });

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">
          Booking modification requests ({requests.filter((booking) => booking.modificationRequest.status === "Requested").length})
        </h2>
        <p className="mt-1 text-sm text-[#7a8780]">
          Review requested booking changes. Any balance payment or price
          difference refund is processed through Stripe before the changes apply.
        </p>
      </div>
      {requests.length ? (
        <div className="space-y-3">
          {requests.map((booking) => {
            const request = booking.modificationRequest;
            const changes = request.changes;
            const previous = request.previousValues || booking;
            const tourPackage = packages.find(
              (item) => item.id === (booking.packageId || booking.tourId),
            );
            const requestedGuestCount = Number(changes?.guests);
            const requestedAdults = Number(changes?.adults);
            const requestedChildren = Number(changes?.children || 0);
            const guestCountsChanged = changes?.adults !== undefined
              ? Number(previous.adults) !== requestedAdults
              || Number(previous.children || 0) !== requestedChildren
              : Number(previous.guests || 1) !== requestedGuestCount;
            const revisedAmount = changes && tourPackage
              ? guestCountsChanged
                ? calculatePackageTotal(
                  tourPackage,
                  changes.adults !== undefined
                    ? requestedAdults
                    : requestedGuestCount,
                  changes.adults !== undefined ? requestedChildren : 0,
                )
                : Number(booking.amount || 0)
              : null;
            const paymentDifference = revisedAmount == null
              ? null
              : Math.round(
                (revisedAmount - Number(booking.amount || 0)) * 100,
              ) / 100;
            const isPending = request.status === "Requested";
            const isUpdating = updatingBookingId === booking.id;
            return (
              <article
                key={booking.id}
                className="rounded-xl border border-[#e3e9e3] bg-white p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <p className="font-semibold">
                      {booking.tourName || "Tour package"} ·{" "}
                      {booking.customerName || "Customer"}
                    </p>
                    <p className="mt-1 text-xs text-[#718078]">
                      {booking.customerEmail || "No email"} ·{" "}
                      {booking.tourDate || "No travel date"} ·{" "}
                      {booking.guests || 1}{" "}
                      {(booking.guests || 1) === 1 ? "guest" : "guests"}
                    </p>
                  </div>
                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${isPending
                      ? "bg-[#f5efe1] text-[#8a6838]"
                      : request.status === "Approved"
                        ? "bg-[#e4f1e5] text-[#315b47]"
                        : "bg-[#fff0ec] text-[#a24a43]"
                      }`}
                  >
                    {request.status}
                  </span>
                </div>
                {changes && (
                  <div className="mt-4 grid gap-3 rounded-lg bg-[#edf5ee] p-4 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-[#718078]">Departure date</p>
                      <p className="mt-1 font-medium">
                        {previous.tourDate || "Not set"} → {changes.tourDate || booking.tourDate || "Not set"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#718078]">Guests</p>
                      <p className="mt-1 font-medium">
                        {previous.guests || 1} → {changes.guests || booking.guests || 1}
                        {changes.adults !== undefined
                          ? ` (${changes.adults} adults, ${changes.children || 0} children)`
                          : ""}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-[#718078]">Booking notes</p>
                      <p className="mt-1 whitespace-pre-wrap font-medium">
                        {previous.notes || "No notes"} → {changes.notes || "No notes"}
                      </p>
                    </div>
                  </div>
                )}
                {isPending && paymentDifference !== null && (
                  <p className="mt-3 rounded-lg bg-[#fff5e5] px-4 py-3 text-sm text-[#76541f]">
                    Estimated booking total: {peso.format(revisedAmount)}.
                    {paymentDifference > 0
                      ? ` The customer will pay the remaining ${peso.format(paymentDifference)} before the changes are applied.`
                      : paymentDifference < 0
                        ? ` Stripe will refund ${peso.format(Math.abs(paymentDifference))} before the changes are applied.`
                        : " No price difference."}
                  </p>
                )}
                {request.message && (
                  <p className="mt-4 whitespace-pre-wrap rounded-lg bg-[#f7f8f3] px-4 py-3 text-sm leading-6 text-[#59635b]">
                    <span className="mb-1 block text-xs font-semibold text-[#718078]">
                      Customer&apos;s explanation
                    </span>
                    {request.message}
                  </p>
                )}
                {request.paymentAdjustmentStatus && (
                  <p className="mt-3 rounded-lg bg-[#fff5e5] px-4 py-3 text-sm text-[#76541f]">
                    {request.paymentAdjustmentStatus === "Payment due"
                      ? `Customer payment due: ${peso.format(request.paymentDifference)}`
                      : request.paymentAdjustmentStatus === "Refund processing"
                        ? "Stripe refund is processing."
                        : request.paymentAdjustmentStatus === "Refund failed"
                          ? "Stripe could not process the refund. The original booking details remain unchanged."
                          : request.paymentAdjustmentStatus === "Paid"
                            ? "The remaining balance was paid and the changes were applied."
                            : request.paymentAdjustmentStatus === "Refunded"
                              ? "The refund was processed and the changes were applied."
                              : "No price difference for the approved changes."}
                    {" "}Revised booking total: {peso.format(request.revisedAmount)}.
                  </p>
                )}
                {request.reviewedAt?.toDate && (
                  <p className="mt-3 text-xs text-[#879289]">
                    Reviewed by {request.reviewedByName || "operator"} ·{" "}
                    {request.reviewedAt.toDate().toLocaleString()}
                  </p>
                )}
                {isPending && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => onReview(booking, "Approved")}
                      className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                    >
                      {isUpdating ? "Saving..." : "Approve request"}
                    </button>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => onReview(booking, "Declined")}
                      className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                    >
                      {isUpdating ? "Saving..." : "Decline request"}
                    </button>
                  </div>
                )}
                {!isPending
                  && request.status === "Approved"
                  && request.paymentAdjustmentStatus === "Refund processing" && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => onReview(booking, "Approved")}
                      className="mt-4 rounded-lg border border-[#d9c89f] bg-[#fff9e9] px-3 py-2 text-xs font-semibold text-[#76541f] disabled:opacity-50"
                    >
                      {isUpdating ? "Checking..." : "Retry/check refund"}
                    </button>
                  )}
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState>There are no booking modification requests.</EmptyState>
      )}
    </section>
  );
}
