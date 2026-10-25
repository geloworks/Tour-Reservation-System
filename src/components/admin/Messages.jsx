import { useState } from "react";

import { Empty, Panel } from "./AdminShared.jsx";
import { getTimestamp } from "../../utils/adminUtils.js";



export function Messages({ messages }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [receivedFrom, setReceivedFrom] = useState("");
  const [receivedTo, setReceivedTo] = useState("");
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const sortedMessages = [...messages].sort(
    (first, second) => getTimestamp(second.createdAt) - getTimestamp(first.createdAt),
  );
  const filteredMessages = sortedMessages.filter((message) => {
    const matchesSearch =
      !normalizedSearchTerm ||
      [message.name, message.email, message.message]
        .some((value) =>
          String(value || "").toLowerCase().includes(normalizedSearchTerm),
        );
    const timestamp = getTimestamp(message.createdAt);
    const receivedDate = timestamp ? toLocalDateString(new Date(timestamp)) : "";

    return (
      matchesSearch &&
      (!receivedFrom || receivedDate >= receivedFrom) &&
      (!receivedTo || receivedDate <= receivedTo)
    );
  });
  const hasFilters = Boolean(normalizedSearchTerm || receivedFrom || receivedTo);

  function clearFilters() {
    setSearchTerm("");
    setReceivedFrom("");
    setReceivedTo("");
  }

  return (
    <Panel title={`Contact messages (${filteredMessages.length})`}>
      <div className="space-y-3 border-b border-[#edf0eb] px-5 py-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="text-xs font-semibold text-[#59675e] sm:col-span-2 xl:col-span-1">
            Search messages
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Sender, email, or message"
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Received from
            <input
              type="date"
              value={receivedFrom}
              max={receivedTo || undefined}
              onChange={(event) => setReceivedFrom(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
          <label className="text-xs font-semibold text-[#59675e]">
            Received to
            <input
              type="date"
              value={receivedTo}
              min={receivedFrom || undefined}
              onChange={(event) => setReceivedTo(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-[#e1e7e1] bg-white px-3 text-sm font-normal text-[#26352c] outline-none focus:border-[#315b47]"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#718078]">
          <span>
            Showing {filteredMessages.length} of {messages.length} messages
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-semibold text-[#315b47] underline underline-offset-4"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>
      {filteredMessages.length ? (
        <div className="divide-y divide-[#edf0eb]">
          {filteredMessages.map((message) => (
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
        <Empty
          message={
            messages.length
              ? "No messages match your search or date filters."
              : "No contact messages have been received yet."
          }
        />
      )}
    </Panel>
  );
}

function toLocalDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
