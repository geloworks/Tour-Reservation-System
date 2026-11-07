import { useState } from "react";
import { Empty, Modal, Panel, UserForm } from "./AdminShared.jsx";
import {
  getUserDisplayName,
  isOperatorRole,
} from "../../utils/adminUtils.js";

function getApplicationDocumentUrl(document) {
  if (typeof document === "string") return document;
  return document?.url || document?.downloadURL || document?.downloadUrl || "";
}

function getApplicationDocumentName(document) {
  if (typeof document === "object" && document?.name) return document.name;
  return "Open attachment";
}

function getApplicationDocumentType(document) {
  if (typeof document === "object" && document?.type) {
    return String(document.type).toLowerCase();
  }
  const url = getApplicationDocumentUrl(document);
  const dataType = /^data:([^;,]+)/i.exec(url)?.[1];
  if (dataType) return dataType.toLowerCase();
  const name = getApplicationDocumentName(document).toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".doc")) return "application/msword";
  if (name.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (/\.(jpe?g|png|gif|webp|bmp|heic)$/i.test(name)) return "image/*";
  return "";
}

function ApplicationDocumentPreview({ attachment, onClose }) {
  const { label, document } = attachment;
  const url = getApplicationDocumentUrl(document);
  const name = getApplicationDocumentName(document);
  const type = getApplicationDocumentType(document);
  const isImage = type.startsWith("image/") || type === "image/*";
  const isPdf = type === "application/pdf";

  return (
    <Modal title={`${label} preview`} onClose={onClose}>
      <div className="mt-5 space-y-4">
        <div className="flex min-h-72 items-center justify-center overflow-hidden rounded-2xl border border-[#e3e9e3] bg-[#eef3ee] p-3">
          {isImage && url ? (
            <img
              src={url}
              alt={name}
              className="max-h-[65vh] max-w-full rounded-xl object-contain shadow-sm"
            />
          ) : isPdf && url ? (
            <iframe
              src={url}
              title={`${label} - ${name}`}
              className="h-[65vh] w-full rounded-xl bg-white"
            />
          ) : (
            <div className="max-w-md text-center">
              <p className="font-semibold text-[#394d3d]">
                This file type cannot be previewed here.
              </p>
              <p className="mt-2 text-sm leading-6 text-[#686b64]">
                Use the button below to open or download the original attachment.
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm text-[#718078]" title={name}>
            {name}
          </p>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              download={name}
              className="rounded-full bg-[#315b47] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#244936]"
            >
              Open / download file
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
}

function ApplicationAttachment({ label, document, onPreview }) {
  const url = getApplicationDocumentUrl(document);
  const name = getApplicationDocumentName(document);
  const type = getApplicationDocumentType(document);
  const isImage = type.startsWith("image/") || type === "image/*";
  const fileLabel = name.split(".").pop()?.toUpperCase();
  return (
    <div>
      <dt className="text-xs font-semibold text-[#879289]">{label}</dt>
      <dd className="mt-1">
        {url ? (
          <button
            type="button"
            onClick={() => onPreview({ label, document })}
            aria-label={`Preview ${label}: ${name}`}
            title={`Preview ${name}`}
            className="block w-36 overflow-hidden rounded-lg border border-[#dfe7df] bg-white text-left shadow-sm transition hover:border-[#66816c] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
          >
            {isImage ? (
              <img src={url} alt="" className="h-24 w-full bg-[#eef3ee] object-contain" />
            ) : (
              <span className="flex h-24 flex-col items-center justify-center gap-1 bg-[#eef3ee] text-[#315b47]">
                <span aria-hidden="true" className="text-2xl font-semibold">▤</span>
                <span className="text-[10px] font-bold uppercase">{fileLabel}</span>
              </span>
            )}
            <span className="block truncate px-2 py-1.5 text-xs font-medium text-[#315b47]">
              {name}
            </span>
          </button>
        ) : (
          <span className="text-[#a24a43]">Not received</span>
        )}
      </dd>
    </div>
  );
}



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
  const [previewAttachment, setPreviewAttachment] = useState(null);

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
                  <ApplicationAttachment
                    label="Valid ID"
                    document={application.validIdDocument}
                    onPreview={setPreviewAttachment}
                  />
                  <ApplicationAttachment
                    label="Business permit"
                    document={application.businessPermitDocument}
                    onPreview={setPreviewAttachment}
                  />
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
              <article key={application.id} className="space-y-4 p-5">
                <div className="flex flex-col justify-between gap-2 sm:flex-row">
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
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <ApplicationAttachment
                    label="Valid ID"
                    document={application.validIdDocument}
                    onPreview={setPreviewAttachment}
                  />
                  <ApplicationAttachment
                    label="Business permit"
                    document={application.businessPermitDocument}
                    onPreview={setPreviewAttachment}
                  />
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <Empty message="Reviewed applications will appear here." />
        )}
      </Panel>
      {previewAttachment && (
        <ApplicationDocumentPreview
          attachment={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </div>
  );
}
