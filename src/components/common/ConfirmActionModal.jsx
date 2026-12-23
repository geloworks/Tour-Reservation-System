import { createPortal } from "react-dom";

function ConfirmActionModal({
  eyebrow = "Confirm action",
  title,
  message,
  actionLabel = "Confirm",
  isDestructive = false,
  isSubmitting = false,
  onCancel,
  onConfirm,
}) {
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-action-title"
        className="w-full max-w-md rounded-3xl bg-[#fcfaf6] p-7 shadow-2xl"
      >
        <p
          className={`text-xs font-semibold uppercase tracking-[0.2em] ${
            isDestructive ? "text-[#a24a43]" : "text-[#66816c]"
          }`}
        >
          {eyebrow}
        </p>
        <h2 id="confirm-action-title" className="mt-2 text-2xl font-bold">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686d64]">{message}</p>
        <div className="mt-7 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53] disabled:opacity-50"
          >
            Go back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`rounded-full px-5 py-3 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60 ${
              isDestructive
                ? "bg-[#a24a43] hover:bg-[#843c37]"
                : "bg-[#315b47] hover:bg-[#244936]"
            }`}
          >
            {isSubmitting ? "Working..." : actionLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export default ConfirmActionModal;
