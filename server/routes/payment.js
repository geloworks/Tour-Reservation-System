const express = require("express");
const recordPaidBooking = require("../services/recordPaidBooking");
const refundRejectedBookingPayment = require("../services/refundRejectedBookingPayment");
const { reserveBookingCapacity } = require("../services/bookingCapacity");
const { applyModificationPayment } = require("../services/bookingModification");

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
        if (paymentIntent.metadata?.kind === "modification_balance") {
          await applyModificationPayment({ admin, db, paymentIntent });
          return response.json({
            bookingId: paymentIntent.metadata.bookingId,
            modification: true,
          });
        }
        await recordPaidBooking({ admin, db, paymentIntent });
        return response.json({ bookingId: paymentIntent.id });
      } catch (error) {
        if (
          ["BOOKING_CAPACITY_EXCEEDED", "DUPLICATE_ACTIVE_BOOKING"]
            .includes(error.code)
        ) {
          try {
            const reason = error.code === "DUPLICATE_ACTIVE_BOOKING"
              ? "duplicate_active_booking"
              : "booking_capacity_exceeded";
            await refundRejectedBookingPayment(
              stripe,
              { id: paymentIntentId },
              reason,
            );
            return response.status(409).json({
              error: error.code === "DUPLICATE_ACTIVE_BOOKING"
                ? "You already have an active booking for this tour departure. The duplicate payment has been refunded."
                : "This tour no longer has enough capacity. Your payment has been refunded.",
            });
          } catch (refundError) {
            console.error("Unable to refund rejected booking payment:", refundError);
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
    "/api/customer/reviews/helpful-votes",
    verifyFirebaseUser,
    async (request, response) => {
      const reviewIds = request.body?.reviewIds;
      if (
        !Array.isArray(reviewIds)
        || reviewIds.length > 100
        || reviewIds.some(
          (reviewId) =>
            typeof reviewId !== "string"
            || !reviewId
            || reviewId.length > 200
            || reviewId.includes("/"),
        )
      ) {
        return response.status(400).json({ error: "Invalid review list." });
      }

      try {
        const uid = request.firebaseUser.uid;
        const entries = await Promise.all(
          [...new Set(reviewIds)].map(async (reviewId) => {
            const reviewReference = db.collection("reviews").doc(reviewId);
            const [helpfulVote, notHelpfulVote] = await Promise.all([
              reviewReference.collection("helpfulVotes").doc(uid).get(),
              reviewReference.collection("notHelpfulVotes").doc(uid).get(),
            ]);
            const vote = helpfulVote.exists
              ? "helpful"
              : notHelpfulVote.exists
                ? "notHelpful"
                : null;
            return [reviewId, vote];
          }),
        );
        return response.json({ votes: Object.fromEntries(entries) });
      } catch (error) {
        console.error("Unable to load review votes:", error);
        return response.status(500).json({
          error: "Unable to load review votes. Please try again.",
        });
      }
    },
  );

  router.post(
    [
      "/api/customer/reviews/:reviewId/vote",
      "/api/customer/reviews/:reviewId/helpful",
    ],
    verifyFirebaseUser,
    async (request, response) => {
      const reviewId = request.params.reviewId;
      if (!reviewId || reviewId.length > 200 || reviewId.includes("/")) {
        return response.status(400).json({ error: "Invalid review." });
      }
      const vote = request.body?.vote || (
        request.path.endsWith("/helpful") ? "helpful" : null
      );
      if (!["helpful", "notHelpful"].includes(vote)) {
        return response.status(400).json({ error: "Invalid review vote." });
      }

      const uid = request.firebaseUser.uid;
      const reviewReference = db.collection("reviews").doc(reviewId);
      const helpfulVoteReference = reviewReference
        .collection("helpfulVotes")
        .doc(uid);
      const notHelpfulVoteReference = reviewReference
        .collection("notHelpfulVotes")
        .doc(uid);
      try {
        const result = await db.runTransaction(async (transaction) => {
          const reviewSnapshot = await transaction.get(reviewReference);
          if (!reviewSnapshot.exists) {
            throw Object.assign(new Error("This review could not be found."), {
              status: 404,
            });
          }
          const review = reviewSnapshot.data();
          const tourId = String(review.tourId || "");
          const [helpfulVoteSnapshot, notHelpfulVoteSnapshot, tourSnapshot] =
            await Promise.all([
            transaction.get(helpfulVoteReference),
            transaction.get(notHelpfulVoteReference),
            tourId
              ? transaction.get(db.collection("tourPackages").doc(tourId))
              : Promise.resolve(null),
          ]);
          if (String(review.status || "").toLowerCase() === "hidden") {
            throw Object.assign(new Error("This review is no longer available."), {
              status: 404,
            });
          }
          if (review.userId === uid) {
            throw Object.assign(new Error("You cannot vote on your own review."), {
              status: 403,
            });
          }
          const tour = tourSnapshot?.exists ? tourSnapshot.data() : null;
          if (
            tour
            && (
              tour.createdBy === uid
              || tour.assignedOperatorId === uid
            )
          ) {
            throw Object.assign(
              new Error("The operator of this tour cannot vote on its reviews."),
              { status: 403 },
            );
          }

          let helpfulCount = Math.max(0, Number(review.helpfulCount) || 0);
          let notHelpfulCount = Math.max(
            0,
            Number(review.notHelpfulCount) || 0,
          );
          const currentVote = helpfulVoteSnapshot.exists
            ? "helpful"
            : notHelpfulVoteSnapshot.exists
              ? "notHelpful"
              : null;
          let nextVote = vote;

          if (currentVote === vote) {
            transaction.delete(
              vote === "helpful"
                ? helpfulVoteReference
                : notHelpfulVoteReference,
            );
            nextVote = null;
            if (vote === "helpful") {
              helpfulCount = Math.max(0, helpfulCount - 1);
            } else {
              notHelpfulCount = Math.max(0, notHelpfulCount - 1);
            }
          } else {
            if (currentVote === "helpful") {
              transaction.delete(helpfulVoteReference);
              helpfulCount = Math.max(0, helpfulCount - 1);
            } else if (currentVote === "notHelpful") {
              transaction.delete(notHelpfulVoteReference);
              notHelpfulCount = Math.max(0, notHelpfulCount - 1);
            }

            const nextVoteReference = vote === "helpful"
              ? helpfulVoteReference
              : notHelpfulVoteReference;
            transaction.create(nextVoteReference, {
              userId: uid,
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            if (vote === "helpful") {
              helpfulCount += 1;
            } else {
              notHelpfulCount += 1;
            }
          }

          transaction.update(reviewReference, {
            helpfulCount,
            notHelpfulCount,
          });
          return { vote: nextVote, helpfulCount, notHelpfulCount };
        });
        return response.json({
          updated: true,
          ...result,
        });
      } catch (error) {
        if (error.status) {
          return response.status(error.status).json({ error: error.message });
        }
        console.error("Unable to update review vote:", error);
        return response.status(500).json({
          error: "Unable to update your review vote. Please try again.",
        });
      }
    },
  );

  router.post(
    "/api/customer/reviews",
    verifyFirebaseUser,
    async (request, response) => {
      const { bookingId, rating, comment } = request.body || {};
      const trimmedComment = typeof comment === "string" ? comment.trim() : "";
      if (
        typeof bookingId !== "string"
        || !bookingId
        || bookingId.length > 200
        || !Number.isInteger(rating)
        || rating < 1
        || rating > 5
        || trimmedComment.length > 1000
      ) {
        return response.status(400).json({
          error: "Provide a valid booking, rating, and review.",
        });
      }

      const bookingReference = db.collection("bookings").doc(bookingId);
      const reviewReference = db.collection("reviews").doc(`booking_${bookingId}`);
      try {
        await db.runTransaction(async (transaction) => {
          const bookingSnapshot = await transaction.get(bookingReference);
          if (!bookingSnapshot.exists) {
            throw Object.assign(new Error("The booking could not be found."), {
              status: 404,
            });
          }
          const booking = bookingSnapshot.data();
          if (booking.userId !== request.firebaseUser.uid) {
            throw Object.assign(
              new Error("You can only review your own completed bookings."),
              { status: 403 },
            );
          }
          if (
            booking.paymentStatus !== "Paid"
            || String(booking.status || "").toLowerCase() !== "completed"
            || booking.cancellationStatus === "Approved"
          ) {
            throw Object.assign(
              new Error("Only completed, paid tours can be reviewed."),
              { status: 409 },
            );
          }
          const tourId = booking.tourId || booking.packageId;
          if (!tourId) {
            throw Object.assign(
              new Error("This booking is not linked to a tour package."),
              { status: 409 },
            );
          }
          const tourReference = db.collection("tourPackages").doc(tourId);
          const [tourSnapshot, reviewSnapshot] = await Promise.all([
            transaction.get(tourReference),
            transaction.get(reviewReference),
          ]);
          if (
            !tourSnapshot.exists
            || tourSnapshot.data().scheduleStatus !== "Completed"
          ) {
            throw Object.assign(
              new Error("This tour has not been marked as completed yet."),
              { status: 409 },
            );
          }
          if (booking.reviewId || reviewSnapshot.exists) {
            throw Object.assign(
              new Error("You have already reviewed this booking."),
              { status: 409 },
            );
          }

          const createdAt = admin.firestore.FieldValue.serverTimestamp();
          const activityReference = db
            .collection("activities")
            .doc(`review_${bookingId}`);
          transaction.create(reviewReference, {
            bookingId,
            tourId,
            userId: request.firebaseUser.uid,
            customerName: booking.customerName || "Traveler",
            rating,
            comment: trimmedComment,
            status: "Visible",
            createdAt,
          });
          transaction.create(activityReference, {
            userId: request.firebaseUser.uid,
            userName: booking.customerName || "Traveler",
            userEmail: booking.customerEmail || "",
            type: "review_submitted",
            description: `Submitted a ${rating}-star review for ${booking.tourName || "a tour"}`,
            bookingId,
            tourId,
            rating,
            createdAt,
          });
          transaction.update(bookingReference, {
            reviewId: reviewReference.id,
            reviewedAt: createdAt,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        });
        return response.json({
          submitted: true,
          reviewId: reviewReference.id,
        });
      } catch (error) {
        if (error.status) {
          return response.status(error.status).json({ error: error.message });
        }
        console.error("Unable to submit tour review:", error);
        return response.status(500).json({
          error: "Unable to submit your review. Please try again.",
        });
      }
    },
  );

  router.post(
    "/api/customer/booking-checkout/cancel",
    verifyFirebaseUser,
    async (request, response) => {
      const uid = request.firebaseUser.uid;
      const reservationId = request.body?.reservationId;
      const draftId = request.body?.draftId;
      const isValidReservationId =
        typeof reservationId === "string"
        && reservationId.startsWith(`${uid}_`)
        && /^[\w-]{1,180}$/.test(reservationId);
      if (
        !isValidReservationId
        && (typeof draftId !== "string" || !/^[\w-]{1,80}$/.test(draftId))
      ) {
        return response.status(400).json({ error: "Invalid checkout draft." });
      }

      const checkoutReservationId = isValidReservationId
        ? reservationId
        : `${uid}_${draftId}`;
      const reservationReference = db
        .collection("bookingReservations")
        .doc(checkoutReservationId);
      try {
        const reservationSnapshot = await reservationReference.get();
        if (
          !reservationSnapshot.exists
          || reservationSnapshot.data().userId !== request.firebaseUser.uid
          || reservationSnapshot.data().status !== "reserved"
        ) {
          return response.json({ cancelled: true });
        }

        const paymentIntentId = reservationSnapshot.data().paymentIntentId;
        if (paymentIntentId) {
          const paymentIntent = await stripe.paymentIntents.retrieve(
            paymentIntentId,
          );
          if (paymentIntent.status === "succeeded") {
            return response.status(409).json({
              error: "Payment has already completed. Check My bookings before leaving checkout.",
            });
          }
          if (paymentIntent.status !== "canceled") {
            await stripe.paymentIntents.cancel(paymentIntentId);
          }
        }

        const wasCancelled = await db.runTransaction(async (transaction) => {
          const currentReservation = await transaction.get(reservationReference);
          if (
            !currentReservation.exists
            || currentReservation.data().userId !== request.firebaseUser.uid
            || currentReservation.data().status !== "reserved"
          ) {
            return true;
          }
          if (
            currentReservation.data().paymentIntentId
            && currentReservation.data().paymentIntentId !== paymentIntentId
          ) {
            return false;
          }
          transaction.update(reservationReference, {
            status: "cancelled",
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          return true;
        });
        if (!wasCancelled) {
          return response.status(409).json({
            error: "A payment attempt is still being prepared. Please try again.",
          });
        }
        return response.json({ cancelled: true });
      } catch (error) {
        console.error("Unable to cancel unpaid booking checkout:", error);
        return response.status(500).json({
          error: "Unable to cancel the unpaid checkout. Please try again.",
        });
      }
    },
  );

  router.post(
    "/api/create-payment-intent",
    verifyFirebaseUser,
    async (request, response) => {
      try {
        const firebaseUser = request.firebaseUser;
        const profileSnapshot = await db
          .collection("users")
          .doc(firebaseUser.uid)
          .get();
        const role = String(
          profileSnapshot.data()?.role || firebaseUser.role || "",
        ).trim().toLowerCase();
        if (
          role === "admin"
          || String(firebaseUser.email || "").toLowerCase()
            === "admin@elsewhere.com"
        ) {
          return response.status(403).json({
            error: "Admin accounts cannot book trips.",
          });
        }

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
        if (
          tour.createdBy === request.firebaseUser.uid
          || tour.assignedOperatorId === request.firebaseUser.uid
        ) {
          return response.status(403).json({
            error: "You cannot book a tour package that you manage.",
          });
        }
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
        if (
          tour.scheduleStatus === "Completed"
          || departureDate < new Date().toISOString().slice(0, 10)
        ) {
          return response.status(409).json({
            error: "This departure is completed or has already passed and is no longer available for booking.",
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
            [
              "BOOKING_CAPACITY_EXCEEDED",
              "DUPLICATE_ACTIVE_BOOKING",
              "TOUR_UNAVAILABLE",
              "TOUR_NOT_FOUND",
            ]
              .includes(error.code)
          ) {
            return response.status(
              error.code === "TOUR_NOT_FOUND" ? 404 : 409,
            ).json({ error: error.message });
          }
          throw error;
        }

        let replacedPaymentIntentId = "";
        if (reservation.paymentIntentId) {
          const existingPaymentIntent = await stripe.paymentIntents.retrieve(
            reservation.paymentIntentId,
          );
          if (existingPaymentIntent.status === "succeeded") {
            await recordPaidBooking({
              admin,
              db,
              paymentIntent: existingPaymentIntent,
            });
            return response.json({ confirmed: true });
          }
          if (existingPaymentIntent.status !== "canceled") {
            return response.json({
              clientSecret: existingPaymentIntent.client_secret,
              amount: existingPaymentIntent.amount / 100,
              guests: Number(
                existingPaymentIntent.metadata?.guests || reservation.guests,
              ),
              reservationId: reservation.reservationId,
            });
          }

          replacedPaymentIntentId = existingPaymentIntent.id;
          await db.collection("bookingReservations")
            .doc(reservation.reservationId)
            .set({
              status: "cancelled",
              paymentIntentId: admin.firestore.FieldValue.delete(),
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
          reservation = await reserveBookingCapacity({
            admin,
            db,
            tourId,
            userId: request.firebaseUser.uid,
            draftId,
            guests: guestCount,
          });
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
              guests: String(reservation.guests),
              adults: String(
                usesAgePricing
                  ? Math.min(adultCount, reservation.guests)
                  : 0,
              ),
              children: String(
                usesAgePricing
                  ? Math.max(0, reservation.guests - adultCount)
                  : 0,
              ),
              cancellationPolicy: String(tour.cancellationPolicy || "").slice(0, 40),
              cancellationRefundPercentage: String(
                tour.cancellationRefundPercentage !== null
                  && tour.cancellationRefundPercentage !== undefined
                  && tour.cancellationRefundPercentage !== ""
                  && Number.isFinite(Number(tour.cancellationRefundPercentage))
                  ? Math.min(Math.max(Number(tour.cancellationRefundPercentage), 0), 100)
                  : ({
                      flexible: 100,
                      moderate: 75,
                      strict: 50,
                    }[String(tour.cancellationPolicy || "").trim().toLowerCase()] ?? 100),
              ),
              notes: typeof notes === "string" ? notes.slice(0, 500) : "",
            },
          },
          {
            idempotencyKey:
              `payment-${request.firebaseUser.uid}-${reservation.reservationId}-${replacedPaymentIntentId || "new"}`,
          },
        );
        const paymentIntentSaved = await db.runTransaction(async (transaction) => {
          const currentReservation = await transaction.get(
            db.collection("bookingReservations").doc(reservation.reservationId),
          );
          if (
            !currentReservation.exists
            || currentReservation.data().status !== "reserved"
          ) {
            return false;
          }
          transaction.update(
            db.collection("bookingReservations").doc(reservation.reservationId),
            {
              paymentIntentId: paymentIntent.id,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            },
          );
          return true;
        });
        if (!paymentIntentSaved) {
          if (paymentIntent.status !== "canceled") {
            await stripe.paymentIntents.cancel(paymentIntent.id);
          }
          return response.status(409).json({
            error: "This checkout was cancelled before payment could be prepared.",
          });
        }

        return response.json({
          clientSecret: paymentIntent.client_secret,
          amount: paymentIntent.amount / 100,
          guests: reservation.guests,
          reservationId: reservation.reservationId,
        });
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
