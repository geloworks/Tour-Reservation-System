import { Sales } from "../../components/admin/AdminContent.jsx";

function AdminSalesPage({ bookings, earnings }) {
  return <Sales bookings={bookings} earnings={earnings} />;
}

export default AdminSalesPage;
