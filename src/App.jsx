import Customer from "./pages/customer/CustomerPage.jsx";
import CustomerBookings from "./pages/customer/CustomerBookingsPage.jsx";
import CustomerNotifications from "./pages/customer/CustomerNotificationsPage.jsx";
import CustomerProfile from "./pages/customer/CustomerProfilePage.jsx";
import OperatorApplicationPage from "./pages/customer/OperatorApplicationPage.jsx";
import Payment from "./pages/customer/PaymentPage.jsx";
import Admin from "./pages/admin/AdminPage.jsx";
import Staff from "./pages/staff/StaffPage.jsx";
import AuthAction from "./pages/AuthAction.jsx";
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
import { useEffect, useState } from "react";
import { auth, db } from "./services/firebase/firebase.js";

function App() {
  const [user, setUser] = useState(undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const [currentPath, setCurrentPath] = useState(window.location.pathname);
  const [notification, setNotification] = useState("");

  useEffect(() => {
    let authCheckId = 0;
    let unsubscribeProfile;
    const isAuthActionPath = () =>
      window.location.pathname.startsWith("/auth/action");

    async function resolveAuthState(currentUser) {
      const checkId = ++authCheckId;
      if (!currentUser) {
        setUser(null);
        setIsAdmin(false);
        setIsStaff(false);
        setAuthResolved(true);
        if (
          window.location.pathname.startsWith("/admin") ||
          window.location.pathname.startsWith("/staff")
        ) {
          window.history.replaceState({}, "", "/");
          setCurrentPath("/");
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
        if (isAuthActionPath()) {
          return;
        }
        if (admin && !window.location.pathname.startsWith("/admin")) {
          window.history.replaceState({}, "", "/admin");
          setCurrentPath("/admin");
        } else if (staff && !window.location.pathname.startsWith("/staff")) {
          window.history.replaceState({}, "", "/staff");
          setCurrentPath("/staff");
        } else if (
          !admin &&
          !staff &&
          (window.location.pathname.startsWith("/admin") ||
            window.location.pathname.startsWith("/staff"))
        ) {
          window.history.replaceState({}, "", "/");
          setCurrentPath("/");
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
  }, []);

  useEffect(() => {
    function showNotification(event) {
      setNotification(event.detail.message);
      window.setTimeout(() => setNotification(""), 4000);
    }
    window.addEventListener("auth-notification", showNotification);
    return () =>
      window.removeEventListener("auth-notification", showNotification);
  }, []);

  const page = currentPath.startsWith("/auth/action") ? (
    <AuthAction />
  ) : currentPath.startsWith("/operator-application") ? (
    <OperatorApplicationPage />
  ) : currentPath.startsWith("/profile") ? (
    <CustomerProfile />
  ) : currentPath.startsWith("/notifications") ? (
    <CustomerNotifications />
  ) : currentPath.startsWith("/payment") ? (
    <Payment user={user} />
  ) : currentPath.startsWith("/bookings") ? (
    <CustomerBookings />
  ) : currentPath.startsWith("/staff") ? (
    !authResolved ? null : user && isStaff ? <Staff user={user} /> : <Customer />
  ) : currentPath.startsWith("/admin") ? (
    !authResolved ? null : user && isAdmin ? (
      <Admin />
    ) : (
      <Customer />
    )
  ) : (
    <Customer />
  );

  return (
    <>
      {page}
      {notification && (
        <p
          className="fixed bottom-5 right-5 z-60 rounded-xl bg-[#315b47] px-4 py-3 text-sm font-medium text-white shadow-lg"
          role="status"
        >
          {notification}
        </p>
      )}
    </>
  );
}

export default App;
