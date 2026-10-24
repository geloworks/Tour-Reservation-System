export function getTimestamp(timestamp) {
  return timestamp?.toDate?.()?.getTime() || 0;
}

export function getUserNameParts(user) {
  const [fallbackFirstName = "", ...fallbackLastNameParts] = String(
    user?.name || user?.displayName || "",
  ).trim().split(/\s+/);
  return {
    firstName: String(user?.firstName || "").trim() || fallbackFirstName,
    lastName:
      String(user?.lastName || "").trim() || fallbackLastNameParts.join(" "),
  };
}

export function getUserDisplayName(user) {
  const { firstName, lastName } = getUserNameParts(user);
  return [firstName, lastName].filter(Boolean).join(" ");
}

export function isOperatorRole(role) {
  return ["staff", "tour operator", "tour_operator", "operator"].includes(
    String(role || "").trim().toLowerCase(),
  );
}
