import { useMemo, useState } from "react";

import { peso } from "../../utils/formatters.js";

import { Empty, Modal, Panel } from "./AdminShared.jsx";
import { getTimestamp } from "../../utils/adminUtils.js";
import ConfirmActionModal from "../common/ConfirmActionModal.jsx";
import { calculateCancellationRefund } from "../../utils/cancellationRefund.js";


function departureStatus(tourPackage) {
  if (tourPackage.status === "Cancelled") return "Cancelled";
  if (["Scheduled", "Ongoing", "Completed"].includes(tourPackage.scheduleStatus)) {
    return tourPackage.scheduleStatus;
  }
  return tourPackage.date ? "Scheduled" : "Unscheduled";
}

export function ScheduleOversight({
  packages,
  bookings,
  onReviewDepartureChange,
}) {
  const [updatingPackageId, setUpdatingPackageId] = useState(null);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const bookingCounts = useMemo(() => {
    const counts = new Map();
    bookings.forEach((booking) => {
      const status = String(booking.status || "").toLowerCase();
      if (["cancelled", "declined", "completed"].includes(status)) return;
      const packageId = booking.packageId || booking.tourId;
      if (!packageId) return;
      counts.set(
        packageId,
        (counts.get(packageId) || 0) + Number(booking.guests || 1),
      );
    });
    return counts;
  }, [bookings]);

  const schedules = packages
    .filter(
      (tourPackage) =>
        !tourPackage.status ||
        ["Active", "Cancelled"].includes(tourPackage.status),
    )
    .map((tourPackage) => {
      const booked = bookingCounts.get(tourPackage.id) || 0;
      const capacity = Number(tourPackage.capacity);
      const isFull =
        Number.isInteger(capacity) && capacity > 0 && booked >= capacity;
      return {
        ...tourPackage,
        booked,
        available:
          Number.isInteger(capacity) && capacity > 0
            ? Math.max(capacity - booked, 0)
            : null,
        isFull,
      };
    })
    .sort((first, second) =>
      String(first.date || "").localeCompare(String(second.date || "")),
    );
  const departureChangeRequests = packages.filter(
    (tourPackage) =>
      tourPackage.departureChangeRequest?.status === "Requested",
  );

  const upcoming = schedules.filter(
    (item) =>
      ["Scheduled", "Unscheduled"].includes(departureStatus(item)) &&
      (!item.date || item.date >= today),
  );
  const ongoing = schedules.filter((item) => departureStatus(item) === "Ongoing");
  const completed = schedules.filter((item) => departureStatus(item) === "Completed");
  const full = upcoming.filter((item) => item.isFull);
  const cancelled = schedules.filter((item) => departureStatus(item) === "Cancelled");

  async function reviewDepartureChange(tourPackage, decision) {
    setUpdatingPackageId(tourPackage.id);
    try {
      await onReviewDepartureChange(tourPackage, decision);
    } finally {
      setUpdatingPackageId(null);
    }
  }

  function renderScheduleRows(items, emptyMessage) {
    if (!items.length) return <Empty message={emptyMessage} />;
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-180 text-left text-sm">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
              <th className="px-5 py-3">Package</th>
              <th className="px-5 py-3">Departure</th>
              <th className="px-5 py-3">Bookings</th>
              <th className="px-5 py-3">Capacity</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-[#edf0eb]">
                <td className="px-5 py-4">
                  <p className="font-semibold">{item.name || "Unnamed package"}</p>
                  <p className="mt-1 text-xs text-[#718078]">{item.place || "—"}</p>
                </td>
                <td className="px-5 py-4">{item.date || "Not scheduled"}</td>
                <td className="px-5 py-4">{item.booked} guests</td>
                <td className="px-5 py-4">
                  {item.available === null
                    ? "Not set"
                    : `${item.available} spots left`}
                </td>
                <td className="px-5 py-4">
                  {departureStatus(item)}
                  {item.isFull && item.status !== "Cancelled" && (
                    <p className="mt-1 text-xs text-[#94621b]">At capacity</p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-[#718078]">
        Operators manage departure statuses. Review operator cancellation and reschedule requests below.
      </p>
      <Panel title={`Operator departure change requests (${departureChangeRequests.length})`}>
        {departureChangeRequests.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {departureChangeRequests.map((tourPackage) => {
              const request = tourPackage.departureChangeRequest;
              const isReschedule = request.type === "reschedule";
              return (
                <article key={tourPackage.id} className="space-y-4 p-5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row">
                    <div>
                      <h3 className="font-semibold">{tourPackage.name || "Unnamed package"}</h3>
                      <p className="mt-1 text-sm text-[#718078]">
                        {tourPackage.place || "—"} · {request.requestedByName || "Tour operator"}
                        {" requested to "}
                        {isReschedule ? "reschedule" : "cancel"} the departure
                      </p>
                    </div>
                    <span className="w-fit rounded-full bg-[#fff4e5] px-3 py-1 text-xs font-semibold text-[#94621b]">
                      Awaiting review
                    </span>
                  </div>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold text-[#879289]">Current departure</dt>
                      <dd className="mt-1">{tourPackage.date || "Not scheduled"}</dd>
                    </div>
                    {isReschedule && (
                      <div>
                        <dt className="text-xs font-semibold text-[#879289]">Proposed new date</dt>
                        <dd className="mt-1 font-semibold text-[#315b47]">
                          {request.proposedDate}
                        </dd>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold text-[#879289]">Operator’s reason</dt>
                      <dd className="mt-1 whitespace-pre-wrap leading-6">{request.reason}</dd>
                    </div>
                  </dl>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => reviewDepartureChange(tourPackage, "Rejected")}
                      disabled={updatingPackageId === tourPackage.id}
                      className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                    >
                      Reject request
                    </button>
                    <button
                      type="button"
                      onClick={() => reviewDepartureChange(tourPackage, "Approved")}
                      disabled={updatingPackageId === tourPackage.id}
                      className="rounded-lg bg-[#315b47] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {updatingPackageId === tourPackage.id
                        ? "Saving..."
                        : isReschedule
                          ? "Approve reschedule"
                          : "Approve cancellation"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty message="There are no operator departure requests awaiting review." />
        )}
      </Panel>
      <Panel title={`Upcoming departures (${upcoming.length})`}>
        {renderScheduleRows(upcoming, "There are no upcoming departures.")}
      </Panel>
      <Panel title={`Full departures (${full.length})`}>
        {renderScheduleRows(full, "No departures have reached their capacity.")}
      </Panel>
      <Panel title={`Ongoing departures (${ongoing.length})`}>
        {renderScheduleRows(ongoing, "There are no ongoing departures.")}
      </Panel>
      <Panel title={`Completed departures (${completed.length})`}>
        {renderScheduleRows(completed, "There are no completed departures.")}
      </Panel>
      <Panel title={`Cancelled departures (${cancelled.length})`}>
        {renderScheduleRows(cancelled, "There are no cancelled departures.")}
      </Panel>
    </div>
  );
}

export function Bookings({ bookings }) {
  return (
    <Panel title="All bookings">
      <table className="w-full min-w-175 text-left text-sm">
        <thead>
          <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
            <th className="px-5 py-3">Customer</th>
            <th className="px-5 py-3">Tour</th>
            <th className="px-5 py-3">Amount</th>
            <th className="px-5 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((booking) => (
            <tr key={booking.id} className="border-b border-[#edf0eb]">
              <td className="px-5 py-4">
                {booking.customerName ||
                  booking.customerEmail ||
                  booking.userId ||
                  "Unknown"}
              </td>
              <td className="px-5 py-4">
                {booking.tourName || booking.tourId || "Unknown tour"}
              </td>
              <td className="px-5 py-4 font-semibold">
                {peso.format(Number(booking.amount || 0))}
              </td>
              <td className="px-5 py-4">{booking.status || "Pending"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!bookings.length && <Empty message="No bookings found in Firestore." />}
    </Panel>
  );
}

export function CancellationRefundMonitoring({
  bookings,
  updatingBookingId,
  onReject,
  onRefund,
}) {
  const [selectedDetailsBooking, setSelectedDetailsBooking] = useState(null);
  const [pendingCancellationAction, setPendingCancellationAction] = useState(null);
  const [isConfirmingCancellation, setIsConfirmingCancellation] = useState(false);
  const requests = bookings
    .filter(
      (booking) =>
        booking.cancellationStatus === "Requested" ||
        (booking.refundStatus && booking.refundStatus !== "Not issued"),
    )
    .sort((first, second) => getTimestamp(second.cancellationRequestedAt) - getTimestamp(first.cancellationRequestedAt));

  return (
    <Panel title={`Cancellation requests and refunds (${requests.length})`}>
      {requests.length ? (
        <div className="divide-y divide-[#edf0eb]">
          {requests.map((booking) => {
            const refund = calculateCancellationRefund(booking);
            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
              >
                <div>
                  <p className="font-semibold">
                    {booking.tourName || "Unnamed trip"} · {booking.customerName || "Customer"}
                  </p>
                  <p className="mt-1 text-sm text-[#718078]">
                    {booking.customerEmail || "No email"} · {booking.tourDate || "No travel date"}
                  </p>
                  <p className="mt-1 text-xs text-[#879289]">
                    Request: {booking.cancellationStatus || "None"} · Refund:{" "}
                    {booking.refundStatus || "Not issued"}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedDetailsBooking(booking)}
                    className="mt-3 text-xs font-semibold text-[#315b47] underline underline-offset-2 hover:text-[#244936]"
                  >
                    View details
                  </button>
                </div>
                {booking.cancellationStatus === "Requested" && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingCancellationAction({ booking, action: "reject" })
                      }
                      disabled={updatingBookingId === booking.id}
                      className="rounded-lg bg-[#edf5ee] px-4 py-2.5 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                    >
                      {updatingBookingId === booking.id
                        ? "Saving..."
                        : "Decline request"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingCancellationAction({ booking, action: "refund" })
                      }
                      disabled={updatingBookingId === booking.id}
                      className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                    >
                      {updatingBookingId === booking.id
                        ? "Processing..."
                        : refund.amount > 0
                          ? `Approve & issue ${refund.percentage}% refund`
                          : "Approve cancellation"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <Empty message="There are no cancellation requests or pending refunds." />
      )}
      {selectedDetailsBooking && (
        <Modal
          title="Cancellation and refund details"
          onClose={() => setSelectedDetailsBooking(null)}
        >
          <div className="mt-5 space-y-5">
            <section className="rounded-xl bg-white p-4">
              <h3 className="text-sm font-semibold text-[#20231f]">Booking</h3>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-[#718078]">Tour</dt>
                  <dd className="mt-1 font-medium">{selectedDetailsBooking.tourName || "Unnamed trip"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Customer</dt>
                  <dd className="mt-1 font-medium">{selectedDetailsBooking.customerName || "Customer"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Email</dt>
                  <dd className="mt-1 font-medium">{selectedDetailsBooking.customerEmail || "No email"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Departure date</dt>
                  <dd className="mt-1 font-medium">{selectedDetailsBooking.tourDate || "No travel date"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Request status</dt>
                  <dd className="mt-1 font-medium">{selectedDetailsBooking.cancellationStatus || "None"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Refund status</dt>
                  <dd className="mt-1 font-medium">{selectedDetailsBooking.refundStatus || "Not issued"}</dd>
                </div>
              </dl>
            </section>
            <section className="rounded-xl bg-white p-4">
              <h3 className="text-sm font-semibold text-[#20231f]">Payment and refund</h3>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-[#718078]">Price paid</dt>
                  <dd className="mt-1 font-medium">{peso.format(Number(selectedDetailsBooking.amount || 0))}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Cancellation policy</dt>
                  <dd className="mt-1 font-medium">
                    {selectedDetailsBooking.cancellationPolicy || "Standard"} · {calculateCancellationRefund(selectedDetailsBooking).percentage}% refund
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Policy refund amount</dt>
                  <dd className="mt-1 font-medium">{peso.format(calculateCancellationRefund(selectedDetailsBooking).amount)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#718078]">Refund actually processed</dt>
                  <dd className="mt-1 font-medium">
                    {selectedDetailsBooking.refundedAmount != null
                      ? peso.format(Number(selectedDetailsBooking.refundedAmount))
                      : "Not processed"}
                  </dd>
                </div>
              </dl>
            </section>
            <section className="rounded-xl bg-white p-4">
              <h3 className="text-sm font-semibold text-[#20231f]">Customer&apos;s reason</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#424a40]">
                {selectedDetailsBooking.cancellationReason || "No reason provided."}
              </p>
            </section>
          </div>
        </Modal>
      )}
      {pendingCancellationAction && (
        <ConfirmActionModal
          eyebrow={
            pendingCancellationAction.action === "refund"
              ? "Cancellation and refund"
              : "Decline cancellation request"
          }
          title={
            pendingCancellationAction.action === "refund"
              ? "Approve cancellation and issue refund?"
              : "Decline this cancellation request?"
          }
          message={
            pendingCancellationAction.action === "refund"
              ? (() => {
                  const refund = calculateCancellationRefund(
                    pendingCancellationAction.booking,
                  );
                  return refund.amount > 0
                    ? `This will cancel ${pendingCancellationAction.booking.tourName || "the booking"} and issue the policy-based ${refund.percentage}% refund (${peso.format(refund.amount)}). This cannot be undone.`
                    : `This will cancel ${pendingCancellationAction.booking.tourName || "the booking"}. The cancellation policy provides no refund. This cannot be undone.`;
                })()
              : `This will decline the cancellation request for ${pendingCancellationAction.booking.tourName || "this booking"}. The booking remains active.`
          }
          actionLabel={
            pendingCancellationAction.action === "refund"
              ? calculateCancellationRefund(pendingCancellationAction.booking).amount > 0
                ? "Approve & refund"
                : "Approve cancellation"
              : "Decline request"
          }
          isDestructive={pendingCancellationAction.action === "refund"}
          isSubmitting={isConfirmingCancellation}
          onCancel={() => setPendingCancellationAction(null)}
          onConfirm={async () => {
            setIsConfirmingCancellation(true);
            try {
              if (pendingCancellationAction.action === "refund") {
                await onRefund(pendingCancellationAction.booking);
              } else {
                await onReject(pendingCancellationAction.booking);
              }
              setPendingCancellationAction(null);
            } finally {
              setIsConfirmingCancellation(false);
            }
          }}
        />
      )}
    </Panel>
  );
}
