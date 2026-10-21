import { useState } from "react";

import { Empty, Modal, Panel } from "./AdminShared.jsx";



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
