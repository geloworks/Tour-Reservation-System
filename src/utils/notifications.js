export function notifySuccess(message) {
  window.dispatchEvent(
    new CustomEvent("auth-notification", {
      detail: { message },
    }),
  );
}
