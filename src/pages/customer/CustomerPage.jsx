import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import AllTrips from "../../components/customer/AllTrips.jsx";
import Footer from "../../components/customer/Footer.jsx";
import Hero from "../../components/customer/Hero.jsx";
import HowItWorks from "../../components/customer/HowItWorks.jsx";
import Icon from "../../components/common/Icon.jsx";
import Navbar from "../../components/customer/Navbar.jsx";
import StorySection from "../../components/customer/StorySection.jsx";
import TourGallery from "../../components/customer/TourGallery.jsx";
import TourList from "../../components/customer/TourList.jsx";
import { recordActivity } from "../../services/firebase/activity.js";
import { auth, db } from "../../services/firebase/firebase.js";
import {
  getReviewVotes,
  toggleReviewVote,
} from "../../services/stripePayments.js";
import { getPublicOperatorNames } from "../../services/operatorApplications.js";
import { peso } from "../../utils/formatters.js";
import { getItinerarySchedule } from "../../utils/itinerary.js";
import { notifySuccess } from "../../utils/notifications.js";
import { calculatePackageTotal, getPackageStartingPrice } from "../../utils/packagePricing.js";

function reviewDate(review) {
  return review.createdAt?.toDate?.() || new Date(review.createdAt || 0);
}

function formatDepartureDate(value) {
  const dateValue = String(value || "").slice(0, 10);
  if (!dateValue) return "Date to be announced";
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-PH", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
}

function isActiveBookingForDeparture(booking, tour) {
  const status = String(booking.status || "").toLowerCase();
  const paymentStatus = String(booking.paymentStatus || "").toLowerCase();
  return (booking.packageId || booking.tourId) === tour.id
    && String(booking.tourDate || "").slice(0, 10)
      === String(tour.date || "").slice(0, 10)
    && !["cancelled", "declined", "completed"].includes(status)
    && booking.cancellationStatus !== "Approved"
    && !["refunded", "partially refunded"].includes(paymentStatus);
}

function getBookingStatusForDeparture(bookings, tour) {
  const activeBookings = bookings.filter((item) =>
    isActiveBookingForDeparture(item, tour),
  );
  if (!activeBookings.length) return "";
  return activeBookings.some(
    (booking) => String(booking.status || "").toLowerCase() === "confirmed",
  )
    ? "confirmed"
    : "pending";
}

function Customer() {
  const { pathname } = useLocation();
  const { tourId = "" } = useParams();
  const navigate = useNavigate();
  const isTripsPage = pathname === "/trips";
  const isTourPage = pathname.startsWith("/tour/");
  const [firestoreTours, setFirestoreTours] = useState([]);
  const [operatorNames, setOperatorNames] = useState({});
  const [isLoadingTours, setIsLoadingTours] = useState(true);
  const [user, setUser] = useState(null);
  const [accountRole, setAccountRole] = useState("");
  const [isCheckingAccountRole, setIsCheckingAccountRole] = useState(false);
  const [customerBookingSnapshot, setCustomerBookingSnapshot] = useState({
    userId: null,
    bookings: [],
    error: "",
  });
  const [bookingTour, setBookingTour] = useState(null);
  const [bookingError, setBookingError] = useState("");
  const [detailsTour, setDetailsTour] = useState(null);
  const [tourReviews, setTourReviews] = useState([]);
  const [reviewRatingFilter, setReviewRatingFilter] = useState("all");
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewVotes, setReviewVotes] = useState({});
  const [reviewVotePending, setReviewVotePending] = useState({});
  const [reviewVoteErrors, setReviewVoteErrors] = useState({});
  const [reviewVoteLoadError, setReviewVoteLoadError] = useState("");
  const [reportingReviewId, setReportingReviewId] = useState(null);
  const [reportedReviewIds, setReportedReviewIds] = useState([]);
  const [reviewReportMessage, setReviewReportMessage] = useState("");
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const isLoadingCustomerBookings = Boolean(
    user && customerBookingSnapshot.userId !== user.uid,
  );
  const customerBookings = customerBookingSnapshot.userId === user?.uid
    ? customerBookingSnapshot.bookings
    : [];
  const customerBookingsError = customerBookingSnapshot.userId === user?.uid
    ? customerBookingSnapshot.error
    : "";
  const publicTours = useMemo(
    () => firestoreTours.filter(
      (tour) =>
        (!tour.status || tour.status === "Active")
        && !["Ongoing", "Completed", "Cancelled"].includes(tour.scheduleStatus)
        && (
          !tour.date
          || String(tour.date).slice(0, 10) >= today
        ),
    ),
    [firestoreTours, today],
  );
  const operatorIds = useMemo(
    () => [...new Set(publicTours.map((tour) =>
      tour.assignedOperatorId
      || (tour.createdByRole === "admin" ? "" : tour.createdBy),
    ).filter(Boolean))],
    [publicTours],
  );
  const toursWithOperatorNames = useMemo(
    () => publicTours.map((tour) => {
      const operatorId = tour.assignedOperatorId
        || (tour.createdByRole === "admin" ? "" : tour.createdBy);
      return {
        ...tour,
        operatorDisplayName: operatorNames[operatorId] || "",
      };
    }),
    [operatorNames, publicTours],
  );

  useEffect(() => {
    let isCurrent = true;
    getPublicOperatorNames(operatorIds)
      .then((names) => {
        if (isCurrent) setOperatorNames(names);
      })
      .catch((error) => {
        console.error("Unable to load public tour operator names:", error);
      });
    return () => {
      isCurrent = false;
    };
  }, [operatorIds]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "tourPackages"),
      (snapshot) => {
        setFirestoreTours(
          snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })),
        );
        setIsLoadingTours(false);
      },
      (error) => {
        console.error("Unable to load customer tours:", error);
        setFirestoreTours([]);
        setIsLoadingTours(false);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(
    () =>
      onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser);
        setAccountRole("");
        setIsCheckingAccountRole(Boolean(currentUser));
      }),
    [],
  );

  useEffect(() => {
    if (!user) {
      setAccountRole("");
      setIsCheckingAccountRole(false);
      return undefined;
    }

    let isCurrent = true;
    async function loadAccountRole() {
      try {
        const [token, profileSnapshot] = await Promise.all([
          user.getIdTokenResult(),
          getDoc(doc(db, "users", user.uid)),
        ]);
        if (!isCurrent) return;
        setAccountRole(
          String(
            profileSnapshot.data()?.role
              || token.claims.role
              || "",
          ).trim().toLowerCase(),
        );
      } catch (error) {
        console.error("Unable to check booking account role:", error);
      } finally {
        if (isCurrent) setIsCheckingAccountRole(false);
      }
    }

    void loadAccountRole();
    return () => {
      isCurrent = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    const customerBookingsQuery = query(
      collection(db, "bookings"),
      where("userId", "==", user.uid),
    );
    return onSnapshot(
      customerBookingsQuery,
      (snapshot) => {
        setCustomerBookingSnapshot({
          userId: user.uid,
          bookings: snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })),
          error: "",
        });
      },
      (error) => {
        console.error("Unable to check existing customer bookings:", error);
        setCustomerBookingSnapshot({
          userId: user.uid,
          bookings: [],
          error: "We could not check your current bookings. The server will verify before payment.",
        });
      },
    );
  }, [user]);

  useEffect(() => {
    setReviewRatingFilter("all");
    if (!detailsTour?.id) {
      setTourReviews([]);
      setIsLoadingReviews(false);
      setReviewError("");
      return undefined;
    }

    setIsLoadingReviews(true);
    setReviewError("");
    const reviewsQuery = query(
      collection(db, "reviews"),
      where("tourId", "==", detailsTour.id),
    );
    return onSnapshot(
      reviewsQuery,
      (snapshot) => {
        const reviews = snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() }))
          .filter((review) => review.status !== "Hidden")
          .filter((review) => Number(review.rating) >= 1 && Number(review.rating) <= 5)
          .sort((first, second) =>
            Number(second.rating) - Number(first.rating)
            || reviewDate(second) - reviewDate(first),
          );
        setTourReviews(reviews);
        setIsLoadingReviews(false);
      },
      (error) => {
        console.error("Unable to load tour reviews:", error);
        setTourReviews([]);
        setIsLoadingReviews(false);
        setReviewError("Reviews are unavailable right now.");
      },
    );
  }, [detailsTour?.id]);

  useEffect(() => {
    if (!user || !tourReviews.length) {
      setReviewVotes({});
      setReviewVoteLoadError("");
      return undefined;
    }

    let isCurrent = true;
    setReviewVoteLoadError("");
    getReviewVotes(user, tourReviews.map((review) => review.id))
      .then((votes) => {
        if (isCurrent) setReviewVotes(votes);
      })
      .catch((error) => {
        console.error("Unable to load review votes:", error);
        if (isCurrent) {
          setReviewVoteLoadError("Your review vote status could not be loaded.");
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [tourReviews, user]);

  async function toggleReviewVoteForReview(review, vote) {
    if (!user) {
      window.dispatchEvent(
        new CustomEvent("open-auth", { detail: { mode: "login" } }),
      );
      return;
    }
    setReviewVotePending((current) => ({ ...current, [review.id]: true }));
    setReviewVoteErrors((current) => ({ ...current, [review.id]: "" }));
    try {
      const result = await toggleReviewVote(user, review.id, vote);
      setReviewVotes((current) => ({
        ...current,
        [review.id]: result.vote,
      }));
      setTourReviews((current) =>
        current.map((item) =>
          item.id === review.id
            ? {
                ...item,
                helpfulCount: result.helpfulCount,
                notHelpfulCount: result.notHelpfulCount,
              }
            : item,
        ),
      );
      void recordActivity(
        user,
        "review_vote",
        `${vote === "helpful" ? "Marked a review helpful" : "Marked a review not helpful"} for ${detailsTour?.name || "a tour"}`,
        { reviewId: review.id, vote },
      ).catch((activityError) =>
        console.error("Unable to record review vote activity:", activityError),
      );
    } catch (error) {
      console.error("Unable to update review vote:", error);
      setReviewVoteErrors((current) => ({
        ...current,
        [review.id]: error.message || "Unable to update your vote.",
      }));
    } finally {
      setReviewVotePending((current) => ({
        ...current,
        [review.id]: false,
      }));
    }
  }

  async function reportReview(review) {
    if (!user) {
      window.dispatchEvent(
        new CustomEvent("open-auth", { detail: { mode: "login" } }),
      );
      return;
    }
    if (reportedReviewIds.includes(review.id)) return;
    setReviewReportMessage("");
    try {
      await addDoc(collection(db, "reviewReports"), {
        reviewId: review.id,
        tourId: review.tourId || detailsTour?.id || "",
        reporterId: user.uid,
        reporterName: user.displayName || user.email || "Traveler",
        reason: "Inappropriate or inaccurate review",
        status: "Open",
        createdAt: serverTimestamp(),
      });
      void recordActivity(
        user,
        "review_reported",
        `Reported a review for ${detailsTour?.name || "a tour"}`,
      ).catch((activityError) =>
        console.error("Unable to record review report activity:", activityError),
      );
      setReportedReviewIds((current) => [...current, review.id]);
      setReportingReviewId(null);
      setReviewReportMessage("Thank you. Your report has been sent to the admin team.");
      notifySuccess("Review report submitted successfully.");
    } catch (error) {
      console.error("Unable to report review:", error);
      setReviewReportMessage("We could not send this report. Please try again.");
    }
  }

  useEffect(() => {
    if (!isTourPage) {
      setDetailsTour(null);
      return;
    }
    if (isLoadingTours) return;
    const tour = toursWithOperatorNames.find((item) => item.id === tourId);
    setDetailsTour(tour || null);
  }, [isTourPage, isLoadingTours, tourId, toursWithOperatorNames]);

  function handleViewDetails(tour) {
    navigate(`/tour/${tour.id}`);
  }

  function isOwnedByCurrentUser(tour) {
    return Boolean(
      user
      && (
        tour.createdBy === user.uid
        || tour.assignedOperatorId === user.uid
      ),
    );
  }

  function getCustomerBookingStatus(tour) {
    if (!user || isLoadingCustomerBookings) return "";
    return getBookingStatusForDeparture(customerBookings, tour);
  }

  function handleBook(tour) {
    setBookingError("");
    if (isCheckingAccountRole) {
      setBookingError("Checking account permissions. Please try again in a moment.");
      return;
    }
    if (
      accountRole === "admin"
      || user?.email?.toLowerCase() === "admin@elsewhere.com"
    ) {
      setBookingError("Admin accounts cannot book trips.");
      return;
    }
    if (isOwnedByCurrentUser(tour)) {
      setBookingError("You cannot book a tour package that you manage.");
      return;
    }
    if (!tour.date) {
      setBookingError("The operator has not scheduled a departure for this package yet.");
      return;
    }
    if (
      ["Ongoing", "Completed", "Cancelled"].includes(tour.scheduleStatus)
      || String(tour.date).slice(0, 10) < new Date().toISOString().slice(0, 10)
    ) {
      setBookingError("This departure is ongoing, completed, or has already passed and is no longer available for booking.");
      return;
    }
    if (!user) {
      window.dispatchEvent(
        new CustomEvent("open-auth", { detail: { mode: "login" } }),
      );
      return;
    }
    try {
      const pendingDraft = JSON.parse(
        sessionStorage.getItem("pendingBooking") || "null",
      );
      if (
        pendingDraft?.userId === user.uid
        && pendingDraft?.tourId === tour.id
        && String(pendingDraft?.tourDate || "").slice(0, 10)
          === String(tour.date || "").slice(0, 10)
      ) {
        navigate("/payment");
        return;
      }
    } catch (error) {
      console.error("Unable to check for an existing payment draft:", error);
      setBookingError("We could not resume your pending payment. Please refresh and try again.");
      return;
    }
    const existingBookingStatus = getCustomerBookingStatus(tour);
    if (existingBookingStatus) {
      setBookingError(
        existingBookingStatus === "confirmed"
          ? "Your booking for this departure is already confirmed."
          : "Your booking request for this departure is still pending.",
      );
      return;
    }
    if (isLoadingCustomerBookings) {
      setBookingError("Checking your existing bookings. Please try again in a moment.");
      return;
    }
    setBookingTour(tour);
  }

  async function handleBookingSubmit(event) {
    event.preventDefault();
    if (!bookingTour || !user) return;
    setBookingError("");
    if (
      isCheckingAccountRole
      || accountRole === "admin"
      || user.email?.toLowerCase() === "admin@elsewhere.com"
    ) {
      setBookingError(
        isCheckingAccountRole
          ? "Checking account permissions. Please try again in a moment."
          : "Admin accounts cannot book trips.",
      );
      return;
    }
    if (isLoadingCustomerBookings) {
      setBookingError("Checking your existing bookings. Please try again in a moment.");
      return;
    }
    if (customerBookings.some((booking) =>
      isActiveBookingForDeparture(booking, bookingTour),
    )) {
      setBookingError("You already have an active booking for this tour departure. Visit My bookings to view it.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const usesAgePricing = Number.isFinite(Number(bookingTour.adultPrice));
    const adults = usesAgePricing ? Number(form.get("adults")) : 0;
    const children = usesAgePricing ? Number(form.get("children") || 0) : 0;
    const guests = usesAgePricing ? adults + children : Number(form.get("guests"));
    const amount = usesAgePricing
      ? calculatePackageTotal(bookingTour, adults, children)
      : Number(bookingTour.price || 0) * guests;
    if (
      usesAgePricing
      && (!Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0)
    ) {
      setBookingError("Enter whole-number adult and child counts.");
      return;
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
      setBookingError("Choose between 1 and 20 guests.");
      return;
    }

    try {
      sessionStorage.setItem(
        "pendingBooking",
        JSON.stringify({
          draftId: crypto.randomUUID(),
          userId: user.uid,
          customerName: user.displayName || user.email || "Customer",
          customerEmail: user.email || "",
          tourId: bookingTour.id,
          packageId: bookingTour.id,
          tourName: bookingTour.name,
          place: bookingTour.place || "",
          tourDate: bookingTour.date || "",
          guests,
          ...(usesAgePricing ? { adults, children } : {}),
          amount,
          cancellationPolicy: bookingTour.cancellationPolicy || "",
          cancellationRefundPercentage:
            Number(bookingTour.cancellationRefundPercentage) || null,
          notes: String(form.get("notes") || "").trim(),
        }),
      );
      void recordActivity(
        user,
        "booking_checkout_started",
        `Started checkout for ${bookingTour.name || "a tour"} for ${guests} ${guests === 1 ? "guest" : "guests"}`,
        { tourId: bookingTour.id, tourName: bookingTour.name || "" },
      ).catch((activityError) =>
        console.error("Unable to record booking checkout activity:", activityError),
      );
      setBookingTour(null);
      navigate("/payment");
    } catch (error) {
      console.error("Unable to save booking payment draft:", error);
      setBookingError("We could not prepare your payment. Please try again.");
    }
  }

  const reviewAverage = tourReviews.length
    ? tourReviews.reduce((total, review) => total + Number(review.rating), 0) / tourReviews.length
    : Number(detailsTour?.rating);
  const filteredTourReviews = useMemo(
    () => reviewRatingFilter === "all"
      ? tourReviews
      : tourReviews.filter((review) => Number(review.rating) === Number(reviewRatingFilter)),
    [reviewRatingFilter, tourReviews],
  );
  const reviewRatingDistribution = useMemo(
    () => [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: tourReviews.filter((review) => Number(review.rating) === rating).length,
    })),
    [tourReviews],
  );
  const maxReviewRatingCount = Math.max(
    1,
    ...reviewRatingDistribution.map(({ count }) => count),
  );
  const operatorDisplayName = detailsTour?.operatorDisplayName || "";
  const existingDepartureBooking = bookingTour
    ? customerBookings.find((booking) =>
      isActiveBookingForDeparture(booking, bookingTour),
    )
    : null;
  const detailsBookingStatus = detailsTour
    ? getCustomerBookingStatus(detailsTour)
    : "";
  const isAdminAccount = accountRole === "admin"
    || user?.email?.toLowerCase() === "admin@elsewhere.com";
  const bookingRestriction = isCheckingAccountRole
    ? "Checking account permissions."
    : isAdminAccount
      ? "Admin accounts cannot book trips."
      : "";
  const detailsBookingButtonLabel = isCheckingAccountRole
    ? "Checking account..."
    : isAdminAccount
      ? "Admin booking unavailable"
      : isOwnedByCurrentUser(detailsTour || {})
    ? "Your tour package"
    : detailsBookingStatus === "confirmed"
      ? "Already Booked"
      : detailsBookingStatus === "pending"
        ? "Pending Booking"
        : user && isLoadingCustomerBookings
          ? "Checking booking..."
          : detailsTour?.date
            ? "Book this trip"
            : "Departure date to be announced";
  const detailsBookingDisabled = !detailsTour?.date
    || isCheckingAccountRole
    || isAdminAccount
    || isOwnedByCurrentUser(detailsTour || {})
    || Boolean(detailsBookingStatus)
    || Boolean(user && isLoadingCustomerBookings);

  return (
    <div className="min-h-screen overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <Navbar />
      <main>
        {isTourPage ? (
          !isLoadingTours && !detailsTour ? (
            <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 lg:px-14">
              <p className="rounded-xl bg-[#fff0ec] px-4 py-3 text-sm text-[#a13e2b]">
                This tour could not be found.
              </p>
            </div>
          ) : null
        ) : isTripsPage ? (
          <AllTrips
            tours={toursWithOperatorNames}
            isLoading={isLoadingTours}
            isOwnedByCurrentUser={isOwnedByCurrentUser}
            onBook={handleBook}
            onViewDetails={handleViewDetails}
            getBookingStatus={getCustomerBookingStatus}
            isCheckingBookings={Boolean(user && isLoadingCustomerBookings)}
            bookingRestriction={bookingRestriction}
          />
        ) : (
          <>
            <Hero tours={toursWithOperatorNames} isLoading={isLoadingTours} />
            <TourList
              tours={toursWithOperatorNames}
              isLoading={isLoadingTours}
              isOwnedByCurrentUser={isOwnedByCurrentUser}
              onBook={handleBook}
              onViewDetails={handleViewDetails}
              getBookingStatus={getCustomerBookingStatus}
              isCheckingBookings={Boolean(user && isLoadingCustomerBookings)}
              bookingRestriction={bookingRestriction}
            />
            <HowItWorks />
            <StorySection />
          </>
        )}
      </main>
      {detailsTour && (
        <div className={isTourPage
          ? "mx-auto max-w-6xl px-5 pb-24 pt-5 sm:px-8 sm:pt-7 lg:px-14"
          : "fixed inset-0 z-[1000] flex items-center justify-center bg-[#182226]/55 px-5 py-8"}>
          {isTourPage && (
            <Link
              to="/trips"
              className="mb-5 inline-flex items-center gap-2 text-xs font-semibold text-[#596b58] transition hover:text-[#315b47]"
            >
              <Icon name="arrowRight" size={15} className="rotate-180" />
              Back to trips
            </Link>
          )}
          <section
            role={isTourPage ? undefined : "dialog"}
            aria-modal={isTourPage ? undefined : "true"}
            aria-labelledby="tour-details-title"
            className={isTourPage
              ? "w-full"
              : "max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sticky)] sm:p-8"}
          >
            {isTourPage && (
              <div className="overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <TourGallery tour={detailsTour} />
              </div>
            )}
            <div className="mt-8 flex items-start justify-between gap-4 px-1 sm:mt-10 lg:px-2">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Tour details
                </p>
                <h2 id="tour-details-title" className="mt-3 max-w-3xl font-serif text-4xl leading-[1.08] tracking-[var(--tracking-display)] sm:text-[56px]">
                  {detailsTour.name}
                </h2>
                <p className="mt-3 flex items-center gap-1.5 text-sm text-[#7a7b75]">
                  <Icon name="pin" size={16} className="text-[#71866f]" />
                  {detailsTour.place}
                </p>
                {operatorDisplayName && (
                  <p className="mt-2 text-sm text-[#59635b]">
                    Operated by{" "}
                    <span className="font-semibold">
                      {operatorDisplayName}
                    </span>
                  </p>
                )}
              </div>
            </div>
            <div className={isTourPage
              ? "mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-[var(--border-subtle)] py-5 px-1 text-sm text-[var(--text-muted)] lg:px-2"
              : "mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 px-1 text-sm text-[var(--text-muted)]"}>
              {isTourPage && (
                <>
                  <span>{detailsTour.days || 1} {(detailsTour.days || 1) === 1 ? "day" : "days"}</span>
                  <span className="font-semibold text-[#20231f]">{peso.format(getPackageStartingPrice(detailsTour))} <span className="font-normal text-[#7a7b75]">/ adult</span></span>
                  {Number.isFinite(reviewAverage) && <span className="text-[#8a6838]">★ {reviewAverage.toFixed(1)} rating</span>}
                </>
              )}
              {Number(detailsTour.capacity) > 0 && (
                <span>Maximum capacity: {detailsTour.capacity} travelers</span>
              )}
            </div>
            <div className={isTourPage
              ? "mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)] lg:items-start"
              : "mt-7 border-t border-[#e4e2db] pt-6"}>
              <div className={isTourPage ? "space-y-8" : ""}>
              {detailsTour.itineraries?.length > 0 && (
                <section className={isTourPage ? "border-y border-[var(--border-subtle)] py-7 sm:py-8" : "mb-7"}>
                  <h3 className="font-serif text-3xl">Itinerary and departure</h3>
                  {isTourPage && <p className="mt-2 text-sm text-[var(--text-muted)]">Departure date and the scheduled stops for this tour.</p>}
                  <div className="mt-5 overflow-hidden border border-[var(--border-subtle)]">
                    <div className="flex flex-col justify-between gap-2 bg-[var(--bg-subtle)] px-4 py-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[1.5px] text-[var(--text-muted)]">
                          Departure date
                        </p>
                        <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
                          {formatDepartureDate(detailsTour.date)}
                        </p>
                      </div>
                      <span className="text-xs text-[#596b58]">
                        {detailsTour.date ? "Scheduled departure" : "Schedule to be announced"}
                      </span>
                    </div>
                    <ol className="divide-y divide-[var(--border-subtle)]">
                      {detailsTour.itineraries.map((stop, index) => (
                      <li key={`${stop.landmark}-${index}`} className="flex items-start justify-between gap-4 bg-[var(--bg-surface)] px-4 py-4 text-sm">
                        <span>
                          <span className="mr-2 text-xs font-semibold text-[#71866f]">
                            {stop.day ? `Day ${stop.day}` : String(index + 1).padStart(2, "0")}
                          </span>
                          {stop.landmark}
                          {stop.notes && <span className="mt-1 block text-xs text-[#7a7b75]">{stop.notes}</span>}
                        </span>
                        <span className="max-w-48 shrink-0 text-right text-xs text-[#7a7b75]">
                          {getItinerarySchedule(stop) || "Schedule not provided"}
                        </span>
                      </li>
                    ))}
                    </ol>
                  </div>
                </section>
              )}
              {(detailsTour.description || detailsTour.inclusions?.length || detailsTour.exclusions?.length || detailsTour.rules || detailsTour.cancellationPolicy) && (
                <section className="mb-7 space-y-6 border-b border-[var(--border-subtle)] pb-7">
                  {detailsTour.description && <div><h3 className="font-serif text-3xl">About this tour</h3><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[var(--text-muted)]">{detailsTour.description}</p></div>}
                  {detailsTour.inclusions?.length > 0 && <div><h4 className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--status-confirmed)]">Included</h4><ul className="mt-2 space-y-1 text-sm leading-6 text-[var(--text-primary)]">{detailsTour.inclusions.map((item) => <li key={item}>· {item}</li>)}</ul></div>}
                  {detailsTour.exclusions?.length > 0 && <div><h4 className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--status-cancelled)]">Not included</h4><ul className="mt-2 space-y-1 text-sm leading-6 text-[var(--text-primary)]">{detailsTour.exclusions.map((item) => <li key={item}>· {item}</li>)}</ul></div>}
                  {detailsTour.rules?.ageLimit && <p className="text-sm text-[#59635b]"><strong>Age limits:</strong> {detailsTour.rules.ageLimit}</p>}
                  {detailsTour.rules?.whatToBring?.length > 0 && <p className="text-sm text-[#59635b]"><strong>What to bring:</strong> {detailsTour.rules.whatToBring.join(", ")}</p>}
                  {detailsTour.cancellationPolicy && <p className="text-sm text-[#59635b]"><strong>Cancellation policy:</strong> {detailsTour.cancellationPolicy} ({detailsTour.cancellationRefundPercentage}% refund)</p>}
                  {detailsTour.meetingPoint?.name && <p className="text-sm text-[#59635b]"><strong>Meeting point:</strong> {detailsTour.meetingPoint.name}{detailsTour.meetingPoint.country ? `, ${detailsTour.meetingPoint.country}` : ""}</p>}
                </section>
              )}
              <section className="mb-7 border-y border-[var(--border-subtle)] py-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="font-serif text-2xl">Ratings & reviews</h3>
                    <p className="mt-1 text-sm text-[#7a7b75]">
                      See what other travelers thought about this trip.
                    </p>
                  </div>
                  {Number.isFinite(reviewAverage) && (
                    <div className="text-left sm:text-right">
                      <p className="text-xl font-semibold text-[#8a6838]">
                        {reviewAverage.toFixed(1)} <span aria-hidden="true">★</span>
                      </p>
                      <p className="text-xs text-[#7a7b75]">
                        {tourReviews.length || detailsTour.reviewCount || 0}{" "}
                        {(tourReviews.length || detailsTour.reviewCount || 0) === 1 ? "review" : "reviews"}
                      </p>
                    </div>
                  )}
                </div>
                {isLoadingReviews && (
                  <p className="mt-4 text-sm text-[#7a7b75]" role="status">
                    Loading reviews...
                  </p>
                )}
                {!isLoadingReviews && reviewError && (
                  <p className="mt-4 rounded-lg bg-[#fff0ec] px-3 py-2 text-sm text-[#a13e2b]">
                    {reviewError}
                  </p>
                )}
                {!isLoadingReviews && !reviewError && !tourReviews.length && (
                  <p className="mt-4 text-sm text-[#7a7b75]">
                    No customer reviews have been posted for this trip yet.
                  </p>
                )}
                {!isLoadingReviews && !reviewError && tourReviews.length > 0 && (
                  <>
                    <div className="mt-5">
                      <p className="text-sm font-semibold text-[#59635b]">Filter by rating</p>
                      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filter reviews by rating">
                        <button
                          type="button"
                          onClick={() => setReviewRatingFilter("all")}
                          aria-pressed={reviewRatingFilter === "all"}
                          className={`rounded-full border px-3 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47] ${
                            reviewRatingFilter === "all"
                              ? "border-[#315b47] bg-[#315b47] text-white"
                              : "border-[#dfe7df] bg-white text-[#59635b] hover:bg-[#f5f8f4]"
                          }`}
                        >
                          All
                        </button>
                        {[5, 4, 3, 2, 1].map((rating) => (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => setReviewRatingFilter(String(rating))}
                            aria-label={`Filter reviews by ${rating} ${rating === 1 ? "star" : "stars"}`}
                            aria-pressed={reviewRatingFilter === String(rating)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47] ${
                              reviewRatingFilter === String(rating)
                                ? "border-[#315b47] bg-[#315b47] text-white"
                                : "border-[#dfe7df] bg-white text-[#59635b] hover:bg-[#f5f8f4]"
                            }`}
                          >
                            <span aria-hidden="true" className="text-[#c49555]">★</span>
                            {rating}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div
                      className="mt-5 grid gap-x-8 gap-y-2 sm:grid-cols-2"
                      role="img"
                      aria-label={`Review ratings distribution: ${reviewRatingDistribution.map(({ rating, count }) => `${rating} stars, ${count}`).join("; ")}`}
                    >
                      {reviewRatingDistribution.map(({ rating, count }) => (
                        <div key={rating} className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs">
                          <span className="whitespace-nowrap text-[#59635b]">
                            {rating} <span aria-hidden="true" className="text-[#c49555]">★</span>
                          </span>
                          <div className="h-2 overflow-hidden rounded-full bg-[#edf0eb]">
                            <div
                              className="h-full rounded-full bg-[#c49555] transition-[width]"
                              style={{ width: `${(count / maxReviewRatingCount) * 100}%` }}
                            />
                          </div>
                          <span className="text-right tabular-nums text-[#7a7b75]">{count}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {reviewVoteLoadError && (
                  <p role="status" className="mt-4 text-xs text-[#a13e2b]">
                    {reviewVoteLoadError}
                  </p>
                )}
                {!isLoadingReviews && tourReviews.length > 0 && !filteredTourReviews.length && (
                  <p className="mt-4 text-sm text-[#7a7b75]">
                    No {reviewRatingFilter}-star reviews yet.
                  </p>
                )}
                {!isLoadingReviews && filteredTourReviews.length > 0 && (
                  <div className="mt-4 space-y-4">
                    {filteredTourReviews.map((review) => {
                      const cannotVote =
                        (user && review.userId === user.uid)
                        || isOwnedByCurrentUser(detailsTour || {});
                      const voteDisabled =
                        reviewVotePending[review.id] || cannotVote;
                      const voteDisabledTitle = cannotVote
                        ? review.userId === user?.uid
                          ? "You cannot vote on your own review."
                          : "The operator of this tour cannot vote on its reviews."
                        : undefined;
                      return (
                        <article key={review.id} className="border-t border-[#edf0eb] pt-4 first:border-t-0 first:pt-0">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold">
                            {review.customerName || review.userName || "Traveler"}
                          </p>
                          <p className="text-sm tracking-wide text-[#c49555]" aria-label={`${review.rating} out of 5 stars`}>
                            {"★".repeat(Number(review.rating))}
                          </p>
                        </div>
                        {review.comment && (
                          <p className="mt-2 text-sm leading-6 text-[#686b64]">
                            {review.comment}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => toggleReviewVoteForReview(review, "helpful")}
                            disabled={voteDisabled}
                            aria-label={`Mark review helpful, ${Math.max(0, Number(review.helpfulCount) || 0)} votes`}
                            aria-pressed={reviewVotes[review.id] === "helpful"}
                            title={voteDisabledTitle}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              reviewVotes[review.id] === "helpful"
                                ? "border-[#315b47] bg-[#edf5ee] text-[#315b47]"
                                : "border-[#dfe7df] text-[#718078] hover:bg-[#f5f8f4]"
                            }`}
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                            >
                              <path
                                d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8a3 3 0 0 1 2 3l-1 5h5a3 3 0 0 1 3 3l-1.5 6a3 3 0 0 1-3 2H7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            {reviewVotePending[review.id]
                              ? "Saving..."
                              : `Helpful · ${Math.max(0, Number(review.helpfulCount) || 0)}`}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleReviewVoteForReview(review, "notHelpful")}
                            disabled={voteDisabled}
                            aria-label={`Mark review not helpful, ${Math.max(0, Number(review.notHelpfulCount) || 0)} votes`}
                            aria-pressed={reviewVotes[review.id] === "notHelpful"}
                            title={voteDisabledTitle}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              reviewVotes[review.id] === "notHelpful"
                                ? "border-[#a24a43] bg-[#fff1ef] text-[#a24a43]"
                                : "border-[#dfe7df] text-[#718078] hover:bg-[#f5f8f4]"
                            }`}
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                            >
                              <path
                                d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8a3 3 0 0 0 2-3l-1-5h5a3 3 0 0 0 3-3l-1.5-6a3 3 0 0 0-3-2H7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            {reviewVotePending[review.id]
                              ? "Saving..."
                              : `Not helpful · ${Math.max(0, Number(review.notHelpfulCount) || 0)}`}
                          </button>
                          {reviewVoteErrors[review.id] && (
                            <p role="status" className="mt-2 text-xs text-[#a13e2b]">
                              {reviewVoteErrors[review.id]}
                            </p>
                          )}
                        </div>
                        {user && (
                          <div className="mt-3">
                            {reportedReviewIds.includes(review.id) ? (
                              <p className="text-xs text-[#718078]">Report submitted</p>
                            ) : reportingReviewId === review.id ? (
                              <div>
                                <p className="text-xs text-[#7a7b75]">
                                  Report this review as inappropriate or inaccurate?
                                </p>
                                <div className="mt-2 flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => reportReview(review)}
                                    className="rounded-lg bg-[#fff1ef] px-3 py-2 text-xs font-semibold text-[#a24a43]"
                                  >
                                    Submit report
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setReportingReviewId(null)}
                                    className="rounded-lg border border-[#dfe7df] px-3 py-2 text-xs font-semibold text-[#718078]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReportingReviewId(review.id)}
                                className="text-xs font-semibold text-[#718078] underline decoration-dotted underline-offset-2"
                              >
                                Report review
                              </button>
                            )}
                          </div>
                        )}
                        {reviewDate(review) && (
                          <p className="mt-2 text-xs text-[#9a9b93]">
                            {reviewDate(review).toLocaleDateString("en-PH", {
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}
                          </p>
                        )}
                        </article>
                      );
                    })}
                  </div>
                )}
                {reviewReportMessage && (
                  <p role="status" className="mt-4 text-sm text-[#315b47]">
                    {reviewReportMessage}
                  </p>
                )}
              </section>
              </div>
              {isTourPage && (
                <aside className="sticky top-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sticky)] sm:p-7">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">Booking summary</p>
                  <h3 className="mt-3 font-serif text-3xl leading-[1.08]">Your departure</h3>
                  <dl className="mt-5 border-t border-[var(--border-subtle)]">
                    <div className="grid grid-cols-[1fr_auto] border-b border-[var(--border-subtle)] py-3">
                      <dt className="text-xs text-[var(--text-muted)]">Departure</dt>
                      <dd className="font-mono text-xs text-[var(--text-primary)]">{detailsTour.date ? formatDepartureDate(detailsTour.date) : "Date to be announced"}</dd>
                    </div>
                    <div className="grid grid-cols-[1fr_auto] border-b border-[var(--border-subtle)] py-3">
                      <dt className="text-xs text-[var(--text-muted)]">Duration</dt>
                      <dd className="font-mono text-xs text-[var(--text-primary)]">{detailsTour.days || 1} {(detailsTour.days || 1) === 1 ? "day" : "days"}</dd>
                    </div>
                  </dl>
                  <div className="mt-5">
                    <p className="text-xs text-[var(--text-muted)]">Starting from</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">{peso.format(getPackageStartingPrice(detailsTour))}<span className="ml-1 text-sm font-normal text-[var(--text-muted)]">/ adult</span></p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsTour(null);
                      handleBook(detailsTour);
                    }}
                    disabled={detailsBookingDisabled}
                    title={
                      bookingRestriction
                      || (isOwnedByCurrentUser(detailsTour)
                        ? "You cannot book a package you manage."
                        : undefined)
                    }
                    className="mt-6 w-full rounded-[8px] bg-[var(--accent-primary)] px-5 py-3.5 text-[13px] font-semibold text-white transition hover:bg-[#0C4A4A] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {detailsBookingButtonLabel}
                  </button>
                </aside>
              )}
            </div>
            {!isTourPage && <button
              type="button"
              onClick={() => {
                setDetailsTour(null);
                handleBook(detailsTour);
              }}
              disabled={detailsBookingDisabled}
              className="mt-7 w-full rounded-[8px] bg-[var(--accent-primary)] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#0C4A4A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {detailsBookingButtonLabel}
            </button>}
          </section>
        </div>
      )}
      <Footer />
      {bookingTour && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#20231f]/45 px-5 py-8">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-title"
            className="w-full max-w-lg rounded-2xl bg-[#fcfaf6] p-6 shadow-2xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[2px] text-[#71866f]">
                  Book your trip
                </p>
                <h2 id="booking-title" className="mt-2 font-serif text-3xl">
                  {bookingTour.name}
                </h2>
                <p className="mt-2 text-sm text-[#7a7b75]">
                  {bookingTour.place} · {bookingTour.date || "Date to be confirmed"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close booking form"
                onClick={() => setBookingTour(null)}
                className="text-2xl leading-none text-[#686b64]"
              >
                ×
              </button>
            </div>
            {isLoadingCustomerBookings ? (
              <p className="mt-5 rounded-xl bg-[#f0f3ef] px-4 py-3 text-sm text-[#596b58]" role="status">
                Checking your existing bookings...
              </p>
            ) : existingDepartureBooking ? (
              <div className="mt-5 rounded-xl bg-[#fff5e5] px-4 py-3 text-sm text-[#76541f]">
                <p className="font-semibold">
                  You already have an active booking for this departure.
                </p>
                <p className="mt-1">
                  A second booking for the same tour and date is not allowed.
                </p>
                <Link
                  to="/bookings"
                  onClick={() => setBookingTour(null)}
                  className="mt-2 inline-block font-semibold underline underline-offset-2"
                >
                  View my bookings
                </Link>
              </div>
            ) : customerBookingsError ? (
              <p className="mt-5 rounded-xl bg-[#f0f3ef] px-4 py-3 text-sm text-[#596b58]">
                {customerBookingsError}
              </p>
            ) : null}
            <form onSubmit={handleBookingSubmit} className="mt-7 space-y-5">
              {Number.isFinite(Number(bookingTour.adultPrice)) ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Adults
                    <input name="adults" type="number" min="1" max="20" step="1" defaultValue="1" required className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 outline-none focus:border-[#66816c]" />
                    <span className="mt-1 block text-xs text-[#7a7b75]">{peso.format(Number(bookingTour.adultPrice))} each</span>
                  </label>
                  <label className="block text-sm font-medium">
                    Children
                    <input name="children" type="number" min="0" max="19" step="1" defaultValue="0" className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 outline-none focus:border-[#66816c]" />
                    <span className="mt-1 block text-xs text-[#7a7b75]">{peso.format(Number(bookingTour.childPrice ?? bookingTour.adultPrice))} each</span>
                  </label>
                  <p className="text-xs text-[#7a7b75] sm:col-span-2">
                    Fees and discounts are included in the final total. Price preview for 2 adults + 1 child: {peso.format(calculatePackageTotal(bookingTour, 2, 1))}.
                  </p>
                </div>
              ) : (
                <label className="block text-sm font-medium">
                  Number of guests
                  <input name="guests" type="number" min="1" max="20" defaultValue="1" required className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 outline-none focus:border-[#66816c]" />
                </label>
              )}
              <label className="block text-sm font-medium">
                Notes (optional)
                <textarea
                  name="notes"
                  rows="3"
                  placeholder="Anything we should know?"
                  className="mt-2 w-full resize-none rounded-xl border border-[#dfe7df] bg-white px-4 py-3 outline-none focus:border-[#66816c]"
                />
              </label>
              <div className="flex items-center justify-between border-t border-[#e4e2db] pt-5">
                <span className="text-sm text-[#7a7b75]">
                  Price:{" "}
                  <strong className="text-base text-[#20231f]">
                    {peso.format(getPackageStartingPrice(bookingTour))}
                  </strong>{" "}
                  / adult
                </span>
                <button
                  type="submit"
                  disabled={isLoadingCustomerBookings || Boolean(existingDepartureBooking)}
                  className="rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#244936] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {existingDepartureBooking
                    ? "Already booked"
                    : "Continue to payment"}
                </button>
              </div>
              {bookingError && (
                <p role="alert" className="text-sm text-[#a13e2b]">
                  {bookingError}
                </p>
              )}
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default Customer;
