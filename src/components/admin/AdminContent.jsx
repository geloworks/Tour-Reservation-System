import { useMemo, useState } from "react";
import { searchWikimediaImages } from "../../services/media/wikimedia.js";
import { peso } from "../../utils/formatters.js";
export function AdminLoading() {
  return (
    <div className="rounded-2xl border border-[#e3e9e3] bg-white px-6 py-20 text-center text-sm text-[#7a8780]">
      Loading Firebase data…
    </div>
  );
}

export function Dashboard({ data, earnings, activities = [] }) {
  const cards = [
    ["Revenue", peso.format(earnings)],
    ["Tours", data.tours.length],
    ["Bookings", data.bookings.length],
    ["Users", data.users.length],
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <article
            key={label}
            className="rounded-2xl border border-[#e3e9e3] bg-white p-5 shadow-sm"
          >
            <p className="text-xs text-[#7b8980]">{label}</p>
            <p className="mt-4 text-2xl font-bold">{value}</p>
          </article>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
        <div className="border-b border-[#edf0eb] p-6">
          <h2 className="text-base font-semibold">Recent activity</h2>
          <p className="mt-1 text-sm text-[#7b8980]">
            The latest activity recorded across customers and administrators.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-162.5 text-left text-sm">
            <thead>
              <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
                <th className="px-6 py-3">User</th>
                <th className="px-6 py-3">Activity</th>
                <th className="px-6 py-3">Time</th>
              </tr>
            </thead>
            <tbody>
              {[...activities]
                .sort((first, second) => getTimestamp(second) - getTimestamp(first))
                .slice(0, 10)
                .map((activity) => (
                  <tr key={activity.id} className="border-b border-[#edf0eb]">
                    <td className="px-6 py-4">
                      <p className="font-semibold">{activity.userName || "Unknown user"}</p>
                      <p className="text-xs text-[#879289]">{activity.userEmail}</p>
                    </td>
                    <td className="px-6 py-4">{activity.description}</td>
                    <td className="px-6 py-4 text-[#879289]">
                      {formatActivityDate(activity.createdAt)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!activities.length && (
          <p className="px-6 py-8 text-center text-sm text-[#7a8780]">
            No user activity has been recorded yet.
          </p>
        )}
      </section>
    </div>
  );
}

function getTimestamp(timestamp) {
  return timestamp?.toDate?.()?.getTime() || 0;
}

function formatActivityDate(timestamp) {
  const date = timestamp?.toDate?.();
  return date
    ? date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
    : "Just now";
}

export function Tours({
  tours,
  packages,
  onReviewPackage,
  editingTour,
  setEditingTour,
  saveTour,
  deleteTour,
  showModal,
  setShowModal,
  reviews,
  reviewReports,
  onSetReviewVisibility,
  onDeleteReview,
  onResolveReviewReport,
}) {
  const fields = [
    "name",
    "place",
    "category",
    "image",
  ];
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const filteredTours = tours.filter((tour) =>
    `${tour.name} ${tour.place} ${tour.category}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search tours..."
          className="rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c]"
        />
        <button
          type="button"
          onClick={() => {
            setEditingTour(null);
            setShowModal(true);
          }}
          className="rounded-xl bg-[#315b47] px-5 py-3 text-sm font-semibold text-white hover:bg-[#244936]"
        >
          Add Tour
        </button>
      </div>
      <Panel title="Tour records">
        <table className="w-full min-w-150 text-left text-sm">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
              <th className="px-5 py-3">Tour</th>
              <th className="px-5 py-3">Place</th>
              <th className="px-5 py-3">Category</th>
              <th className="px-5 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredTours.map((tour) => (
              <tr key={tour.id} className="border-b border-[#edf0eb]">
                <td className="px-5 py-4 font-semibold">
                  {tour.name || "Unnamed tour"}
                </td>
                <td className="px-5 py-4 text-[#718078]">
                  {tour.place || "—"}
                </td>
                <td className="px-5 py-4">{tour.category || "—"}</td>
                <td className="px-5 py-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTour(tour);
                        setShowModal(true);
                      }}
                      className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(tour)}
                      className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43]"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filteredTours.length && <Empty message="No matching tours found." />}
      </Panel>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Operator tour packages</h2>
        <TourPackageManagement
          packages={packages}
          onReview={onReviewPackage}
        />
      </section>
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Customer reviews & reports</h2>
          <p className="mt-1 text-sm text-[#7b8980]">
            Moderate customer feedback and review reports for tours.
          </p>
        </div>
        <ReviewModeration
          reviews={reviews}
          reports={reviewReports}
          onSetVisibility={onSetReviewVisibility}
          onDeleteReview={onDeleteReview}
          onResolveReport={onResolveReviewReport}
        />
      </section>
      {showModal && (
        <Modal
          title={editingTour ? "Edit tour" : "Add tour"}
          hideScrollbar
          onClose={() => {
            setShowModal(false);
            setEditingTour(null);
          }}
        >
          {" "}
          <TourForm
            fields={fields}
            editingTour={editingTour}
            saveTour={async (event) => {
              const saved = await saveTour(event);
              if (saved) setShowModal(false);
              return saved;
            }}
            onCancel={() => {
              setShowModal(false);
              setEditingTour(null);
            }}
          />
        </Modal>
      )}
      {pendingDelete && (
        <DeleteConfirmModal
          itemName={pendingDelete.name || "this tour"}
          onCancel={() => setPendingDelete(null)}
          onConfirm={async () => {
            await deleteTour(pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}

export function TourPackageManagement({ packages, onReview }) {
  const [search, setSearch] = useState("");
  const [updatingPackageId, setUpdatingPackageId] = useState(null);
  const pendingPackages = packages.filter(
    (tourPackage) => tourPackage.status === "Pending",
  );
  const reviewedPackages = packages.filter(
    (tourPackage) => tourPackage.status !== "Pending",
  );
  const filteredPending = pendingPackages.filter((tourPackage) =>
    `${tourPackage.name || ""} ${tourPackage.place || ""} ${tourPackage.createdByName || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const filteredReviewed = reviewedPackages.filter((tourPackage) =>
    `${tourPackage.name || ""} ${tourPackage.place || ""} ${tourPackage.createdByName || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  async function handleReview(tourPackage, status) {
    setUpdatingPackageId(tourPackage.id);
    try {
      await onReview(tourPackage, status);
    } finally {
      setUpdatingPackageId(null);
    }
  }

  return (
    <div className="space-y-6">
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search packages or operators..."
        aria-label="Search tour packages or operators"
        className="w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm outline-none focus:border-[#66816c] sm:max-w-md"
      />
      <Panel title={`Pending packages (${pendingPackages.length})`}>
        {filteredPending.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {filteredPending.map((tourPackage) => (
              <article key={tourPackage.id} className="space-y-4 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row">
                  <div>
                    <h3 className="font-semibold">
                      {tourPackage.name || "Unnamed package"}
                    </h3>
                    <p className="mt-1 text-sm text-[#718078]">
                      {tourPackage.place || "Location not specified"} · Created by{" "}
                      {tourPackage.createdByName || "Operator"}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#a87526]">
                    Pending review
                  </span>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Category</dt>
                    <dd className="mt-1">{tourPackage.category || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Date and duration</dt>
                    <dd className="mt-1">
                      {tourPackage.date || "Date not set"} · {tourPackage.days || "—"} days
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#879289]">Price</dt>
                    <dd className="mt-1 font-semibold">
                      {peso.format(Number(tourPackage.price || 0))}
                    </dd>
                  </div>
                  <div className="sm:col-span-3">
                    <dt className="text-xs font-semibold text-[#879289]">Itinerary</dt>
                    <dd className="mt-1 leading-6">
                      {tourPackage.itineraries?.length
                        ? tourPackage.itineraries
                            .map((stop) => stop.landmark)
                            .filter(Boolean)
                            .join(" · ")
                        : "No itinerary stops provided"}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleReview(tourPackage, "Rejected")}
                    disabled={updatingPackageId === tourPackage.id}
                    className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(tourPackage, "Active")}
                    disabled={updatingPackageId === tourPackage.id}
                    className="rounded-lg bg-[#315b47] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {updatingPackageId === tourPackage.id
                      ? "Saving..."
                      : "Approve and publish"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            message={
              pendingPackages.length
                ? "No pending packages match your search."
                : "There are no packages awaiting review."
            }
          />
        )}
      </Panel>

      <Panel title="Reviewed packages">
        {filteredReviewed.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {filteredReviewed.map((tourPackage) => (
              <div
                key={tourPackage.id}
                className="flex flex-col justify-between gap-2 p-5 sm:flex-row"
              >
                <div>
                  <p className="font-semibold">
                    {tourPackage.name || "Unnamed package"}
                  </p>
                  <p className="mt-1 text-sm text-[#718078]">
                    {tourPackage.place || "Location not specified"} ·{" "}
                    {tourPackage.createdByName || "Operator"}
                  </p>
                </div>
                <p
                  className={`text-sm font-semibold ${
                    tourPackage.status === "Rejected"
                      ? "text-[#a24a43]"
                      : "text-[#315b47]"
                  }`}
                >
                  {tourPackage.status === "Rejected"
                    ? "Rejected"
                    : "Published"}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <Empty message="Reviewed packages will appear here." />
        )}
      </Panel>
    </div>
  );
}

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
  const travelerUsers = users.filter((user) => !isOperatorRole(user.role));
  const activeUsers = travelerUsers.filter((user) => user.status !== "Archived");
  const archivedUsers = travelerUsers.filter((user) => user.status === "Archived");
  const filteredUsers = activeUsers.filter((user) =>
    `${user.name || user.displayName} ${user.email} ${user.role} ${user.status}`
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
                  {user.name || user.displayName || "Unnamed user"}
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
                    {user.name || user.displayName || "Unnamed user"}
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
              await saveUser(event);
              setShowModal(false);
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

export function Operators({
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
    `${operator.name || operator.displayName || ""} ${operator.email || ""} ${operator.status || "Active"}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <OperatorApplications
        applications={applications}
        error={applicationsError}
        isLoading={isLoadingApplications}
        updatingUserId={updatingUserId}
        onReview={onReviewApplication}
      />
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
                  {operator.name || operator.displayName || "Unnamed operator"}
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
              await saveUser(event);
              setShowModal(false);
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

function isOperatorRole(role) {
  return ["staff", "tour operator", "tour_operator", "operator"].includes(
    String(role || "").trim().toLowerCase(),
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

function DeleteConfirmModal({ itemName, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        aria-labelledby="delete-title"
        aria-modal="true"
        className="w-full max-w-sm rounded-3xl bg-[#fcfaf6] p-7 shadow-2xl"
        role="dialog"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a24a43]">
          Archive record
        </p>
        <h2 id="delete-title" className="mt-2 text-2xl font-bold">
          Are you sure?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686d64]">
          Are you sure you want to archive <strong>{itemName}</strong>? This
          keeps the record for history without showing it in the active user list.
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
            Archive
          </button>
        </div>
      </section>
    </div>
  );
}

export function ScheduleOversight({ packages, bookings, onSetStatus }) {
  const [updatingPackageId, setUpdatingPackageId] = useState(null);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const bookingCounts = useMemo(() => {
    const counts = new Map();
    bookings.forEach((booking) => {
      const status = String(booking.status || "").toLowerCase();
      if (["cancelled", "declined", "completed"].includes(status)) return;
      const packageId = booking.packageId || booking.tourId;
      if (!packageId) return;
      counts.set(
        packageId,
        (counts.get(packageId) || 0) + Number(booking.guests || 1),
      );
    });
    return counts;
  }, [bookings]);

  const schedules = packages
    .filter(
      (tourPackage) =>
        !tourPackage.status ||
        ["Active", "Cancelled"].includes(tourPackage.status),
    )
    .map((tourPackage) => {
      const booked = bookingCounts.get(tourPackage.id) || 0;
      const capacity = Number(tourPackage.capacity);
      const isFull =
        Number.isInteger(capacity) && capacity > 0 && booked >= capacity;
      return {
        ...tourPackage,
        booked,
        available:
          Number.isInteger(capacity) && capacity > 0
            ? Math.max(capacity - booked, 0)
            : null,
        isFull,
      };
    })
    .sort((first, second) =>
      String(first.date || "").localeCompare(String(second.date || "")),
    );

  const upcoming = schedules.filter(
    (item) =>
      item.status !== "Cancelled" &&
      item.status !== "Rejected" &&
      (!item.date || item.date >= today),
  );
  const full = upcoming.filter((item) => item.isFull);
  const cancelled = schedules.filter((item) => item.status === "Cancelled");

  async function changeStatus(tourPackage, status) {
    setUpdatingPackageId(tourPackage.id);
    try {
      await onSetStatus(tourPackage, status);
    } finally {
      setUpdatingPackageId(null);
    }
  }

  function renderScheduleRows(items, emptyMessage) {
    if (!items.length) return <Empty message={emptyMessage} />;
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-180 text-left text-sm">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
              <th className="px-5 py-3">Package</th>
              <th className="px-5 py-3">Departure</th>
              <th className="px-5 py-3">Bookings</th>
              <th className="px-5 py-3">Capacity</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-[#edf0eb]">
                <td className="px-5 py-4">
                  <p className="font-semibold">{item.name || "Unnamed package"}</p>
                  <p className="mt-1 text-xs text-[#718078]">{item.place || "—"}</p>
                </td>
                <td className="px-5 py-4">{item.date || "Not scheduled"}</td>
                <td className="px-5 py-4">{item.booked} guests</td>
                <td className="px-5 py-4">
                  {item.available === null
                    ? "Not set"
                    : `${item.available} spots left`}
                </td>
                <td className="px-5 py-4">
                  {item.status === "Cancelled"
                    ? "Cancelled"
                    : item.isFull
                      ? "Full"
                      : "Upcoming"}
                </td>
                <td className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() =>
                      changeStatus(
                        item,
                        item.status === "Cancelled" ? "Active" : "Cancelled",
                      )
                    }
                    disabled={updatingPackageId === item.id}
                    className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                  >
                    {updatingPackageId === item.id
                      ? "Saving..."
                      : item.status === "Cancelled"
                        ? "Restore"
                        : "Cancel departure"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Panel title={`Upcoming departures (${upcoming.length})`}>
        {renderScheduleRows(upcoming, "There are no upcoming departures.")}
      </Panel>
      <Panel title={`Full departures (${full.length})`}>
        {renderScheduleRows(full, "No departures have reached their capacity.")}
      </Panel>
      <Panel title={`Cancelled departures (${cancelled.length})`}>
        {renderScheduleRows(cancelled, "There are no cancelled departures.")}
      </Panel>
    </div>
  );
}

export function Bookings({ bookings }) {
  return (
    <Panel title="All bookings">
      <table className="w-full min-w-175 text-left text-sm">
        <thead>
          <tr className="border-b text-[10px] uppercase tracking-wider text-[#9aa69c]">
            <th className="px-5 py-3">Customer</th>
            <th className="px-5 py-3">Tour</th>
            <th className="px-5 py-3">Amount</th>
            <th className="px-5 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((booking) => (
            <tr key={booking.id} className="border-b border-[#edf0eb]">
              <td className="px-5 py-4">
                {booking.customerName ||
                  booking.customerEmail ||
                  booking.userId ||
                  "Unknown"}
              </td>
              <td className="px-5 py-4">
                {booking.tourName || booking.tourId || "Unknown tour"}
              </td>
              <td className="px-5 py-4 font-semibold">
                {peso.format(Number(booking.amount || 0))}
              </td>
              <td className="px-5 py-4">{booking.status || "Pending"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!bookings.length && <Empty message="No bookings found in Firestore." />}
    </Panel>
  );
}

export function CancellationRefundMonitoring({
  bookings,
  updatingBookingId,
  onReject,
  onRefund,
}) {
  const requests = bookings
    .filter(
      (booking) =>
        booking.cancellationStatus === "Requested" ||
        (booking.refundStatus && booking.refundStatus !== "Not issued"),
    )
    .sort((first, second) => getTimestamp(second.cancellationRequestedAt) - getTimestamp(first.cancellationRequestedAt));

  return (
    <Panel title={`Cancellation requests and refunds (${requests.length})`}>
      {requests.length ? (
        <div className="divide-y divide-[#edf0eb]">
          {requests.map((booking) => (
            <article
              key={booking.id}
              className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
            >
              <div>
                <p className="font-semibold">
                  {booking.tourName || "Unnamed trip"} · {booking.customerName || "Customer"}
                </p>
                <p className="mt-1 text-sm text-[#718078]">
                  {booking.customerEmail || "No email"} · {booking.tourDate || "No travel date"} ·{" "}
                  {peso.format(Number(booking.amount || 0))}
                </p>
                <p className="mt-1 text-xs text-[#879289]">
                  Request: {booking.cancellationStatus || "None"} · Refund:{" "}
                  {booking.refundStatus || "Not issued"}
                </p>
              </div>
              {booking.cancellationStatus === "Requested" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onReject(booking)}
                    disabled={updatingBookingId === booking.id}
                    className="rounded-lg bg-[#edf5ee] px-4 py-2.5 text-xs font-semibold text-[#315b47] disabled:opacity-50"
                  >
                    {updatingBookingId === booking.id
                      ? "Saving..."
                      : "Decline request"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRefund(booking)}
                    disabled={updatingBookingId === booking.id}
                    className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43] disabled:opacity-50"
                  >
                    {updatingBookingId === booking.id
                      ? "Processing..."
                      : "Approve & issue full refund"}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Empty message="There are no cancellation requests or pending refunds." />
      )}
    </Panel>
  );
}

export function ReviewModeration({
  reviews,
  reports,
  onSetVisibility,
  onDeleteReview,
  onResolveReport,
}) {
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const reviewById = new Map(reviews.map((review) => [review.id, review]));
  const openReports = reports.filter((report) => report.status !== "Resolved");

  return (
    <div className="space-y-6">
      <Panel title={`Open review reports (${openReports.length})`}>
        {openReports.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {openReports.map((report) => {
              const review = reviewById.get(report.reviewId);
              return (
                <article key={report.id} className="space-y-3 p-5">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row">
                    <p className="font-semibold">
                      Reported by {report.reporterName || "Traveler"}
                    </p>
                    <span className="text-xs text-[#a24a43]">Open</span>
                  </div>
                  <p className="text-sm text-[#718078]">
                    Reason: {report.reason || "No reason provided"}
                  </p>
                  {review ? (
                    <div className="rounded-xl bg-[#f7f8f3] p-4">
                      <p className="text-sm font-semibold">
                        {review.customerName || review.userName || "Traveler"} ·{" "}
                        {review.rating || "—"} / 5 stars
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#59635b]">
                        {review.comment || "No written comment"}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-[#a24a43]">
                      The reported review no longer exists.
                    </p>
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    {review && review.status !== "Hidden" && (
                      <button
                        type="button"
                        onClick={() => onSetVisibility(review, "Hidden")}
                        className="rounded-lg bg-[#fff1ef] px-4 py-2.5 text-xs font-semibold text-[#a24a43]"
                      >
                        Hide review
                      </button>
                    )}
                    {review && (
                      <button
                        type="button"
                        onClick={() => setPendingRemoval(review)}
                        className="rounded-lg border border-[#f0d1cb] px-4 py-2.5 text-xs font-semibold text-[#a24a43]"
                      >
                        Remove review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onResolveReport(report)}
                      className="rounded-lg bg-[#edf5ee] px-4 py-2.5 text-xs font-semibold text-[#315b47]"
                    >
                      Resolve report
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <Empty message="There are no open review reports." />
        )}
      </Panel>
      <Panel title={`All reviews (${reviews.length})`}>
        {reviews.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {reviews.map((review) => (
              <article
                key={review.id}
                className="flex flex-col justify-between gap-4 p-5 sm:flex-row"
              >
                <div>
                  <p className="font-semibold">
                    {review.customerName || review.userName || "Traveler"} ·{" "}
                    {review.rating || "—"} / 5 stars
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#59635b]">
                    {review.comment || "No written comment"}
                  </p>
                  <p className="mt-1 text-xs text-[#879289]">
                    {review.status === "Hidden" ? "Hidden from travelers" : "Visible to travelers"}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSetVisibility(
                        review,
                        review.status === "Hidden" ? "Active" : "Hidden",
                      )
                    }
                    className="rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47]"
                  >
                    {review.status === "Hidden" ? "Restore" : "Hide"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRemoval(review)}
                    className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43]"
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty message="There are no customer reviews." />
        )}
      </Panel>
      {pendingRemoval && (
        <Modal title="Remove review?" onClose={() => setPendingRemoval(null)}>
          <p className="mt-5 text-sm leading-6 text-[#686d64]">
            This permanently removes the review and resolves its open reports.
            This action cannot be undone.
          </p>
          <div className="mt-7 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setPendingRemoval(null)}
              className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53]"
            >
              Keep review
            </button>
            <button
              type="button"
              disabled={isRemoving}
              onClick={async () => {
                setIsRemoving(true);
                try {
                  const removed = await onDeleteReview(pendingRemoval);
                  if (removed !== false) setPendingRemoval(null);
                } finally {
                  setIsRemoving(false);
                }
              }}
              className="rounded-full bg-[#a24a43] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {isRemoving ? "Removing..." : "Remove permanently"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Messages({ messages }) {
  const sortedMessages = [...messages].sort(
    (first, second) => getTimestamp(second.createdAt) - getTimestamp(first.createdAt),
  );

  return (
    <Panel title={`Contact messages (${messages.length})`}>
      {sortedMessages.length ? (
        <div className="divide-y divide-[#edf0eb]">
          {sortedMessages.map((message) => (
            <article key={message.id} className="space-y-3 px-5 py-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                <div>
                  <h3 className="font-semibold text-[#303630]">
                    {message.name || "Unnamed sender"}
                  </h3>
                  <a
                    href={`mailto:${encodeURIComponent(message.email || "")}`}
                    className="text-sm text-[#315b47] hover:underline"
                  >
                    {message.email || "No email provided"}
                  </a>
                </div>
                <time className="text-xs text-[#879289]">
                  {message.createdAt?.toDate?.().toLocaleString("en-PH", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }) || "Just received"}
                </time>
              </div>
              <p className="whitespace-pre-wrap wrap-break-word text-sm leading-6 text-[#59635b]">
                {message.message}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <Empty message="No contact messages have been received yet." />
      )}
    </Panel>
  );
}

export function Sales({ bookings }) {
  const [period, setPeriod] = useState("month");
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const { start, end, buckets } = useMemo(() => {
    const selected = new Date(`${selectedDate}T00:00:00`);
    const rangeStart = new Date(selected);
    let rangeEnd;
    let chartBuckets;

    if (period === "week") {
      const day = rangeStart.getDay();
      rangeStart.setDate(rangeStart.getDate() - (day === 0 ? 6 : day - 1));
      rangeEnd = new Date(rangeStart);
      rangeEnd.setDate(rangeEnd.getDate() + 7);
      chartBuckets = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(rangeStart);
        date.setDate(date.getDate() + index);
        return {
          label: date.toLocaleDateString("en-PH", { weekday: "short" }),
          matches: (bookingDate) => isSameDay(bookingDate, date),
          value: 0,
        };
      });
    } else if (period === "year") {
      rangeStart.setMonth(0, 1);
      rangeEnd = new Date(rangeStart.getFullYear() + 1, 0, 1);
      chartBuckets = Array.from({ length: 12 }, (_, index) => ({
        label: new Date(rangeStart.getFullYear(), index, 1).toLocaleDateString(
          "en-PH",
          { month: "short" },
        ),
        matches: (bookingDate) =>
          bookingDate.getFullYear() === rangeStart.getFullYear() &&
          bookingDate.getMonth() === index,
        value: 0,
      }));
    } else {
      rangeStart.setDate(1);
      rangeEnd = new Date(rangeStart.getFullYear(), rangeStart.getMonth() + 1, 1);
      const daysInMonth = new Date(
        rangeStart.getFullYear(),
        rangeStart.getMonth() + 1,
        0,
      ).getDate();
      chartBuckets = Array.from({ length: daysInMonth }, (_, index) => {
        const date = new Date(rangeStart);
        date.setDate(index + 1);
        return {
          label: String(index + 1),
          matches: (bookingDate) => isSameDay(bookingDate, date),
          value: 0,
        };
      });
    }

    return { start: rangeStart, end: rangeEnd, buckets: chartBuckets };
  }, [period, selectedDate]);

  const sales = useMemo(() => {
    const periodBuckets = buckets.map((bucket) => ({ ...bucket }));
    let total = 0;
    bookings
      .filter((booking) => booking.status === "Confirmed")
      .forEach((booking) => {
        const bookingDate = getBookingDate(booking);
        if (!bookingDate || bookingDate < start || bookingDate >= end) return;
        const amount = Number(booking.amount || 0);
        total += amount;
        const bucket = periodBuckets.find((item) => item.matches(bookingDate));
        if (bucket) bucket.value += amount;
      });
    return { total, buckets: periodBuckets };
  }, [bookings, buckets, start, end]);

  const max = Math.max(...sales.buckets.map((item) => item.value), 1);
  const periodLabel =
    period === "week" ? "Weekly" : period === "year" ? "Yearly" : "Monthly";
  return (
    <section className="rounded-2xl border border-[#e3e9e3] bg-white p-6 shadow-sm">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-xl font-bold">Sales & Earnings</h2>
          <p className="mt-1 text-sm text-[#7a8780]">
            Sales & Earnings generated from confirmed bookings
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-[#718078]">
            View
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="mt-1 block rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm font-normal text-[#303630]"
            >
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-[#718078]">
            Date
            <input
              type={period === "year" ? "number" : "date"}
              min={period === "year" ? "2000" : undefined}
              max={period === "year" ? "2100" : undefined}
              value={
                period === "year"
                  ? selectedDate.slice(0, 4)
                  : selectedDate
              }
              onChange={(event) =>
                setSelectedDate(
                  period === "year"
                    ? `${event.target.value}-01-01`
                    : event.target.value,
                )
              }
              className="mt-1 block w-36 rounded-lg border border-[#dfe7df] bg-white px-3 py-2 text-sm font-normal text-[#303630]"
            />
          </label>
        </div>
      </div>
      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-[#9aa69c]">
        {periodLabel} sales
      </p>
      <p className="mt-6 text-4xl font-bold text-[#315b47]">
        {peso.format(sales.total)}
      </p>
      <div className="mt-10 flex h-48 items-end gap-1 border-b border-[#edf0eb] sm:gap-3">
        {sales.buckets.map((item) => (
          <div
            key={item.label}
            className="flex h-full flex-1 flex-col items-center justify-end gap-2"
          >
            <span className="hidden text-[10px] text-[#8b968e] sm:block">
              {item.value ? peso.format(item.value) : ""}
            </span>
            <div
              className="w-full max-w-12 rounded-t-md bg-[#bcd4bf]"
              style={{
                height: `${Math.max((item.value / max) * 80, item.value ? 8 : 2)}%`,
              }}
            />
            <span className="text-[10px] text-[#8b968e] sm:text-xs">
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function getBookingDate(booking) {
  const date = booking.createdAt?.toDate?.() || new Date(booking.date || "");
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSameDay(first, second) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function Modal({ title, onClose, children, hideScrollbar = false }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        aria-modal="true"
        className={`max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-[#fcfaf6] p-6 shadow-2xl ${
          hideScrollbar ? "scrollbar-none [&::-webkit-scrollbar]:hidden" : ""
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
    </div>
  );
}

function TourForm({ fields, editingTour, saveTour, onCancel }) {
  const [image, setImage] = useState(editingTour?.image || "");
  const [imageUrl, setImageUrl] = useState(
    editingTour?.image?.startsWith("data:") ? "" : editingTour?.image || "",
  );
  const [selectedImageName, setSelectedImageName] = useState("");
  const [imageError, setImageError] = useState("");
  const [imageResults, setImageResults] = useState([]);
  const [isSearchingImages, setIsSearchingImages] = useState(false);
  const [imageSearchError, setImageSearchError] = useState("");
  const [imageSource, setImageSource] = useState(editingTour?.imageSource || "");

  function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageError("");

    if (!file.type.startsWith("image/")) {
      setImageError("Please select a valid image file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      const source = new Image();
      source.onload = () => {
        const maxDimension = 800;
        const scale = Math.min(
          1,
          maxDimension / source.width,
          maxDimension / source.height,
        );
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(source.width * scale));
        canvas.height = Math.max(1, Math.round(source.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          setImageError("Unable to process this image. Please try another file.");
          return;
        }
        context.drawImage(source, 0, 0, canvas.width, canvas.height);

        let quality = 0.7;
        let compressed = canvas.toDataURL("image/jpeg", quality);
        while (compressed.length > 900000 && quality > 0.4) {
          quality -= 0.1;
          compressed = canvas.toDataURL("image/jpeg", quality);
        }
        if (compressed.length > 900000) {
          setImageError(
            "This image is too large for Firestore. Please choose a smaller image.",
          );
          return;
        }
        setImage(compressed);
        setSelectedImageName(file.name);
      };
      source.onerror = () =>
        setImageError("Failed to load image. Please try another file.");
      source.src = String(loadEvent.target?.result || "");
    };
    reader.onerror = () =>
      setImageError("Failed to read image. Please try another file.");
    reader.readAsDataURL(file);
  }

  return (
    <form
      noValidate
      onSubmit={async (event) => {
        const imageInput = event.currentTarget.elements.namedItem("image");
        imageInput.value = image || imageUrl;
        event.currentTarget.elements.namedItem("imageSource").value = imageSource;
        const saved = await saveTour(event);
        if (saved) {
          setImage("");
          setImageUrl("");
          setSelectedImageName("");
          setImageSource("");
          setImageResults([]);
        }
      }}
      className="mt-6 grid gap-4 md:grid-cols-2"
    >
      {fields.filter((field) => field !== "image").map((field) => (
        <label
          key={field}
          className="block text-xs font-semibold capitalize text-[#59675e]"
        >
          {field}
          <input
            name={field}
            defaultValue={editingTour?.[field] || ""}
            step={field === "price" ? "0.01" : undefined}
            min={field === "price" ? "0" : undefined}
            className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal"
            type={
              field === "price"
                ? "number"
                : field === "date"
                  ? "date"
                  : "text"
            }
          />
        </label>
      ))}
      <label className="block text-xs font-semibold capitalize text-[#59675e] md:col-span-2">
        Tour image
        <button
          type="button"
          onClick={async () => {
            const place = String(
              document.querySelector('input[name="place"]')?.value || "",
            ).trim();
            if (!place) {
              setImageSearchError("Enter the tour place first.");
              return;
            }
            setIsSearchingImages(true);
            setImageSearchError("");
            try {
              const results = await searchWikimediaImages(place);
              setImageResults(results);
              if (!results.length) {
                setImageSearchError("No Wikimedia Commons images were found.");
              }
            } catch (error) {
              console.error("Unable to search Wikimedia Commons:", error);
              setImageSearchError(
                "Unable to search Wikimedia Commons right now. Please try again.",
              );
            } finally {
              setIsSearchingImages(false);
            }
          }}
          disabled={isSearchingImages}
          className="mb-2 rounded-lg bg-[#edf5ee] px-3 py-2 text-xs font-semibold text-[#315b47] disabled:opacity-60"
        >
          {isSearchingImages ? "Searching Wikimedia..." : "Find Wikimedia image"}
        </button>
        <input name="imageSource" type="hidden" value={imageSource} readOnly />
        <input
          value={imageUrl}
          onChange={(event) => {
            setImageUrl(event.target.value);
            setImage("");
            setSelectedImageName("");
            setImageSource("");
          }}
          placeholder="Paste a publicly accessible image URL"
          className="mt-1.5 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 py-2.5 text-sm font-normal"
          type="text"
        />
        <input name="image" type="hidden" value={image || imageUrl} readOnly />
        <span className="mt-1 block text-[11px] font-normal text-[#718078]">
          Choose a file from your computer below, or paste a public image URL.
        </span>
        <label
          htmlFor="tour-image-upload"
          className="mt-3 inline-flex cursor-pointer items-center rounded-lg bg-[#edf5ee] px-4 py-2.5 text-xs font-semibold text-[#315b47] transition hover:bg-[#dfeee1]"
        >
          Choose image file
        </label>
        <input
          id="tour-image-upload"
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="sr-only"
        />
        {selectedImageName && (
          <span className="mt-1 block text-[11px] font-normal text-[#315b47]">
            Uploaded: {selectedImageName}
          </span>
        )}
        {imageError && (
          <span className="mt-1 block text-[11px] font-normal text-[#a24a43]">
            {imageError}
          </span>
        )}
        {imageSearchError && (
          <span className="mt-1 block text-[11px] font-normal text-[#a24a43]">
            {imageSearchError}
          </span>
        )}
        {imageResults.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {imageResults.map((result) => (
              <button
                key={result.imageUrl}
                type="button"
                onClick={() => {
                  setImageUrl(result.imageUrl);
                  setImage("");
                  setSelectedImageName(result.title);
                  setImageSource(result.sourceUrl);
                  setImageResults([]);
                }}
                className="overflow-hidden rounded-lg border border-[#e1e7e1] bg-white text-left hover:border-[#66816c]"
              >
                <img
                  src={result.imageUrl}
                  alt={result.title}
                  loading="lazy"
                  className="h-24 w-full object-cover"
                />
                <span className="block truncate px-2 py-1.5 text-[10px] font-normal text-[#59675e]">
                  {result.title}
                </span>
              </button>
            ))}
          </div>
        )}
        <span className="mt-1 block text-[11px] font-normal text-[#718078]">
          Wikimedia Commons images include a source link when available.
        </span>
      </label>
      <div className="flex gap-2 md:col-span-2">
        <button
          type="submit"
          className="rounded-lg bg-[#315b47] px-5 py-3 text-sm font-semibold text-white"
        >
          {editingTour ? "Save changes" : "Create tour"}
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

function UserForm({ editingUser, saveUser, onCancel }) {
  return (
    <form onSubmit={saveUser} className="mt-6 grid gap-4 md:grid-cols-2">
      <label className="text-xs font-semibold text-[#59675e]">
        Name
        <input
          name="name"
          defaultValue={editingUser?.name || editingUser?.displayName || ""}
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

function Panel({ title, children }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#e3e9e3] bg-white shadow-sm">
      <h2 className="border-b border-[#edf0eb] px-5 py-5 text-base font-bold">
        {title}
      </h2>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

function Empty({ message }) {
  return (
    <p className="rounded-xl border border-dashed border-[#d8e0d8] px-5 py-10 text-center text-sm text-[#7a8780]">
      {message}
    </p>
  );
}
