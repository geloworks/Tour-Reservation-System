import { Empty, Panel } from "./AdminShared.jsx";
import { getTimestamp } from "../../utils/adminUtils.js";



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
