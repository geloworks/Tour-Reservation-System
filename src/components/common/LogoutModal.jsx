function LogoutModal({ onCancel, onConfirm, isSubmitting = false }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/55 p-4 backdrop-blur-sm">
      <section
        aria-labelledby="logout-title"
        aria-modal="true"
        className="w-full max-w-sm rounded-3xl bg-[#fcfaf6] p-7 shadow-2xl"
        role="dialog"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#66816c]">
          Sign out
        </p>
        <h2
          id="logout-title"
          className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#20231f]"
        >
          Are you sure?
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686d64]">
          Are you sure you want to log out of your account?
        </p>
        <div className="mt-7 flex justify-end gap-3">
          <button
            className="rounded-full border border-[#dedbd2] px-5 py-3 text-sm font-semibold text-[#565a53] transition hover:bg-[#f1efe8] disabled:opacity-60"
            disabled={isSubmitting}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#244936] disabled:cursor-wait disabled:opacity-60"
            disabled={isSubmitting}
            onClick={onConfirm}
            type="button"
          >
            {isSubmitting ? "Logging out…" : "Log out"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default LogoutModal;
