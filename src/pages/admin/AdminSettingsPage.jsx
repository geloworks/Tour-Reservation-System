import ProfileSettings from "../../components/common/ProfileSettings.jsx";

function AdminSettingsPage({ user }) {
  return <ProfileSettings user={user} embedded />;
}

export default AdminSettingsPage;
