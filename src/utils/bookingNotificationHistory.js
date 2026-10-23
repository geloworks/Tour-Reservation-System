import { arrayUnion, Timestamp } from "firebase/firestore";

export function createBookingNotificationEvent({
  type,
  title,
  message,
  status = "",
}) {
  return {
    eventId: crypto.randomUUID(),
    type,
    title,
    message,
    status,
    createdAt: Timestamp.now(),
  };
}

export function appendBookingNotification(event) {
  return { notificationHistory: arrayUnion(event) };
}

function toDate(value) {
  const date = value?.toDate?.() || new Date(value || 0);
  return Number.isNaN(date.getTime()) ? new Date(0) : date;
}

export function getBookingNotificationHistory(booking) {
  const history = Array.isArray(booking.notificationHistory)
    ? booking.notificationHistory
    : [];
  const events = history
    .filter((event) => event && typeof event === "object")
    .map((event, index) => ({
      ...event,
      eventId: event.eventId || `history-${booking.id}-${index}`,
      createdAt: toDate(event.createdAt),
    }));
  const legacyEvents = [
    ["modification", booking.modificationRequest?.notification],
    ["refund", booking.refundNotification],
    ["departure", booking.departureNotification],
  ];

  legacyEvents.forEach(([type, event]) => {
    if (
      !event?.title
      || !event.message
      || events.some(
        (item) => item.title === event.title && item.message === event.message,
      )
    ) {
      return;
    }
    events.push({
      ...event,
      eventId: `legacy-${type}-${booking.id}`,
      type,
      createdAt: toDate(event.updatedAt || booking.updatedAt || booking.createdAt),
    });
  });

  if (!events.length) {
    const status = String(booking.status || "Pending").toLowerCase();
    const tourName = booking.tourName || "your tour";
    const statusEvents = {
      pending: {
        title: "Booking received",
        message: `Your reservation for ${tourName} is awaiting confirmation.`,
      },
      confirmed: {
        title: "Booking confirmed",
        message: `Your reservation for ${tourName} has been confirmed.`,
      },
      declined: {
        title: "Booking update",
        message: `Your reservation for ${tourName} was declined. Please contact us if you need help.`,
      },
      cancelled: {
        title: "Booking cancelled",
        message: `Your reservation for ${tourName} has been cancelled.`,
      },
      completed: {
        title: "Trip completed",
        message: `Your booking for ${tourName} is marked as completed.`,
      },
    };
    const fallback = statusEvents[status] || {
      title: "Booking update",
      message: `Your reservation for ${tourName} is now ${booking.status}.`,
    };
    events.push({
      ...fallback,
      eventId: `legacy-booking-${booking.id}`,
      type: "booking",
      status: booking.status || "Pending",
      createdAt: toDate(booking.updatedAt || booking.paidAt || booking.createdAt),
    });
  }

  return events;
}
