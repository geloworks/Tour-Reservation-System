import { Users } from "../../components/admin/AdminContent.jsx";

function AdminUserManagementPage({
  data,
  editingUser,
  setEditingUser,
  saveUser,
  archiveUser,
  unarchiveUser,
  showModal,
  setShowModal,
}) {
  return (
    <Users
      users={data.users}
      editingUser={editingUser}
      setEditingUser={setEditingUser}
      saveUser={saveUser}
      archiveUser={archiveUser}
      unarchiveUser={unarchiveUser}
      showModal={showModal}
      setShowModal={setShowModal}
    />
  );
}

export default AdminUserManagementPage;
