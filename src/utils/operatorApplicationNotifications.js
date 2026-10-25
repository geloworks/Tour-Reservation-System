function toDate(value) {
  const date = value?.toDate?.() || new Date(value || 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

export function getOperatorApplicationNotifications(profile) {
  const notifications = profile?.operatorApplicationNotifications;
  if (Array.isArray(notifications) && notifications.length) {
    return notifications.map((notification, index) => ({
      ...notification,
      eventId: notification.eventId
        || `operator-application-${notification.status}-${index}`,
      createdAt: toDate(notification.createdAt),
    }));
  }

  const status = profile?.operatorApplicationStatus;
  if (!["Approved", "Rejected"].includes(status)) return [];

  const createdAt = toDate(profile.operatorApplicationReviewedAt);
  if (createdAt.getTime() === 0) return [];

  return [{
    eventId: `operator-application-${status}-${createdAt.getTime()}`,
    type: "operator_application",
    status,
    title: status === "Approved"
      ? "Operator application approved"
      : "Operator application update",
    message: status === "Approved"
      ? "Your tour operator application was approved. You can now access your operator workspace."
      : "Your tour operator application was not approved.",
    businessName: "",
    createdAt,
  }];
}
