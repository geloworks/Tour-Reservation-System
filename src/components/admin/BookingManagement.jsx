import { useMemo, useState } from "react";

import { peso } from "../../utils/formatters.js";

import { Empty, Modal, Panel } from "./AdminShared.jsx";
import { getTimestamp } from "../../utils/adminUtils.js";
import ConfirmActionModal from "../common/ConfirmActionModal.jsx";



export function ScheduleOversight({ packages, bookings, onSetStatus }) {
  const [updatingPackageId, setUpdatingPackageId] = useState(null);
  const [pendingScheduleCancellation, setPendingScheduleCancellation] = useState(null);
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

  const upcoming = schedules.filter(
    (item) =>
      item.status !== "Cancelled" &&
      item.status !== "Rejected" &&
      (!item.date || item.date >= today),
  );
  const full = upcoming.filter((item) => item.isFull);
  const cancelled = schedules.filter((item) => item.status === "Cancelled");

  async function changeStatus(tourPackage, status) {
    setUpdatingPackageId(tourPackage.id);
    try {
      await onSetStatus(tourPackage, status);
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
              <th className="px-5 py-3">Action</th>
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
                  {item.status === "Cancelled"
                    ? "Cancelled"
                    : item.isFull
                      ? "Full"
                      : "Upcoming"}
                </td>
                <td className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.status === "Cancelled") {
                        changeStatus(item, "Active");
                      } else {
                        setPendingScheduleCancellation(item);
                      }
                    }}
                    disabled={updatingPackageId === item.id}
                    className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                  >
                    {updatingPackageId === item.id
                      ? "Saving..."
                      : item.status === "Cancelled"
                        ? "Restore"
                        : "Cancel departure"}
                  </button>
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
      <Panel title={`Upcoming departures (${upcoming.length})`}>
        {renderScheduleRows(upcoming, "There are no upcoming departures.")}
      </Panel>
      <Panel title={`Full departures (${full.length})`}>
        {renderScheduleRows(full, "No departures have reached their capacity.")}
      </Panel>
      <Panel title={`Cancelled departures (${cancelled.length})`}>
        {renderScheduleRows(cancelled, "There are no cancelled departures.")}
      </Panel>
      {pendingScheduleCancellation && (
        <ConfirmActionModal
          eyebrow="Cancel departure"
          title="Cancel this departure?"
          message={`This will cancel ${pendingScheduleCancellation.name || "this departure"} and send a cancellation notice to customers with active bookings. Booking and payment statuses will not change automatically.`}
          actionLabel="Cancel departure"
          isDestructive
          isSubmitting={updatingPackageId === pendingScheduleCancellation.id}
          onCancel={() => setPendingScheduleCancellation(null)}
          onConfirm={async () => {
            await changeStatus(pendingScheduleCancellation, "Cancelled");
            setPendingScheduleCancellation(null);
          }}
        />
      )}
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
  const [selectedReasonBooking, setSelectedReasonBooking] = useState(null);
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
          {requests.map((booking) => (
            <article
              key={booking.id}
              className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
            >
              <div>
                <p className="font-semibold">
                  {booking.tourName || "Unnamed trip"} · {booking.customerName || "Customer"}
                </p>
                <p className="mt-1 text-sm text-[#718078]">
                  {booking.customerEmail || "No email"} · {booking.tourDate || "No travel date"} ·{" "}
                  {peso.format(Number(booking.amount || 0))}
                </p>
                <p className="mt-1 text-xs text-[#879289]">
                  Request: {booking.cancellationStatus || "None"} · Refund:{" "}
                  {booking.refundStatus || "Not issued"}
                </p>
                {booking.cancellationReason && (
                  <button
                    type="button"
                    onClick={() => setSelectedReasonBooking(booking)}
                    className="mt-3 text-xs font-semibold text-[#315b47] underline underline-offset-2 hover:text-[#244936]"
                  >
                    View reason
                  </button>
                )}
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
                      : `Approve & issue ${Number(booking.cancellationRefundPercentage ?? 100)}% refund`}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Empty message="There are no cancellation requests or pending refunds." />
      )}
      {selectedReasonBooking && (
        <Modal
          title="Cancellation reason"
          onClose={() => setSelectedReasonBooking(null)}
        >
          <div className="mt-5 rounded-xl bg-white px-4 py-4">
            <p className="text-sm font-semibold text-[#20231f]">
              {selectedReasonBooking.tourName || "Unnamed trip"}
            </p>
            <p className="mt-1 text-xs text-[#718078]">
              Requested by {selectedReasonBooking.customerName || "Customer"}
            </p>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[#424a40]">
              {selectedReasonBooking.cancellationReason}
            </p>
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
              ? `This will cancel ${pendingCancellationAction.booking.tourName || "the booking"} and issue a ${Number(pendingCancellationAction.booking.cancellationRefundPercentage ?? 100)}% refund (${peso.format(Number(pendingCancellationAction.booking.amount || 0) * Number(pendingCancellationAction.booking.cancellationRefundPercentage ?? 100) / 100)}). This cannot be undone.`
              : `This will decline the cancellation request for ${pendingCancellationAction.booking.tourName || "this booking"}. The booking remains active.`
          }
          actionLabel={
            pendingCancellationAction.action === "refund"
              ? "Approve & refund"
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
