import { useState } from "react";
import { Empty, Modal, Panel, UserForm } from "./AdminShared.jsx";
import {
  getUserDisplayName,
  isOperatorRole,
} from "../../utils/adminUtils.js";



export function Operators({
  view = "operators",
  users,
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
  const [search, setSearch] = useState("");
  const operators = users.filter((user) => isOperatorRole(user.role));
  const filteredOperators = operators.filter((operator) =>
    `${getUserDisplayName(operator)} ${operator.email || ""} ${operator.status || "Active"}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  if (view === "applications") {
    return (
      <OperatorApplications
        applications={applications}
        error={applicationsError}
        isLoading={isLoadingApplications}
        updatingUserId={updatingUserId}
        onReview={onReviewApplication}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold">Operator accounts</h2>
          <p className="mt-1 text-sm text-[#7b8980]">
            {operators.length} {operators.length === 1 ? "operator" : "operators"} total
          </p>
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search operators..."
          aria-label="Search operators"
          className="rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
        />
      </div>
      <Panel title="All operators">
        <table className="w-full min-w-175 text-left text-sm">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredOperators.map((operator) => (
              <tr key={operator.id} className="border-b border-[#edf0eb]">
                <td className="px-5 py-4 font-semibold">
                  {getUserDisplayName(operator) || "Unnamed operator"}
                </td>
                <td className="px-5 py-4 text-[#718078]">
                  {operator.email || "No email"}
                </td>
                <td className="px-5 py-4">{operator.status || "Active"}</td>
                <td className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUser(operator);
                      setShowModal(true);
                    }}
                    className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                  >
                    Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filteredOperators.length && (
          <Empty
            message={
              operators.length
                ? "No matching operators found."
                : "No approved operators yet."
            }
          />
        )}
      </Panel>

      {showModal && (
        <Modal
          title="Edit operator"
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
    </div>
  );
}

export function OperatorApplications({
  applications,
  error,
  isLoading,
  updatingUserId,
  onReview,
}) {
  const pending = applications.filter((item) => item.status === "Pending");
  const reviewed = applications.filter((item) => item.status !== "Pending");

  function formatDate(timestamp) {
    const date = timestamp?.toDate?.() || (timestamp ? new Date(timestamp) : null);
    return date
      && !Number.isNaN(date.getTime())
      ? date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
      : "Recently submitted";
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-xl border border-[#f0d1cb] bg-[#fff7f5] px-4 py-3 text-sm text-[#a24a43]">
          {error}
        </p>
      )}
      <Panel title={`Pending applications (${pending.length})`}>
        {isLoading ? (
          <p className="px-5 py-8 text-sm text-[#7a8780]" role="status">
            Loading operator applications...
          </p>
        ) : pending.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {pending.map((application) => (
              <article key={application.id} className="space-y-4 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row">
                  <div>
                    <h3 className="font-semibold">
                      {application.businessName || "Operator application"}
                    </h3>
                    <p className="mt-1 text-sm text-[#718078]">
                      {application.applicantName || "Traveler"} · {application.email}
                    </p>
                  </div>
                  <time className="text-xs text-[#879289]">
                    Submitted {formatDate(application.submittedAt)}
                  </time>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Contact</dt>
                    <dd className="mt-1">{application.phone || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Operating location</dt>
                    <dd className="mt-1">{application.location || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Experience</dt>
                    <dd className="mt-1">{application.experience || "—"}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold text-[#879289]">Proposed tours</dt>
                    <dd className="mt-1 whitespace-pre-wrap leading-6">
                      {application.description || "—"}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onReview(application, "Rejected")}
                    disabled={updatingUserId === application.userId}
                    className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => onReview(application, "Approved")}
                    disabled={updatingUserId === application.userId}
                    className="rounded-lg bg-[#315b47] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {updatingUserId === application.userId ? "Saving..." : "Approve operator"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty message="There are no pending operator applications." />
        )}
      </Panel>

      <Panel title="Reviewed applications">
        {reviewed.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {reviewed.map((application) => (
              <div key={application.id} className="flex flex-col justify-between gap-2 p-5 sm:flex-row">
                <div>
                  <p className="font-semibold">{application.businessName}</p>
                  <p className="mt-1 text-sm text-[#718078]">
                    {application.applicantName || "Traveler"} · {application.email}
                  </p>
                </div>
                <div className="text-sm sm:text-right">
                  <p className={application.status === "Approved" ? "font-semibold text-[#315b47]" : "font-semibold text-[#a24a43]"}>
                    {application.status}
                  </p>
                  <p className="mt-1 text-xs text-[#879289]">
                    Reviewed {formatDate(application.reviewedAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty message="Reviewed applications will appear here." />
        )}
      </Panel>
    </div>
  );
}
