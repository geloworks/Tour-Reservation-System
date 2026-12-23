import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "./services/firebase/firebase.js";

const Customer = lazy(() => import("./pages/customer/CustomerPage.jsx"));
const CustomerBookings = lazy(() => import("./pages/customer/CustomerBookingsPage.jsx"));
const CustomerNotifications = lazy(() => import("./pages/customer/CustomerNotificationsPage.jsx"));
const CustomerProfile = lazy(() => import("./pages/customer/CustomerProfilePage.jsx"));
const OperatorApplicationPage = lazy(() => import("./pages/customer/OperatorApplicationPage.jsx"));
const Payment = lazy(() => import("./pages/customer/PaymentPage.jsx"));
const Admin = lazy(() => import("./pages/admin/AdminPage.jsx"));
const Staff = lazy(() => import("./pages/staff/StaffPage.jsx"));
const AuthAction = lazy(() => import("./pages/AuthAction.jsx"));
const InfoPage = lazy(() => import("./pages/InfoPage.jsx"));

function App() {
  const [user, setUser] = useState(undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const [notification, setNotification] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = useRef(location.pathname);

  useLayoutEffect(() => {
    currentPath.current = location.pathname;
    document.documentElement.style.overflowAnchor = "none";
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const resetId = window.requestAnimationFrame(() => {
      document.documentElement.style.overflowAnchor = "";
    });
    return () => window.cancelAnimationFrame(resetId);
  }, [location.pathname]);

  useEffect(() => {
    let authCheckId = 0;
    let unsubscribeProfile;

    async function resolveAuthState(currentUser) {
      const checkId = ++authCheckId;
      if (!currentUser) {
        setUser(null);
        setIsAdmin(false);
        setIsStaff(false);
        setAuthResolved(true);
        if (
          currentPath.current.startsWith("/admin") ||
          currentPath.current.startsWith("/staff")
        ) {
          navigate("/", { replace: true });
        }
        return;
      }

      try {
        const requiresEmailVerification =
          currentUser.providerData.some(
            ({ providerId }) => providerId === "password",
          ) && !currentUser.emailVerified;
        if (requiresEmailVerification) {
          await signOut(auth);
          setUser(null);
          setIsAdmin(false);
          setIsStaff(false);
          setAuthResolved(true);
          return;
        }
        const [token, profileSnapshot] = await Promise.all([
          currentUser.getIdTokenResult(),
          getDoc(doc(db, "users", currentUser.uid)),
        ]);
        if (checkId !== authCheckId) return;

        const userProfile = profileSnapshot.data() || {};
        let role = userProfile.role;
        if (!role && currentUser.email) {
          try {
            const matchingProfiles = await getDocs(
              query(
                collection(db, "users"),
                where("email", "==", currentUser.email),
              ),
            );
            role = matchingProfiles.docs.find(
              (profile) => profile.data().role,
            )?.data().role;
          } catch (profileLookupError) {
            console.warn("Unable to look up the account role by email:", profileLookupError);
          }
        }
        const status = String(userProfile.status || "").trim().toLowerCase();

        if (status === "suspended") {
          await signOut(auth);
          setUser(null);
          setIsAdmin(false);
          setIsStaff(false);
          setAuthResolved(true);
          window.dispatchEvent(
            new CustomEvent("auth-notification", {
              detail: {
                message: "This account has been suspended. Please contact an administrator.",
              },
            }),
          );
          return;
        }

        const admin =
          token.claims.role === "admin" ||
          String(role || "")
            .trim()
            .toLowerCase() === "admin" ||
          currentUser.email?.toLowerCase() === "admin@elsewhere.com";
        const staffRoles = ["staff", "tour operator", "tour_operator", "operator"];
        const staff =
          !admin &&
          (staffRoles.includes(
            String(token.claims.role || "").trim().toLowerCase(),
          ) ||
            staffRoles.includes(String(role || "").trim().toLowerCase()));

        setUser(currentUser);
        setIsAdmin(admin);
        setIsStaff(staff);
        setAuthResolved(true);
        if (currentPath.current.startsWith("/auth/action")) {
          return;
        }
        if (
          !admin &&
          !staff &&
          (currentPath.current.startsWith("/admin") ||
            currentPath.current.startsWith("/staff"))
        ) {
          navigate("/", { replace: true });
        }
      } catch (error) {
        if (checkId !== authCheckId) return;
        console.error("Unable to load the signed-in user profile:", error);
        setUser(currentUser);
        setIsAdmin(false);
        setIsStaff(false);
        setAuthResolved(true);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      unsubscribeProfile?.();
      unsubscribeProfile = undefined;
      void resolveAuthState(currentUser);
      if (currentUser) {
        unsubscribeProfile = onSnapshot(
          doc(db, "users", currentUser.uid),
          () => void resolveAuthState(currentUser),
          (error) =>
            console.error("Unable to watch the signed-in user profile:", error),
        );
      }
    });
    const handleProfileUpdate = () => resolveAuthState(auth.currentUser);
    window.addEventListener("auth-profile-updated", handleProfileUpdate);
    return () => {
      unsubscribe();
      unsubscribeProfile?.();
      window.removeEventListener("auth-profile-updated", handleProfileUpdate);
    };
  }, [navigate]);

  useEffect(() => {
    let notificationTimer;
    function showNotification(event) {
      setNotification(event.detail.message);
      window.clearTimeout(notificationTimer);
      notificationTimer = window.setTimeout(() => setNotification(""), 4000);
    }
    window.addEventListener("auth-notification", showNotification);
    return () => {
      window.removeEventListener("auth-notification", showNotification);
      window.clearTimeout(notificationTimer);
    };
  }, []);

  return (
    <>
      <Suspense
        fallback={
          <div
            className="flex min-h-screen items-center justify-center bg-[#fcfaf6] text-sm text-[#718078]"
            role="status"
          >
            Loading Elsewhere...
          </div>
        }
      >
        <Routes>
          <Route path="/auth/action" element={<AuthAction />} />
          <Route path="/operator-application" element={<OperatorApplicationPage />} />
          <Route path="/profile" element={<CustomerProfile />} />
          <Route path="/notifications" element={<CustomerNotifications />} />
          <Route path="/payment" element={<Payment user={user} />} />
          <Route path="/bookings" element={<CustomerBookings />} />
          <Route path="/about" element={<InfoPage />} />
          <Route path="/cancellation-policy" element={<InfoPage />} />
          <Route path="/booking-guide" element={<Navigate to="/about" replace />} />
          <Route
            path="/staff/*"
            element={
              !authResolved ? null : user && isStaff ? (
                <Staff user={user} />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route
            path="/admin/*"
            element={
              !authResolved ? null : user && isAdmin ? (
                <Admin />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
          <Route path="/tour/:tourId" element={<Customer />} />
          <Route path="/trips" element={<Customer />} />
          <Route path="/" element={<Customer />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      {notification && (
        <p
          className="fixed bottom-5 right-5 z-60 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--accent-primary)] px-4 py-3 text-sm font-medium text-white shadow-[var(--shadow-sticky)]"
          role="status"
        >
          {notification}
        </p>
      )}
    </>
  );
}

export default App;
