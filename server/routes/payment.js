const express = require("express");

function createPaymentRouter({ db, stripe, verifyFirebaseUser }) {
  const router = express.Router();

  router.post(
    "/api/create-payment-intent",
    verifyFirebaseUser,
    async (request, response) => {
      try {
        const { tourId, guests, notes, draftId } = request.body || {};
        const guestCount = Number(guests);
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
        const pricePerGuest = Number(tour.price);
        if (!Number.isFinite(pricePerGuest) || pricePerGuest <= 0) {
          return response
            .status(400)
            .json({ error: "This tour is not available for payment." });
        }

        const capacity = Number(tour.capacity);
        if (Number.isInteger(capacity) && capacity > 0) {
          const existingBookings = await db
            .collection("bookings")
            .where("packageId", "==", tourId)
            .get();
          const bookedGuests = existingBookings.docs.reduce((total, item) => {
            const booking = item.data();
            if (
              ["cancelled", "declined", "completed"].includes(
                String(booking.status || "").toLowerCase(),
              )
            ) {
              return total;
            }
            return total + Number(booking.guests || 1);
          }, 0);
          if (bookedGuests + guestCount > capacity) {
            return response
              .status(409)
              .json({ error: "This tour has no remaining guest capacity." });
          }
        }

        const paymentIntent = await stripe.paymentIntents.create(
          {
            amount: Math.round(pricePerGuest * guestCount * 100),
            currency: "php",
            automatic_payment_methods: { enabled: true },
            receipt_email: request.firebaseUser.email || undefined,
            metadata: {
              userId: request.firebaseUser.uid,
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
              notes: typeof notes === "string" ? notes.slice(0, 500) : "",
            },
          },
          {
            idempotencyKey: `payment-${request.firebaseUser.uid}-${draftId}`,
          },
        );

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
