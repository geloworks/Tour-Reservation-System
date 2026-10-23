import { ScheduleOversight } from "../../components/admin/AdminContent.jsx";

function AdminScheduleOversightPage({
  packages,
  bookings,
  onReviewDepartureChange,
}) {
  return (
    <ScheduleOversight
      packages={packages}
      bookings={bookings}
      onReviewDepartureChange={onReviewDepartureChange}
    />
  );
}

export default AdminScheduleOversightPage;
