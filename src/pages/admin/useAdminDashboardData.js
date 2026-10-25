import { useCallback, useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import {
  loadOperatorApplications,
} from "../../services/operatorApplications.js";
import { auth, db } from "../../services/firebase/firebase.js";

const ADMIN_COLLECTIONS = [
  "tourPackages",
  "users",
  "bookings",
  "activities",
  "reviews",
  "reviewReports",
  "contactMessages",
];

function useAdminDashboardData(section) {
  const [data, setData] = useState({
    tourPackages: [],
    categories: [],
    users: [],
    bookings: [],
    activities: [],
    reviews: [],
    reviewReports: [],
    contactMessages: [],
  });
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [activitiesLoaded, setActivitiesLoaded] = useState(false);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);
  const [operatorApplications, setOperatorApplications] = useState([]);
  const [operatorApplicationsError, setOperatorApplicationsError] = useState("");
  const [isLoadingApplications, setIsLoadingApplications] = useState(true);
  const [updatingApplicationUserId, setUpdatingApplicationUserId] = useState(null);

  useEffect(() => {
    const unsubscribers = ADMIN_COLLECTIONS.map((name) =>
      onSnapshot(
        collection(db, name),
        (snapshot) => {
          setData((current) => ({
            ...current,
            [name]: snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })),
          }));
          if (name === "activities") setActivitiesLoaded(true);
          if (name === "bookings") setBookingsLoaded(true);
          setLoading(false);
        },
        (error) => {
          console.error(`Unable to load ${name}:`, error);
          setErrorMessage(
            `Unable to load ${name}. Check your Firestore rules.`,
          );
          setLoading(false);
        },
      ),
    );
    const categoriesUnsubscribe = onSnapshot(
      collection(db, "categories"),
      (snapshot) => {
        setData((current) => ({
          ...current,
          categories: snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          })),
        }));
      },
      (error) => {
        console.error("Unable to load tour categories:", error);
        setErrorMessage(
          "Unable to load tour categories. Check your Firestore rules.",
        );
      },
    );
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      categoriesUnsubscribe();
    };
  }, []);

  const refreshOperatorApplications = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const applications = await loadOperatorApplications(auth.currentUser);
      setOperatorApplications(applications);
      setOperatorApplicationsError("");
    } catch (error) {
      console.error("Unable to load operator applications:", error);
      setOperatorApplicationsError(
        error.message || "Unable to load operator applications.",
      );
    } finally {
      setIsLoadingApplications(false);
    }
  }, []);

  useEffect(() => {
    if (!["Operators", "Host Applications"].includes(section)) return undefined;
    void Promise.resolve().then(refreshOperatorApplications);
    const intervalId = window.setInterval(refreshOperatorApplications, 30000);
    return () => window.clearInterval(intervalId);
  }, [section, refreshOperatorApplications]);

  return {
    data,
    setData,
    errorMessage,
    setErrorMessage,
    loading,
    activitiesLoaded,
    bookingsLoaded,
    operatorApplications,
    setOperatorApplications,
    operatorApplicationsError,
    setOperatorApplicationsError,
    isLoadingApplications,
    setIsLoadingApplications,
    updatingApplicationUserId,
    setUpdatingApplicationUserId,
    refreshOperatorApplications,
  };
}

export default useAdminDashboardData;
