import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase/firebase.js";
import { processBookingRefund } from "../operatorApplications.js";
import {
  appendBookingNotification,
  createBookingNotificationEvent,
} from "../../utils/bookingNotificationHistory.js";
import { notifySuccess } from "../../utils/notifications.js";

export function createAdminBookingActions({
  setErrorMessage,
  setUpdatingBookingId,
  logAdminActivity,
}) {
  async function declineCancellationRequest(booking) {
    setUpdatingBookingId(booking.id);
    setErrorMessage("");
    try {
      await updateDoc(doc(db, "bookings", booking.id), {
        cancellationStatus: "Rejected",
        cancellationReviewedAt: serverTimestamp(),
        cancellationReviewedBy: auth.currentUser?.uid || "",
        ...appendBookingNotification(createBookingNotificationEvent({
          type: "cancellation",
          title: "Cancellation request declined",
          message: `Your cancellation request for ${booking.tourName || "your tour"} was declined. Your booking and payment have not been changed.`,
          status: "Rejected",
        })),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "cancellation_request_declined",
        `Declined cancellation request for ${booking.tourName || "booking"}`,
      );
      notifySuccess("Cancellation request declined successfully.");
    } catch (error) {
      console.error("Unable to decline cancellation request:", error);
      setErrorMessage("Unable to update cancellation request. Please try again.");
    } finally {
      setUpdatingBookingId(null);
    }
  }

  async function approveCancellationAndRefund(booking) {
    setUpdatingBookingId(booking.id);
    setErrorMessage("");
    try {
      await processBookingRefund(auth.currentUser, booking.id);
      logAdminActivity(
        "booking_refunded",
        `Approved cancellation and processed refund for ${booking.tourName || "booking"}`,
      );
      notifySuccess("Cancellation approved and refund processed successfully.");
    } catch (error) {
      console.error("Unable to approve cancellation and refund:", error);
      setErrorMessage(error.message || "Unable to process refund.");
    } finally {
      setUpdatingBookingId(null);
    }
  }

  return { declineCancellationRequest, approveCancellationAndRefund };
}
