const express = require("express");
const recordPaidBooking = require("../services/recordPaidBooking");
const refundOverCapacityPayment = require("../services/refundOverCapacityPayment");
const { reserveBookingCapacity } = require("../services/bookingCapacity");

function createPaymentRouter({ admin, db, stripe, verifyFirebaseUser }) {
  const router = express.Router();

  router.post(
    "/api/confirm-payment",
    verifyFirebaseUser,
    async (request, response) => {
      const paymentIntentId = request.body?.paymentIntentId;
      if (
        typeof paymentIntentId !== "string"
        || !/^pi_[A-Za-z0-9]+$/.test(paymentIntentId)
      ) {
        return response.status(400).json({ error: "Invalid payment reference." });
      }

      try {
        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        if (paymentIntent.metadata?.userId !== request.firebaseUser.uid) {
          return response.status(403).json({
            error: "This payment does not belong to the signed-in account.",
          });
        }
        await recordPaidBooking({ admin, db, paymentIntent });
        return response.json({ bookingId: paymentIntent.id });
      } catch (error) {
        if (error.code === "BOOKING_CAPACITY_EXCEEDED") {
          try {
            await refundOverCapacityPayment(stripe, {
              id: paymentIntentId,
            });
            return response.status(409).json({
              error: "This tour no longer has enough capacity. Your payment has been refunded.",
            });
          } catch (refundError) {
            console.error("Unable to refund over-capacity payment:", refundError);
            return response.status(500).json({
              error: "The booking could not be confirmed and the payment refund is being retried.",
            });
          }
        }
        console.error("Unable to confirm paid booking:", error);
        return response
          .status(error.code === "INVALID_PAYMENT_BOOKING" ? 400 : 500)
          .json({
            error: error.code === "INVALID_PAYMENT_BOOKING"
              ? "Payment is not confirmed yet. Please refresh your bookings shortly."
              : "Payment succeeded, but the booking could not be saved. Please try again shortly.",
        });
      }
    },
  );

  router.post(
    "/api/create-payment-intent",
    verifyFirebaseUser,
    async (request, response) => {
      try {
        const { tourId, guests, adults, children, notes, draftId } = request.body || {};
        const guestCount = Number(guests);
        const adultCount = Number(adults || 0);
        const childCount = Number(children || 0);
        if (
          typeof tourId !== "string" ||
          !tourId ||
          typeof draftId !== "string" ||
          !/^[\w-]{1,80}$/.test(draftId) ||
          !Number.isInteger(guestCount) ||
          guestCount < 1 ||
          guestCount > 20
        ) {
          return response
            .status(400)
            .json({ error: "Invalid booking details." });
        }

        const tourSnapshot = await db
          .collection("tourPackages")
          .doc(tourId)
          .get();
        if (!tourSnapshot.exists) {
          return response
            .status(404)
            .json({ error: "The selected tour was not found." });
        }
        const tour = tourSnapshot.data();
        if (tour.status && tour.status !== "Active") {
          return response
            .status(409)
            .json({ error: "This tour is not currently available for booking." });
        }
        const departureDate = String(tour.date || "").slice(0, 10);
        if (!departureDate) {
          return response.status(409).json({
            error: "This package does not have a scheduled departure yet.",
          });
        }
        const bookingDeadlineDays = Number(tour.bookingDeadlineDays || 0);
        if (departureDate && bookingDeadlineDays > 0) {
          const deadline = new Date(`${departureDate}T00:00:00.000Z`);
          deadline.setUTCDate(deadline.getUTCDate() - bookingDeadlineDays);
          if (Number.isNaN(deadline.getTime()) || Date.now() >= deadline.getTime()) {
            return response.status(409).json({
              error: "The booking deadline for this departure has passed.",
            });
          }
        }
        const usesAgePricing = Number.isFinite(Number(tour.adultPrice));
        if (
          usesAgePricing
          && (
            !Number.isInteger(adultCount)
            || adultCount < 1
            || !Number.isInteger(childCount)
            || childCount < 0
            || adultCount + childCount !== guestCount
          )
        ) {
          return response.status(400).json({ error: "Invalid traveler counts." });
        }

        let totalAmount;
        if (usesAgePricing) {
          const adultPrice = Number(tour.adultPrice);
          const childPrice = Number.isFinite(Number(tour.childPrice))
            ? Number(tour.childPrice)
            : adultPrice;
          const fees = Array.isArray(tour.fees) ? tour.fees : [];
          const feePerGuest = fees.reduce(
            (total, fee) => total + Number(fee.amount || 0),
            0,
          );
          const subtotal =
            adultPrice * adultCount
            + childPrice * childCount
            + feePerGuest * guestCount;
          const discountValue = Number(tour.discount?.value || 0);
          totalAmount =
            tour.discount?.type === "percent"
              ? subtotal * (1 - Math.min(Math.max(discountValue, 0), 100) / 100)
              : subtotal - discountValue;
        } else {
          const pricePerGuest = Number(tour.price);
          totalAmount = pricePerGuest * guestCount;
        }
        if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
          return response
            .status(400)
            .json({ error: "This tour is not available for payment." });
        }

        const reservationId = `${request.firebaseUser.uid}_${draftId}`;
        const previousReservation = await db
          .collection("bookingReservations")
          .doc(reservationId)
          .get();
        const previousPaymentIntentId =
          previousReservation.data()?.paymentIntentId;
        if (previousPaymentIntentId) {
          const previousPaymentIntent = await stripe.paymentIntents.retrieve(
            previousPaymentIntentId,
          );
          if (
            previousPaymentIntent.status === "succeeded"
            && previousPaymentIntent.client_secret
          ) {
            return response.json({
              clientSecret: previousPaymentIntent.client_secret,
            });
          }
        }

        let reservation;
        try {
          reservation = await reserveBookingCapacity({
            admin,
            db,
            tourId,
            userId: request.firebaseUser.uid,
            draftId,
            guests: guestCount,
          });
        } catch (error) {
          if (
            ["BOOKING_CAPACITY_EXCEEDED", "TOUR_UNAVAILABLE", "TOUR_NOT_FOUND"]
              .includes(error.code)
          ) {
            return response.status(
              error.code === "TOUR_NOT_FOUND" ? 404 : 409,
            ).json({ error: error.message });
          }
          throw error;
        }

        const paymentIntent = await stripe.paymentIntents.create(
          {
            amount: Math.round(Math.max(0, totalAmount) * 100),
            currency: "php",
            automatic_payment_methods: { enabled: true },
            receipt_email: request.firebaseUser.email || undefined,
            metadata: {
              userId: request.firebaseUser.uid,
              reservationId: reservation.reservationId,
              customerName: String(request.firebaseUser.name || "").slice(
                0,
                100,
              ),
              customerEmail: String(request.firebaseUser.email || "").slice(
                0,
                100,
              ),
              tourId,
              tourName: String(tour.name || "Tour package").slice(0, 100),
              place: String(tour.place || "").slice(0, 100),
              tourDate: String(tour.date || "").slice(0, 50),
              guests: String(guestCount),
              adults: String(usesAgePricing ? adultCount : 0),
              children: String(usesAgePricing ? childCount : 0),
              cancellationPolicy: String(tour.cancellationPolicy || "").slice(0, 40),
              cancellationRefundPercentage: String(
                Number.isFinite(Number(tour.cancellationRefundPercentage))
                  ? Math.min(Math.max(Number(tour.cancellationRefundPercentage), 0), 100)
                  : 100,
              ),
              notes: typeof notes === "string" ? notes.slice(0, 500) : "",
            },
          },
          {
            idempotencyKey: `payment-${request.firebaseUser.uid}-${draftId}`,
          },
        );
        await db.collection("bookingReservations")
          .doc(reservation.reservationId)
          .set({
            paymentIntentId: paymentIntent.id,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });

        return response.json({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        console.error("Unable to create Stripe PaymentIntent:", error);
        return response
          .status(500)
          .json({ error: "Unable to prepare payment." });
      }
    },
  );

  return router;
}

module.exports = createPaymentRouter;
