export function getTimestamp(timestamp) {
  return timestamp?.toDate?.()?.getTime() || 0;
}

export function isOperatorRole(role) {
  return ["staff", "tour operator", "tour_operator", "operator"].includes(
    String(role || "").trim().toLowerCase(),
  );
}
