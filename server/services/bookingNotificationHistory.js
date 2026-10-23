const { randomUUID } = require("node:crypto");

function createBookingNotificationEvent(admin, {
  eventId = randomUUID(),
  type,
  title,
  message,
  status = "",
}) {
  return {
    eventId,
    type,
    title,
    message,
    status,
    createdAt: admin.firestore.Timestamp.now(),
  };
}

function appendBookingNotifications(admin, ...events) {
  return {
    notificationHistory: admin.firestore.FieldValue.arrayUnion(...events),
  };
}

module.exports = {
  appendBookingNotifications,
  createBookingNotificationEvent,
};
