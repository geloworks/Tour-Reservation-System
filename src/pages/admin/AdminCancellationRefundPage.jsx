import { CancellationRefundMonitoring } from "../../components/admin/AdminContent.jsx";

function AdminCancellationRefundPage({
  bookings,
  updatingBookingId,
  onReject,
  onRefund,
}) {
  return (
    <CancellationRefundMonitoring
      bookings={bookings}
      updatingBookingId={updatingBookingId}
      onReject={onReject}
      onRefund={onRefund}
    />
  );
}

export default AdminCancellationRefundPage;
