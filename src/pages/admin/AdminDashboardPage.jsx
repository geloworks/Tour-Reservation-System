import { Dashboard } from "../../components/admin/AdminContent.jsx";

function AdminDashboardPage({ data, earnings }) {
  return (
    <Dashboard
      data={data}
      earnings={earnings}
      activities={data.activities}
    />
  );
}

export default AdminDashboardPage;
