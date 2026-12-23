import { useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signOut,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth";
import {
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";
import { getAuthActionSettings } from "../../services/firebase/authActions.js";
import { notifySuccess } from "../../utils/notifications.js";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";

const googleProvider = new GoogleAuthProvider();
const passwordRequirements =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

function GoogleLogo() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M21.35 12.27c0-.78-.07-1.53-.22-2.25H12v4.26h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.15c1.85-1.7 2.9-4.2 2.9-7.4Z"
        fill="#4285F4"
      />
      <path
        d="M12 21.99c2.65 0 4.87-.88 6.49-2.38l-3.15-2.45c-.88.59-2.01.94-3.34.94-2.56 0-4.73-1.73-5.51-4.06H3.23v2.53A9.8 9.8 0 0 0 12 21.99Z"
        fill="#34A853"
      />
      <path
        d="M6.49 14.04a5.9 5.9 0 0 1 0-3.76V7.75H3.23a9.98 9.98 0 0 0 0 8.82l3.26-2.53Z"
        fill="#FBBC05"
      />
      <path
        d="M12 6.22c1.44 0 2.73.5 3.75 1.48l2.81-2.81C16.87 3.3 14.65 2.01 12 2.01a9.8 9.8 0 0 0-8.77 5.74l3.26 2.53C7.27 7.95 9.44 6.22 12 6.22Z"
        fill="#EA4335"
      />
    </svg>
  );
}

async function syncUserProfile(user, role, nameFields = {}) {
  const profile = {
    name: user.displayName || "",
    email: user.email || "",
    emailLower: (user.email || "").toLowerCase(),
    provider: user.providerData[0]?.providerId || "password",
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (nameFields.firstName) {
    profile.firstName = nameFields.firstName;
    profile.lastName = nameFields.lastName || "";
    profile.middleName = deleteField();
  }
  if (role) {
    profile.role = role;
    profile.status = "Active";
  }
  await setDoc(doc(db, "users", user.uid), profile, { merge: true });
}

async function isSuspended(user) {
  const profileSnapshot = await getDoc(doc(db, "users", user.uid));
  const status = profileSnapshot.data()?.status;
  return typeof status === "string" && status.toLowerCase() === "suspended";
}

const authErrorMessages = {
  "auth/account-exists-with-different-credential":
    "An account with this email already exists using a different sign-in method. Log in with that method first.",
  "auth/app-not-authorized":
    "This app is not authorized to use Firebase Authentication. Check the Firebase project configuration.",
  "auth/cancelled-popup-request":
    "Another Google sign-in window is already open. Finish or close it, then try again.",
  "auth/configuration-not-found":
    "Firebase Authentication is not configured for this project. In Firebase Console, open Authentication and complete setup, then enable the Google provider and set a support email.",
  "auth/credential-already-in-use":
    "This Google account is already linked to another account.",
  "auth/email-already-in-use":
    "An account with this email already exists. Try logging in instead.",
  "auth/invalid-api-key":
    "Firebase Authentication is misconfigured. Check the Firebase API key in the app configuration.",
  "auth/invalid-credential":
    "Invalid email or password credentials.",
  "auth/wrong-password": "Invalid email or password credentials.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/network-request-failed":
    "A network error interrupted sign-in. Check your connection and try again.",
  "auth/operation-not-allowed":
    "Google sign-in is not enabled for this Firebase project. Enable the Google provider in Firebase Authentication settings.",
  "auth/operation-not-supported-in-this-environment":
    "Google sign-in is not supported in this browser environment. Open the site in a standard browser window.",
  "auth/popup-closed-by-user":
    "The Google sign-in window was closed before finishing.",
  "auth/popup-blocked":
    "Your browser blocked the Google sign-in window. Allow pop-ups and try again.",
  "auth/too-many-requests":
    "Too many attempts. Please wait a moment and try again.",
  "auth/unauthorized-domain":
    "This website domain is not authorized for Firebase sign-in. Add the current domain to Firebase Authentication’s authorized domains.",
  "auth/weak-password":
    "Choose a password with at least 8 characters, including uppercase, lowercase, a number, and a special character.",
};

function getAuthErrorMessage(error) {
  const code = error?.code;
  return (
    authErrorMessages[code] ??
    `We could not complete that request. Please try again. (${code || "unknown Firebase error"})`
  );
}

function AuthModal({ initialMode = "signup", onClose }) {
  const [mode, setMode] = useState(initialMode);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const googleSignInInProgress = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    if (mode === "reset") {
      await handlePasswordReset();
      return;
    }

    const nameFields = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    };
    const fullName = [nameFields.firstName, nameFields.lastName]
      .filter(Boolean)
      .join(" ");
    if (mode === "signup" && (!nameFields.firstName || !nameFields.lastName)) {
      setErrorMessage("Please enter your first and last name.");
      return;
    }

    if (mode === "signup" && !passwordRequirements.test(password)) {
      setErrorMessage(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
      );
      return;
    }
    if (mode === "signup" && password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === "signup") {
        const credential = await createUserWithEmailAndPassword(
          auth,
          email,
          password,
        );
        await updateProfile(credential.user, { displayName: fullName });
        await sendEmailVerification(credential.user, getAuthActionSettings());
        await syncUserProfile(
          { ...credential.user, displayName: fullName },
          "Customer",
          nameFields,
        );
        void recordActivity(
          credential.user,
          "account_created",
          "Created an account; email verification pending",
        ).catch((error) =>
          console.error("Unable to record account activity:", error),
        );
        await signOut(auth);
        setConfirmationSent(true);
        notifySuccess("Account created. Verification email sent.");
        return;
      } else {
        const credential = await signInWithEmailAndPassword(
          auth,
          email,
          password,
        );
        if (await isSuspended(credential.user)) {
          await signOut(auth);
          setErrorMessage(
            "This account has been suspended. Please contact an administrator.",
          );
          return;
        }
        if (!credential.user.emailVerified) {
          await sendEmailVerification(
            credential.user,
            getAuthActionSettings(),
          );
          await signOut(auth);
          setErrorMessage(
            "Please confirm your email first. A new confirmation link was sent to your email.",
          );
          return;
        }
        await syncUserProfile(credential.user);
      }
      void recordActivity(
        auth.currentUser,
        isSignup ? "account_created" : "logged_in",
        isSignup ? "Created an account" : "Logged in",
      ).catch((error) => console.error("Unable to record auth activity:", error));
      window.dispatchEvent(new Event("auth-profile-updated"));
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: {
            message: isSignup
              ? "Account created. Check your email to verify your address."
              : `Logged in as ${auth.currentUser?.displayName || auth.currentUser?.email}.`,
          },
        }),
      );
      onClose();
    } catch (error) {
      console.error("Email/password authentication failed:", error);
      if (auth.currentUser) {
        await signOut(auth).catch((signOutError) =>
          console.error("Unable to clear incomplete login:", signOutError),
        );
      }
      setErrorMessage(getAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    if (googleSignInInProgress.current) return;

    setErrorMessage("");
    setIsSubmitting(true);
    googleSignInInProgress.current = true;

    let removeFocusListener = () => {};
    let focusTimer;
    const popupClosed = new Promise((resolve) => {
      const handleFocus = () => {
        focusTimer = window.setTimeout(() => {
          removeFocusListener();
          resolve({ cancelled: true });
        }, 300);
      };
      removeFocusListener = () =>
        window.removeEventListener("focus", handleFocus);
      window.addEventListener("focus", handleFocus, { once: true });
    });

    try {
      const popupResult = signInWithPopup(auth, googleProvider).then(
        (credential) => ({ credential }),
      );
      const result = await Promise.race([popupResult, popupClosed]);
      if (result.cancelled) {
        setErrorMessage("");
        return;
      }

      removeFocusListener();
      window.clearTimeout(focusTimer);
      const credential = result.credential;
      if (await isSuspended(credential.user)) {
        await signOut(auth);
        setErrorMessage(
          "This account has been suspended. Please contact an administrator.",
        );
        return;
      }
      await syncUserProfile(credential.user);
      void recordActivity(credential.user, "logged_in", "Logged in with Google").catch(
        (error) => console.error("Unable to record auth activity:", error),
      );
      window.dispatchEvent(new Event("auth-profile-updated"));
      window.dispatchEvent(
        new CustomEvent("auth-notification", {
          detail: {
            message: `Logged in as ${credential.user.displayName || credential.user.email}.`,
          },
        }),
      );
      onClose();
    } catch (error) {
      if (error?.code === "auth/popup-closed-by-user") {
        setErrorMessage("");
      } else {
        console.error("Google authentication failed:", error);
        setErrorMessage(getAuthErrorMessage(error));
      }
    } finally {
      removeFocusListener();
      window.clearTimeout(focusTimer);
      googleSignInInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  async function handlePasswordReset() {
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email, getAuthActionSettings());
      setResetSent(true);
    } catch (error) {
      console.error("Unable to send password reset email:", error);
      setErrorMessage(
        error.code === "auth/user-not-found"
          ? "No account was found with that email address."
          : "We could not send the password reset email. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const isSignup = mode === "signup";
  const isReset = mode === "reset";

  return (
    <div
      className="modal-scrollbar-hidden fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-[#182226]/55 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <section
        aria-labelledby="auth-title"
        aria-modal="true"
        className={`relative my-auto w-full max-w-md overflow-y-auto overscroll-contain rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-7 shadow-[var(--shadow-sticky)] ${
          isReset
            ? "max-h-[calc(100dvh-2rem)] sm:px-7 sm:pb-7"
            : isSignup
              ? "h-[min(720px,calc(100dvh-2rem))] sm:p-10"
              : "max-h-[calc(100dvh-2rem)] sm:px-7 sm:pb-7"
        }`}
        role="dialog"
      >
        <button
          aria-label="Close"
          title="Close"
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full text-[#666b62] transition hover:bg-[#eeece5] hover:text-[#20231f]"
          disabled={isSubmitting}
          onClick={onClose}
          type="button"
        >
          <CloseIcon aria-hidden="true" />
        </button>

        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#66816c]">
          Account access
        </p>
        <h2
          id="auth-title"
          className="font-serif text-3xl font-semibold tracking-tight text-[#20231f]"
        >
          {isSignup
            ? "Create your account"
            : mode === "reset"
              ? "Reset your password"
              : "Welcome back"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[#686d64]">
          {isSignup
            ? "Create an account to request bookings and track their status."
            : mode === "reset"
              ? "Enter your registered email and we will send you a secure reset link."
              : "Sign in to manage bookings and account updates."}
        </p>

        {mode !== "reset" && <button
          className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm font-semibold text-[#30342e] transition hover:bg-[#f6f4ee] disabled:cursor-wait disabled:opacity-60"
          disabled={isSubmitting}
          onClick={handleGoogleSignIn}
          type="button"
        >
          <GoogleLogo />
          Continue with Google
        </button>}

        {mode !== "reset" && <div className="my-6 flex items-center gap-4 text-xs text-[#888b83]">
          <span className="h-px flex-1 bg-[#e7e4dc]" />
          or continue with email
          <span className="h-px flex-1 bg-[#e7e4dc]" />
        </div>}

        {confirmationSent ? (
          <div className="mt-7 rounded-xl border border-[#cfe2d2] bg-[#eef7ef] p-4 text-center">
            <p className="text-sm font-semibold text-[#315b47]">
              Email confirmation sent to {email}.
            </p>
            <p className="mt-2 text-sm leading-6 text-[#5d6f61]">
              Confirm your email address using the link we sent, then log in to
              continue.
            </p>
          </div>
        ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {isSignup && (
            <>
              <label className="block text-sm font-medium text-[#41463f]">
                First Name
                <input
                  autoComplete="given-name"
                  className="mt-2 w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="First name"
                  required
                  type="text"
                  value={firstName}
                />
              </label>
              <label className="block text-sm font-medium text-[#41463f]">
                Last Name
                <input
                  autoComplete="family-name"
                  className="mt-2 w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
                  onChange={(event) => setLastName(event.target.value)}
                  placeholder="Last name"
                  required
                  type="text"
                  value={lastName}
                />
              </label>
            </>
          )}
          <label className="block text-sm font-medium text-[#41463f]">
            Email address
            <input
              autoComplete="email"
              className="mt-2 w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </label>
          {mode !== "reset" && <label className="block text-sm font-medium text-[#41463f]">
            Password
            <span className="group relative mt-2 block">
              <input
                autoComplete={isSignup ? "new-password" : "current-password"}
                className="w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 pr-12 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
                minLength={isSignup ? 8 : undefined}
                onChange={(event) => setPassword(event.target.value)}
                pattern={isSignup ? passwordRequirements.source : undefined}
                placeholder="Your password"
                required
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute inset-y-0 right-3 hidden items-center text-[#718078] hover:text-[#315b47] group-focus-within:flex"
              >
                {showPassword ? (
                  <VisibilityOffIcon fontSize="small" />
                ) : (
                  <VisibilityIcon fontSize="small" />
                )}
              </button>
            </span>
          </label>}
          {isSignup && (
            <label className="block text-sm font-medium text-[#41463f]">
              Confirm password
              <span className="group relative mt-2 block">
                <input
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-[#dedbd2] bg-white px-4 py-3 pr-12 text-sm outline-none transition placeholder:text-[#a3a59e] focus:border-[#66816c] focus:ring-2 focus:ring-[#66816c]/15"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Confirm your password"
                  required
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                />
                <button
                  type="button"
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  onClick={() =>
                    setShowConfirmPassword((visible) => !visible)
                  }
                  className="absolute inset-y-0 right-3 hidden items-center text-[#718078] hover:text-[#315b47] group-focus-within:flex"
                >
                  {showConfirmPassword ? (
                    <VisibilityOffIcon fontSize="small" />
                  ) : (
                    <VisibilityIcon fontSize="small" />
                  )}
                </button>
              </span>
            </label>
          )}
          {isSignup && (
            <p className="text-xs leading-5 text-[#7a7b75]">
              Use at least 8 characters with one uppercase letter, one lowercase
              letter, one number, and one special character.
            </p>
          )}

          {errorMessage && (
            <p
              aria-live="polite"
              className="rounded-lg bg-[#fff0ec] px-3 py-2 text-sm text-[#a13e2b]"
              role="alert"
            >
              {errorMessage}
            </p>
          )}

          <button
            className="w-full rounded-xl bg-[#315b47] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#244936] disabled:cursor-wait disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting
              ? "Please wait…"
              : isSignup
                ? "Create account"
                : mode === "reset"
                  ? "Send reset email"
                  : "Log in"}
          </button>
        </form>
        )}
        {!isSignup && (
          <div className="mt-4 text-center">
            {resetSent ? (
              <p className="text-sm text-[#315b47]">
                Reset email sent to {email}. Check your inbox for the secure
                password reset link.
              </p>
            ) : !isReset && (
              <button
                type="button"
                onClick={() => {
                  setMode("reset");
                  setPassword("");
                  setErrorMessage("");
                }}
                disabled={isSubmitting}
                className="text-sm font-semibold text-[#315b47] underline-offset-4 hover:underline disabled:opacity-50"
              >
                Forgot your password?
              </button>
            )}
          </div>
        )}

        <p className="mt-6 text-center text-sm text-[#686d64]">
          {isSignup ? "Already have an account?" : "New to elsewhere?"}{" "}
          <button
            className="font-semibold text-[#315b47] underline-offset-4 hover:underline"
            disabled={isSubmitting}
            onClick={() => {
              setMode(isSignup || isReset ? "login" : "signup");
              setErrorMessage("");
              setConfirmationSent(false);
              setResetSent(false);
            }}
            type="button"
          >
            {isSignup || isReset ? "Log in" : "Create an account"}
          </button>
        </p>
      </section>
    </div>
  );
}

export default AuthModal;
