import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "../../services/firebase/firebase.js";
import Icon from "../common/Icon.jsx";
import BrandMark from "../common/BrandMark.jsx";
import LogoutModal from "../common/LogoutModal.jsx";
import { recordActivity } from "../../services/firebase/activity.js";
import { getUserDisplayName } from "../../utils/adminUtils.js";
import { getBookingNotificationHistory } from "../../utils/bookingNotificationHistory.js";
import { getOperatorApplicationNotifications } from "../../utils/operatorApplicationNotifications.js";

const AuthModal = lazy(() => import("./AuthModal.jsx"));

function bookingNotificationTimestamp(booking) {
  return getBookingNotificationHistory(booking).reduce(
    (latest, event) => Math.max(latest, event.createdAt.getTime()),
    0,
  );
}

function operatorApplicationNotificationTimestamp(profile) {
  return getOperatorApplicationNotifications(profile).reduce(
    (latest, notification) => Math.max(latest, notification.createdAt.getTime()),
    0,
  );
}

function readCachedNavigationRole() {
  try {
    const cachedSession = JSON.parse(
      sessionStorage.getItem("customer-nav-session") || "null",
    );
    return typeof cachedSession?.uid === "string"
      && typeof cachedSession?.role === "string"
      ? cachedSession
      : null;
  } catch (error) {
    console.warn("Unable to read cached customer navigation role:", error);
    return null;
  }
}

function Navbar() {
  const { pathname: currentPath } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authMode, setAuthMode] = useState(null);
  const [user, setUser] = useState(() => auth.currentUser || undefined);
  const [tokenRole, setTokenRole] = useState(
    () => readCachedNavigationRole()?.role || "",
  );
  const [profileState, setProfileState] = useState(null);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(
    () =>
      onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser);
        if (!currentUser) {
          sessionStorage.removeItem("customer-nav-session");
          setTokenRole("");
          setHasUnreadNotifications(false);
        } else {
          const cachedSession = readCachedNavigationRole();
          setTokenRole(
            cachedSession?.uid === currentUser.uid
              ? cachedSession.role
              : sessionStorage.getItem(`customer-nav-role-${currentUser.uid}`) || "",
          );
        }
        setProfileState(null);
      }),
    [],
  );

  useEffect(() => {
    let isCurrent = true;
    if (!user) return undefined;
    user
      .getIdTokenResult()
      .then((token) => {
        if (isCurrent) {
          setTokenRole(String(token.claims.role || "").trim().toLowerCase());
        }
      })
      .catch((error) => {
        console.error("Unable to load account role for homepage navigation:", error);
      });
    return () => {
      isCurrent = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    return onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) =>
        setProfileState({
          uid: user.uid,
          profile: snapshot.exists() ? snapshot.data() : null,
        }),
      (error) => console.error("Unable to load customer profile:", error),
    );
  }, [user]);

  useEffect(() => {
    if (
      !user
      || currentPath === "/notifications"
      || profileState?.uid !== user.uid
    ) {
      return;
    }

    const latestNotification = getOperatorApplicationNotifications(
      profileState.profile,
    ).at(-1);
    if (!latestNotification) return;

    const notificationKey =
      `${latestNotification.status}-${latestNotification.createdAt.getTime()}`;
    const storageKey = `operator-application-notification-shown-${user.uid}`;
    try {
      if (localStorage.getItem(storageKey) === notificationKey) return;
      localStorage.setItem(storageKey, notificationKey);
    } catch (error) {
      console.error("Unable to save operator application notification state:", error);
    }

    window.dispatchEvent(
      new CustomEvent("auth-notification", {
        detail: { message: latestNotification.message },
      }),
    );
  }, [user, currentPath, profileState]);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    const bookingsQuery = query(
      collection(db, "bookings"),
      where("userId", "==", user.uid),
    );
    const lastSeenKey = `customer-notifications-last-seen-${user.uid}`;
    return onSnapshot(
      bookingsQuery,
      (snapshot) => {
        const latestNotification = snapshot.docs.reduce(
          (latest, booking) =>
            Math.max(latest, bookingNotificationTimestamp(booking.data())),
          operatorApplicationNotificationTimestamp(
            profileState?.uid === user.uid ? profileState.profile : null,
          ),
        );
        let lastSeen = 0;
        try {
          lastSeen = Number(localStorage.getItem(lastSeenKey) || 0);
        } catch (error) {
          console.error("Unable to read notification state:", error);
        }

        if (currentPath === "/notifications") {
          if (latestNotification > lastSeen) {
            try {
              localStorage.setItem(lastSeenKey, String(latestNotification));
            } catch (error) {
              console.error("Unable to save notification state:", error);
            }
          }
          setHasUnreadNotifications(false);
          return;
        }

        setHasUnreadNotifications(latestNotification > lastSeen);
      },
      (error) => console.error("Unable to load notification badge:", error),
    );
  }, [user, currentPath, profileState]);

  useEffect(() => {
    function openAuth(event) {
      setAuthMode(event.detail?.mode || "login");
    }
    window.addEventListener("open-auth", openAuth);
    return () => window.removeEventListener("open-auth", openAuth);
  }, []);

  function closeMenu() {
    setMobileMenuOpen(false);
  }

  const displayName =
    (profileState?.uid && profileState.uid === user?.uid
      ? getUserDisplayName(profileState.profile)
      : "") ||
    user?.displayName ||
    user?.email;
  const userRole = String(
    profileState && profileState.uid === user?.uid
      ? profileState.profile?.role || tokenRole
      : tokenRole,
  ).trim().toLowerCase();
  useEffect(() => {
    if (!user || !userRole) return;
    sessionStorage.setItem(`customer-nav-role-${user.uid}`, userRole);
    sessionStorage.setItem(
      "customer-nav-session",
      JSON.stringify({ uid: user.uid, role: userRole }),
    );
  }, [user, userRole]);

  const isAdmin =
    userRole === "admin" || user?.email?.toLowerCase() === "admin@elsewhere.com";
  const isOperator = [
    "staff",
    "tour operator",
    "tour_operator",
    "operator",
  ].includes(userRole);
  const dashboardHref = isAdmin ? "/admin" : isOperator ? "/staff" : "";
  const canApplyToHost =
    user &&
    !["admin", "staff", "tour operator", "tour_operator", "operator"].includes(
      userRole,
    );
  const operatorApplicationStatus =
    profileState && profileState.uid === user?.uid
      ? profileState.profile?.operatorApplicationStatus
      : "";
  const initials = String(displayName || user?.email || "Traveler")
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  const linkClass = (path) =>
    `whitespace-nowrap border-b pb-1 text-[13px] transition ${
      currentPath === path
    ? "border-[var(--accent-primary)] font-semibold text-[var(--accent-primary)]"
    : "border-transparent font-medium text-[var(--text-primary)] hover:border-[var(--border-subtle)] hover:text-[var(--accent-primary)]"
    }`;

  async function handleSignOut() {
    setSignOutError("");
    setIsSigningOut(true);
    try {
      if (auth.currentUser) {
        await recordActivity(auth.currentUser, "logged_out", "Logged out").catch(
          (error) => console.error("Unable to record logout activity:", error),
        );
      }
      await signOut(auth);
      setShowLogoutModal(false);
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: { message: "You have been logged out successfully." },
        }),
      );
    } catch {
      setSignOutError("We could not log you out. Please try again.");
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <header className="relative z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-base)]">
      <div className="mx-auto flex min-h-19 max-w-360 items-center justify-between gap-4 px-5 py-2 sm:px-8 lg:px-14">
        <Link
          to="/"
          aria-label="Elsewhere home"
          className="flex w-fit shrink-0 items-center gap-2.5"
        >
          <BrandMark className="h-9 w-9 shrink-0" />
          <span className="font-serif text-[25px] font-semibold tracking-[-1.1px]">
            elsewhere
          </span>
        </Link>
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-7 lg:flex"
        >
          <Link to="/" className={linkClass("/")}>Home</Link>
          <Link to="/trips" className={linkClass("/trips")}>Explore Trips</Link>
          <Link to="/booking-guide" className={linkClass("/booking-guide")}>Booking Guide</Link>
          <Link to="/about" className={linkClass("/about")}>About</Link>
          <Link to="/bookings" className={linkClass("/bookings")}>My Bookings</Link>
          {dashboardHref && (
            <Link to={dashboardHref} className={linkClass(dashboardHref)}>
              Dashboard
            </Link>
          )}
        </nav>
        <div className="hidden min-w-44 items-center justify-end gap-3 lg:flex">
          {user ? (
            <>
              <Link
                to="/notifications"
                aria-label={
                  hasUnreadNotifications
                    ? "Notifications, unread updates"
                    : "Notifications"
                }
                title="Notifications"
                className={`relative flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-[#f1eee7] ${currentPath === "/notifications" ? "text-[#315b47]" : "text-[#565a53]"}`}
              >
                <Icon name="notifications" size={22} />
                {hasUnreadNotifications && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-[#fcfaf6] bg-red-600"
                  />
                )}
              </Link>
              <details className="group relative">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-[#ece8df] bg-white py-1 pl-1 pr-2.5 shadow-sm transition hover:border-[#d9d2c4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47] [&::-webkit-details-marker]:hidden">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f1c875] text-[10px] font-bold text-[#5b4824]">
                    {initials}
                  </span>
                  <span className="max-w-28 truncate text-xs font-semibold text-[#343a32]">
                    {displayName}
                  </span>
                  <Icon
                    name="chevronDown"
                    size={17}
                    className="text-[#7b8179] transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="absolute right-0 top-full z-40 mt-2 w-52 rounded-xl border border-[#ece8df] bg-white p-1.5 shadow-lg">
                  <Link
                    to="/profile"
                    className="block rounded-lg px-3 py-2.5 text-sm text-[#424a40] hover:bg-[#f6f6f1]"
                  >
                    Profile settings
                  </Link>
                  {canApplyToHost && (
                    <Link
                      to="/operator-application"
                      className="block rounded-lg px-3 py-2.5 text-sm text-[#424a40] hover:bg-[#f6f6f1]"
                    >
                      {operatorApplicationStatus === "Pending"
                        ? "Application pending"
                        : "Become a host"}
                    </Link>
                  )}
                  <button
                    className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-[#a24a43] hover:bg-[#fff3ef]"
                    onClick={() => setShowLogoutModal(true)}
                    type="button"
                  >
                    Log out
                  </button>
                </div>
              </details>
            </>
          ) : user === null ? (
            <>
              <button
                className="rounded-full p-2 text-[#565a53] transition hover:bg-[#f1eee7]"
                onClick={() => setAuthMode("login")}
                type="button"
              >
                <Icon name="notifications" size={22} />
              </button>
              <button
                className="text-[13px] font-medium text-[#565a53] transition hover:text-[#315b47]"
                onClick={() => setAuthMode("login")}
                type="button"
              >
                Log in
              </button>
              <button
                className="rounded-[8px] border border-[var(--accent-primary)] px-4 py-2.5 text-[13px] font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--bg-subtle)]"
                onClick={() => setAuthMode("signup")}
                type="button"
              >
                Sign up
              </button>
            </>
          ) : null}
        </div>

        <button
          type="button"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e7e4dc] lg:hidden"
        >
          <Icon name={mobileMenuOpen ? "close" : "menu"} />
        </button>
      </div>
      {mobileMenuOpen && (
        <nav aria-label="Mobile navigation" className="absolute left-0 right-0 top-full flex flex-col gap-4 border-b border-[#eae7e0] bg-[#fcfaf6] px-6 py-6 text-sm font-medium shadow-lg lg:hidden">
          <Link to="/" onClick={closeMenu} className={linkClass("/")}>Home</Link>
          <Link to="/trips" onClick={closeMenu} className={linkClass("/trips")}>
            Explore Trips
          </Link>
          <Link
            to="/booking-guide"
            onClick={closeMenu}
            className={linkClass("/booking-guide")}
          >
            Booking Guide
          </Link>
          <Link to="/about" onClick={closeMenu} className={linkClass("/about")}>
            About
          </Link>
          <Link to="/bookings" onClick={closeMenu} className={linkClass("/bookings")}>
            My Bookings
          </Link>
          {dashboardHref && (
            <Link to={dashboardHref} onClick={closeMenu} className={linkClass(dashboardHref)}>
              Dashboard
            </Link>
          )}
          {user ? (
            <>
              <Link
                to="/notifications"
                onClick={closeMenu}
                aria-label={
                  hasUnreadNotifications
                    ? "Notifications, unread updates"
                    : "Notifications"
                }
                className="flex items-center gap-2 text-[#565a53]"
              >
                <span className="relative flex">
                  <Icon name="notifications" size={20} />
                  {hasUnreadNotifications && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#fcfaf6] bg-red-600"
                    />
                  )}
                </span>
                Notifications
              </Link>
              <details className="group w-fit">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-[#ece8df] bg-white py-1 pl-1 pr-3 text-left shadow-sm [&::-webkit-details-marker]:hidden">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f1c875] text-[10px] font-bold text-[#5b4824]">
                    {initials}
                  </span>
                  <span className="max-w-40 truncate text-xs font-semibold text-[#343a32]">
                    {displayName}
                  </span>
                  <Icon
                    name="chevronDown"
                    size={17}
                    className="text-[#7b8179] transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="mt-2 flex w-52 flex-col rounded-xl border border-[#ece8df] bg-white p-1.5 shadow-sm">
                  <Link
                    to="/profile"
                    onClick={closeMenu}
                    className="rounded-lg px-3 py-2.5 text-sm text-[#424a40] hover:bg-[#f6f6f1]"
                  >
                    Profile settings
                  </Link>
                  {canApplyToHost && (
                    <Link
                      to="/operator-application"
                      onClick={closeMenu}
                      className="rounded-lg px-3 py-2.5 text-sm text-[#424a40] hover:bg-[#f6f6f1]"
                    >
                      {operatorApplicationStatus === "Pending"
                        ? "Application pending"
                        : "Become a host"}
                    </Link>
                  )}
                  <button
                    className="rounded-lg px-3 py-2.5 text-left text-sm text-[#a24a43] hover:bg-[#fff3ef]"
                    onClick={() => setShowLogoutModal(true)}
                    type="button"
                  >
                    Log out
                  </button>
                </div>
              </details>
            </>
          ) : user === null ? (
            <>
              <button
                className="text-left"
                onClick={() => {
                  setAuthMode("login");
                  closeMenu();
                }}
                type="button"
              >
                Log in
              </button>
              <button
                className="text-left font-semibold text-[#315b47]"
                onClick={() => {
                  setAuthMode("signup");
                  closeMenu();
                }}
                type="button"
              >
                Sign up
              </button>
            </>
          ) : null}
        </nav>
      )}
      {signOutError && (
        <p
          className="absolute right-5 top-full z-30 mt-2 rounded-lg bg-[#fff0ec] px-3 py-2 text-sm text-[#a13e2b]"
          role="alert"
        >
          {signOutError}
        </p>
      )}
      {authMode && (
        <Suspense fallback={null}>
          <AuthModal initialMode={authMode} onClose={() => setAuthMode(null)} />
        </Suspense>
      )}
      {showLogoutModal && (
        <LogoutModal
          isSubmitting={isSigningOut}
          onCancel={() => setShowLogoutModal(false)}
          onConfirm={handleSignOut}
        />
      )}
    </header>
  );
}

export default Navbar;
