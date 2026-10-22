import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from "firebase/auth";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { deleteField, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../services/firebase/firebase.js";

const passwordRequirements =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/;

const passwordRules = [
  { label: "At least 8 characters", test: (value) => value.length >= 8 },
  { label: "One uppercase letter", test: (value) => /[A-Z]/.test(value) },
  { label: "One lowercase letter", test: (value) => /[a-z]/.test(value) },
  { label: "One number", test: (value) => /\d/.test(value) },
  {
    label: "One special character",
    test: (value) => /[^A-Za-z\d]/.test(value),
  },
];

function AuthAction() {
  const location = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const params = new URLSearchParams(location.search);
  const mode = params.get("mode");
  const code = params.get("oobCode");

  useEffect(() => {
    let redirectTimer;
    async function processAction() {
      if (!mode || !code) {
        setStatus("error");
        setMessage("This authentication link is incomplete or invalid.");
        return;
      }
      try {
        if (mode === "resetPassword") {
          setEmail(await verifyPasswordResetCode(auth, code));
          setStatus("reset");
        } else {
          await checkActionCode(auth, code);
          await applyActionCode(auth, code);
          if (mode === "verifyAndChangeEmail" && auth.currentUser) {
            await setDoc(
              doc(db, "users", auth.currentUser.uid),
              {
                email: auth.currentUser.email || "",
                emailLower: (auth.currentUser.email || "").toLowerCase(),
                pendingEmail: deleteField(),
                pendingEmailLower: deleteField(),
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          }
          setStatus("success");
          setMessage(
            mode === "verifyAndChangeEmail"
              ? "Your email address was changed successfully."
              : "Your email address has been verified successfully.",
          );
          window.dispatchEvent(new Event("auth-profile-updated"));
          redirectTimer = window.setTimeout(() => {
            navigate("/", { replace: true });
          }, 1800);
        }
      } catch (error) {
        console.error("Unable to process authentication action:", error);
        setStatus("error");
        setMessage(
          error.code === "auth/expired-action-code"
            ? "This link has expired. Please request a new one."
            : "This link is invalid or has already been used.",
        );
      }
    }
    processAction();
    return () => window.clearTimeout(redirectTimer);
  }, [code, mode, navigate]);

  async function handleReset(event) {
    event.preventDefault();
    if (!passwordRequirements.test(password)) {
      setMessage(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }
    try {
      await confirmPasswordReset(auth, code, password);
      setStatus("success");
      setMessage("Your password was reset successfully. You can now log in.");
    } catch (error) {
      console.error("Unable to reset password:", error);
      setStatus("error");
      setMessage(
        error.code === "auth/expired-action-code"
          ? "This link has expired. Please request a new one."
          : "We could not reset your password. Please request a new link.",
      );
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fcfaf6] p-5">
      <section className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#66816c]">
          elsewhere
        </p>
        <h1 className="mt-3 font-serif text-3xl font-semibold text-[#20231f]">
          {status === "reset" ? "Reset your password" : "Account confirmation"}
        </h1>
        {status === "loading" && (
          <p className="mt-4 text-sm text-[#686d64]">Checking your link...</p>
        )}
        {status === "reset" && (
          <form onSubmit={handleReset} className="mt-6 space-y-4 text-left">
            <p className="text-sm text-[#686d64]">
              Create a new password for {email}.
            </p>
            <label
              htmlFor="new-password"
              className="block text-sm font-semibold text-[#20231f]"
            >
              New password
            </label>
            <input
              id="new-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="New password"
              className="w-full rounded-xl border border-[#dedbd2] px-4 py-3 outline-none focus:border-[#315b47]"
              minLength={8}
              autoComplete="new-password"
              required
            />
            <ul className="space-y-1 text-xs text-[#686d64]" aria-label="Password requirements">
              {passwordRules.map((rule) => (
                <li
                  key={rule.label}
                  className={rule.test(password) ? "text-[#315b47]" : ""}
                >
                  {rule.test(password) ? "✓" : "○"} {rule.label}
                </li>
              ))}
            </ul>
            <label
              htmlFor="confirm-new-password"
              className="block text-sm font-semibold text-[#20231f]"
            >
              Re-enter new password
            </label>
            <input
              id="confirm-new-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter new password"
              className="w-full rounded-xl border border-[#dedbd2] px-4 py-3 outline-none focus:border-[#315b47]"
              minLength={8}
              autoComplete="new-password"
              required
            />
            {message && <p className="text-sm text-[#a24a43]">{message}</p>}
            <button className="w-full rounded-xl bg-[#315b47] px-4 py-3 font-semibold text-white">
              Reset password
            </button>
          </form>
        )}
        {status === "success" && (
          <p className="mt-4 text-sm text-[#315b47]">{message}</p>
        )}
        {status === "error" && (
          <p role="alert" className="mt-4 text-sm text-[#a24a43]">
            {message}
          </p>
        )}
        {status !== "loading" && (
          <Link
            to="/"
            className="mt-6 inline-block font-semibold text-[#315b47] underline-offset-4 hover:underline"
          >
            Return to elsewhere
          </Link>
        )}
      </section>
    </main>
  );
}

export default AuthAction;
