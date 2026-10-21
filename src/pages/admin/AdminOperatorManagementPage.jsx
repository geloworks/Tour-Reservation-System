import { Operators } from "../../components/admin/AdminContent.jsx";

function AdminOperatorManagementPage({
  data,
  editingUser,
  setEditingUser,
  saveUser,
  showModal,
  setShowModal,
  applications,
  applicationsError,
  isLoadingApplications,
  updatingUserId,
  onReviewApplication,
}) {
  return (
    <Operators
      users={data.users}
      editingUser={editingUser}
      setEditingUser={setEditingUser}
      saveUser={saveUser}
      showModal={showModal}
      setShowModal={setShowModal}
      applications={applications}
      applicationsError={applicationsError}
      isLoadingApplications={isLoadingApplications}
      updatingUserId={updatingUserId}
      onReviewApplication={onReviewApplication}
    />
  );
}

export default AdminOperatorManagementPage;
