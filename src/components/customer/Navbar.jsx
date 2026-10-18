import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../../firebase/firebase.js";
import AuthModal from "./AuthModal.jsx";
import Icon from "../Icon.jsx";
import LogoutModal from "../LogoutModal.jsx";
import ProfileSettings from "../ProfileSettings.jsx";
import logo from "../../assets/logo.jpg";
import { recordActivity } from "../../firebase/activity.js";

function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authMode, setAuthMode] = useState(null);
  const [user, setUser] = useState(null);
  const [signOutError, setSignOutError] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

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
    <header className="relative z-20 border-b border-[#eae7e0]">
      <div className="mx-auto flex h-19 max-w-360 items-center justify-between px-5 sm:px-8 lg:px-14">
        <a
          href="/"
          aria-label="Elsewhere home"
          className="flex items-center gap-2.5"
        >
          <img src={logo} alt="" className="h-9 w-9 rounded-full object-cover" />
          <span className="font-serif text-[25px] font-semibold tracking-[-1.1px]">
            elsewhere
          </span>
        </a>

        <nav className="hidden items-center gap-9 text-[13px] font-medium text-[#565a53] md:flex">
          <a href="/#experiences" className="transition hover:text-[#315b47]">
            Find a trip
          </a>
          <a href="/#how-it-works" className="transition hover:text-[#315b47]">
            How it works
          </a>
          <a href="/#our-story" className="transition hover:text-[#315b47]">
            Our story
          </a>
        </nav>

        <div className="hidden items-center gap-6 md:flex">
          {user ? (
            <>
              <a
                href="/bookings"
                className="text-[13px] font-medium text-[#565a53] transition hover:text-[#315b47]"
              >
                My bookings
              </a>
              <span className="max-w-36 truncate text-[13px] font-medium text-[#565a53]">
                {user.displayName || user.email}
              </span>
              <button
                className="cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium text-[#565a53] transition-colors hover:text-[#315b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
                onClick={() => setShowProfileSettings(true)}
                type="button"
              >
                Settings
              </button>
              <button
                className="cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium text-[#565a53] transition-colors hover:text-[#315b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
                onClick={() => setShowLogoutModal(true)}
                type="button"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <button
                className="text-[13px] font-medium text-[#565a53] transition hover:text-[#315b47]"
                onClick={() => setAuthMode("login")}
                type="button"
              >
                Log in
              </button>
              <button
                className="rounded-full border border-[#315b47] px-5 py-3 text-[13px] font-semibold text-[#315b47] transition hover:bg-[#eef2ed]"
                onClick={() => setAuthMode("signup")}
                type="button"
              >
                Sign up
              </button>
            </>
          )}
          <a
            href="/trips"
            className="rounded-full bg-[#315b47] px-5 py-3 text-[13px] font-semibold text-white transition hover:bg-[#244936]"
          >
            Explore trips
          </a>
        </div>

        <button
          type="button"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e7e4dc] md:hidden"
        >
          <Icon name={mobileMenuOpen ? "close" : "menu"} />
        </button>
      </div>
      {mobileMenuOpen && (
        <nav className="absolute left-0 right-0 top-full flex flex-col gap-5 border-b border-[#eae7e0] bg-[#fcfaf6] px-6 py-6 text-sm font-medium shadow-lg md:hidden">
          <a href="/#experiences" onClick={closeMenu}>
            Find a trip
          </a>
          <a href="/#how-it-works" onClick={closeMenu}>
            How it works
          </a>
          <a href="/#our-story" onClick={closeMenu}>
            Our story
          </a>
          {user ? (
            <>
              <a href="/bookings" onClick={closeMenu}>
                My bookings
              </a>
              <span className="truncate text-[#686d64]">
                {user.displayName || user.email}
              </span>
              <button
                className="cursor-pointer rounded-md px-2 py-2 text-left transition-colors hover:text-[#315b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
                onClick={() => {
                  setShowProfileSettings(true);
                  closeMenu();
                }}
                type="button"
              >
                Settings
              </button>
              <button
                className="cursor-pointer rounded-md px-2 py-2 text-left transition-colors hover:text-[#315b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b47]"
                onClick={() => setShowLogoutModal(true)}
                type="button"
              >
                Log out
              </button>
            </>
          ) : (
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
          )}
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
        <AuthModal initialMode={authMode} onClose={() => setAuthMode(null)} />
      )}
      {showLogoutModal && (
        <LogoutModal
          isSubmitting={isSigningOut}
          onCancel={() => setShowLogoutModal(false)}
          onConfirm={handleSignOut}
        />
      )}
      {showProfileSettings && user && (
        <ProfileSettings
          user={user}
          onClose={() => setShowProfileSettings(false)}
        />
      )}
    </header>
  );
}

export default Navbar;
