import { useState } from "react";
import { DeleteConfirmModal, Empty, Modal, Panel, UserForm } from "./AdminShared.jsx";
import {
  getUserDisplayName,
  isOperatorRole,
} from "../../utils/adminUtils.js";
import { auth } from "../../services/firebase/firebase.js";



export function Users({
  users,
  editingUser,
  setEditingUser,
  saveUser,
  archiveUser,
  unarchiveUser,
  showModal,
  setShowModal,
}) {
  const [search, setSearch] = useState("");
  const [pendingArchive, setPendingArchive] = useState(null);
  const currentAdmin = auth.currentUser;
  const travelerUsers = users.filter((user) => {
    const role = String(user.role || "").trim().toLowerCase();
    const isAdminProfile =
      role === "admin" ||
      role === "administrator" ||
      user.id === currentAdmin?.uid ||
      String(user.email || "").toLowerCase() ===
        currentAdmin?.email?.toLowerCase();
    return !isAdminProfile && !isOperatorRole(user.role);
  });
  const activeUsers = travelerUsers.filter((user) => user.status !== "Archived");
  const archivedUsers = travelerUsers.filter((user) => user.status === "Archived");
  const filteredUsers = activeUsers.filter((user) =>
    `${getUserDisplayName(user)} ${user.email} ${user.role} ${user.status}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search users..."
          className="rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
        />
        <button
          type="button"
          onClick={() => {
            setEditingUser(null);
            setShowModal(true);
          }}
          className="rounded-xl bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
        >
          Add User
        </button>
      </div>
      <Panel title="User accounts">
        <table className="w-full min-w-200 text-left text-sm">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Role</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((user) => (
              <tr key={user.id} className="border-b border-[#edf0eb]">
                <td className="px-5 py-4 font-semibold">
                  {getUserDisplayName(user) || "Unnamed user"}
                </td>
                <td className="px-5 py-4 text-[#718078]">
                  {user.email || "No email"}
                </td>
                <td className="px-5 py-4">
                  {user.role || "Customer"}
                </td>
                <td className="px-5 py-4">{user.status || "Active"}</td>
                <td className="px-5 py-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUser(user);
                        setShowModal(true);
                      }}
                      className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingArchive(user)}
                      className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43]"
                    >
                      Archive
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filteredUsers.length && <Empty message="No matching active users found." />}
      </Panel>

      <Panel title="Archived users">
        {archivedUsers.length ? (
          <table className="w-full min-w-200 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Archived</th>
                <th className="px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {archivedUsers.map((user) => (
                <tr key={user.id} className="border-b border-[#edf0eb]">
                  <td className="px-5 py-4 font-semibold">
                    {getUserDisplayName(user) || "Unnamed user"}
                  </td>
                  <td className="px-5 py-4 text-[#718078]">
                    {user.email || "No email"}
                  </td>
                  <td className="px-5 py-4">{user.role || "Customer"}</td>
                  <td className="px-5 py-4 text-[#718078]">
                    {user.archivedAt?.toDate?.().toLocaleDateString("en-PH", {
                      dateStyle: "medium",
                    }) || "Recently archived"}
                  </td>
                  <td className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => unarchiveUser(user)}
                      className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                    >
                      Unarchive
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty message="No archived users yet." />
        )}
      </Panel>

      {showModal && (
        <Modal
          title={editingUser ? "Edit user profile" : "Add user profile"}
          onClose={() => {
            setShowModal(false);
            setEditingUser(null);
          }}
        >
          <UserForm
            editingUser={editingUser}
            saveUser={async (event) => {
              const saved = await saveUser(event);
              if (saved) setShowModal(false);
            }}
            onCancel={() => {
              setShowModal(false);
              setEditingUser(null);
            }}
          />
        </Modal>
      )}
      {pendingArchive && (
        <DeleteConfirmModal
          itemName={pendingArchive.name || pendingArchive.email || "this user"}
          onCancel={() => setPendingArchive(null)}
          onConfirm={async () => {
            const archived = await archiveUser(pendingArchive);
            if (archived) setPendingArchive(null);
          }}
        />
      )}
    </div>
  );
}
