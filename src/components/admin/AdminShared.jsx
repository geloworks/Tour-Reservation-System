

import { createPortal } from "react-dom";

export function DeleteConfirmModal({
  itemName,
  message,
  eyebrow = "Archive record",
  title = "Are you sure?",
  actionLabel = "Archive",
  onCancel,
  onConfirm,
}) {
  return createPortal(
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        aria-labelledby="delete-title"
        aria-modal="true"
        className="w-full max-w-sm rounded-3xl bg-[#fcfaf6] p-7 shadow-2xl"
        role="dialog"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a24a43]">
          {eyebrow}
        </p>
        <h2 id="delete-title" className="mt-2 text-2xl font-bold">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686d64]">
          {message || (
            <>
              Are you sure you want to archive <strong>{itemName}</strong>? This
              keeps the record for history without showing it in the active user list.
            </>
          )}
        </p>
        <div className="mt-7 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-full bg-[#a24a43] px-5 py-3 text-sm font-semibold text-white hover:bg-[#843c37]"
          >
            {actionLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export function Modal({
  title,
  onClose,
  children,
  hideScrollbar = false,
  zIndexClass = "z-50",
}) {
  return createPortal(
    <div className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm`}>
      <section
        aria-modal="true"
        className={`max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-[#fcfaf6] p-6 shadow-2xl ${hideScrollbar ? "scrollbar-none [&::-webkit-scrollbar]:hidden" : ""
          }`}
        role="dialog"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-2xl text-[#718078] hover:bg-[#eeece5]"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

function splitUserName(value = "") {
  const [firstName = "", ...lastNameParts] = value.trim().split(/\s+/);
  return { firstName, lastName: lastNameParts.join(" ") };
}

export function UserForm({ editingUser, saveUser, onCancel }) {
  const fallbackName = splitUserName(editingUser?.name || editingUser?.displayName || "");
  return (
    <form onSubmit={saveUser} className="mt-6 grid gap-4 md:grid-cols-2">
      <label className="text-xs font-semibold text-[#59675e]">
        First name
        <input
          name="firstName"
          autoComplete="given-name"
          defaultValue={editingUser?.firstName || fallbackName.firstName}
          required
          className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm"
        />
      </label>
      <label className="text-xs font-semibold text-[#59675e]">
        Last name
        <input
          name="lastName"
          autoComplete="family-name"
          defaultValue={editingUser?.lastName || fallbackName.lastName}
          required
          className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm"
        />
      </label>
      <label className="text-xs font-semibold text-[#59675e]">
        Email
        <input
          name="email"
          defaultValue={editingUser?.email || ""}
          required
          type="email"
          className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm"
        />
      </label>
      <label className="text-xs font-semibold text-[#59675e]">
        Role
        <select
          name="role"
          defaultValue={editingUser?.role || "Customer"}
          className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm"
        >
          <option>Customer</option>
          <option>Admin</option>
          {editingUser?.role &&
            !["Customer", "Admin"].includes(editingUser.role) && (
              <option value={editingUser.role}>{editingUser.role}</option>
            )}
        </select>
      </label>
      <label className="text-xs font-semibold text-[#59675e]">
        Status
        <select
          name="status"
          defaultValue={editingUser?.status || "Active"}
          className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm"
        >
          <option>Active</option>
          <option>Inactive</option>
          <option>Suspended</option>
        </select>
      </label>
      <div className="flex gap-2 md:col-span-2">
        <button
          type="submit"
          className="rounded-lg bg-[#315b47] px-5 py-3 text-sm font-semibold text-white"
        >
          {editingUser ? "Save changes" : "Create profile"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-[#dfe7df] px-5 py-3 text-sm font-semibold text-[#718078]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function Panel({ title, children }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
      <h2 className="border-b border-[#edf0eb] px-5 py-5 text-base font-bold">
        {title}
      </h2>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

export function Empty({ message }) {
  return (
    <p className="rounded-xl border border-dashed border-[#d8e0d8] px-5 py-10 text-center text-sm text-[#7a8780]">
      {message}
    </p>
  );
}
