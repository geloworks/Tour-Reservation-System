export function getAuthActionSettings() {
  return {
    url: `${window.location.origin}/auth/action`,
    handleCodeInApp: true,
  };
}
