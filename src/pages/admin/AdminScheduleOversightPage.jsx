import { ScheduleOversight } from "../../components/admin/AdminContent.jsx";

function AdminScheduleOversightPage({ packages, bookings, onSetStatus }) {
  return (
    <ScheduleOversight
      packages={packages}
      bookings={bookings}
      onSetStatus={onSetStatus}
    />
  );
}

export default AdminScheduleOversightPage;
