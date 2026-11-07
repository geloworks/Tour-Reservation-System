function getTimeInMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function formatTime(value) {
  const [hours, minutes] = value.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function hasValidItineraryTimeRange(startTime, endTime) {
  if (!startTime && !endTime) return true;
  if (!startTime || !endTime) return false;

  const startMinutes = getTimeInMinutes(startTime);
  const endMinutes = getTimeInMinutes(endTime);
  return startMinutes !== null && endMinutes !== null && endMinutes > startMinutes;
}

export function getItinerarySchedule(stop) {
  if (
    stop.startTime
    && stop.endTime
    && hasValidItineraryTimeRange(stop.startTime, stop.endTime)
  ) {
    return `Starts ${formatTime(stop.startTime)} - Ends ${formatTime(stop.endTime)}`;
  }
  return stop.duration || [
    stop.hours ? `${stop.hours}h` : "",
    stop.minutes ? `${stop.minutes}m` : "",
  ].filter(Boolean).join(" ");
}
