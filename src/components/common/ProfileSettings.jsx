import { useEffect, useState } from "react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import { db } from "../../services/firebase/firebase.js";
import { recordActivity } from "../../services/firebase/activity.js";
import { getAuthActionSettings } from "../../services/firebase/authActions.js";

function ProfileSettings({ user, onClose, embedded = false }) {
  const [name, setName] = useState(user.displayName || "");
  const [email, setEmail] = useState(user.email || "");
  const [phone, setPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      try {
        const profile = await getDoc(doc(db, "users", user.uid));
        const profileData = profile.data();
        setName(profileData?.name || user.displayName || "");
        setPhone(profileData?.phone || "");
      } catch (error) {
        console.error("Unable to load profile details:", error);
        setErrorMessage("We could not load your profile details.");
      }
    }
    loadProfile();
  }, [user.displayName, user.uid]);

  useEffect(() => {
    if (embedded) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape" && !isSaving && !isChangingPassword) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [embedded, isChangingPassword, isSaving, onClose]);

  async function handlePasswordChange(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    if (!user.providerData.some(({ providerId }) => providerId === "password")) {
      setErrorMessage("Password changes are unavailable for social sign-in accounts.");
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z\d]/.test(newPassword)
    ) {
      setErrorMessage(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("New passwords do not match.");
      return;
    }
    setIsChangingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(
        user.email,
        currentPassword,
      );
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      void recordActivity(user, "password_changed", "Changed account password").catch(
        (error) => console.error("Unable to record password activity:", error),
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage("Your password was changed successfully.");
    } catch (error) {
      console.error("Unable to change password:", error);
      setErrorMessage(
        error.code === "auth/invalid-credential"
          ? "The current password is incorrect."
          : "We could not change your password. Please try again.",
      );
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      setErrorMessage("Please enter your name.");
      return;
    }

    setIsSaving(true);
    try {
      const emailChanged = trimmedEmail !== (user.email || "");
      if (trimmedName !== (user.displayName || "")) {
        await updateProfile(user, { displayName: trimmedName });
      }
      if (emailChanged) {
        await verifyBeforeUpdateEmail(
          user,
          trimmedEmail,
          getAuthActionSettings(),
        );
      }
      await setDoc(
        doc(db, "users", user.uid),
        {
          name: trimmedName,
          email: emailChanged ? user.email || "" : trimmedEmail,
          phone: trimmedPhone,
          updatedAt: serverTimestamp(),
          ...(emailChanged ? { pendingEmail: trimmedEmail } : {}),
        },
        { merge: true },
      );
      window.dispatchEvent(new Event("auth-profile-updated"));
      void recordActivity(user, "profile_updated", "Updated profile information").catch(
        (error) => console.error("Unable to record profile activity:", error),
      );
      setSuccessMessage(
        emailChanged
          ? "Profile updated. Check the new email address to confirm the change."
          : "Your profile was updated successfully.",
      );
    } catch (error) {
      console.error("Unable to update profile:", error);
      setErrorMessage(
        error.code === "auth/requires-recent-login"
          ? "For security, please log out and log in again before changing your email."
          : "We could not update your profile. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }

  }

  const content = (
      <section
        aria-labelledby="profile-settings-title"
        className={`w-full rounded-3xl p-6 ${
          embedded
            ? "max-w-7xl border border-[#e3e9e3] bg-white shadow-sm"
            : "max-h-[90vh] max-w-lg overflow-y-auto bg-[#fcfaf6] shadow-2xl [&::-webkit-scrollbar]:hidden"
        }`}
        style={embedded ? undefined : { scrollbarWidth: "none", msOverflowStyle: "none" }}
        role={embedded ? undefined : "dialog"}
        aria-modal={embedded ? undefined : "true"}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 id="profile-settings-title" className="text-2xl font-bold">
              Profile settings
            </h2>
            <p className="mt-1 text-sm text-[#7a8780]">
              Keep your account information up to date.
            </p>
          </div>
          {!embedded && <button
            type="button"
            aria-label="Close profile settings"
            onClick={onClose}
            className="rounded-full p-2 text-[#718078] hover:bg-[#edf5ee]"
          >
            <CloseIcon aria-hidden="true" />
          </button>}
        </div>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-[#394d3d]">
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
              required
            />
          </label>
          <label className="block text-sm font-semibold text-[#394d3d]">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
              required
            />
          </label>
          <label className="block text-sm font-semibold text-[#394d3d]">
            Phone number
            <input
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 font-normal outline-none focus:border-[#315b47]"
            />
          </label>
          {errorMessage && (
            <p role="alert" className="text-sm text-[#a24a43]">
              {errorMessage}
            </p>
          )}
          {successMessage && (
            <p role="status" className="text-sm text-[#315b47]">
              {successMessage}
            </p>
          )}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isSaving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
        <form onSubmit={handlePasswordChange} className="mt-8 border-t border-[#e5e5dd] pt-6">
          <h3 className="text-lg font-bold">Change password</h3>
          <p className="mt-1 text-sm text-[#7a8780]">
            Verify your current password before choosing a new one.
          </p>
          <div className="mt-4 space-y-4">
            <div className="relative">
              <input
                type={showCurrentPassword ? "text" : "password"}
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  if (!event.target.value) setShowCurrentPassword(false);
                }}
                placeholder="Current password"
                aria-label="Current password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 pr-12 outline-none focus:border-[#315b47]"
                required
              />
              {currentPassword && (
                <button
                  type="button"
                  aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                  onClick={() => setShowCurrentPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-3 flex items-center text-[#718078] hover:text-[#315b47]"
                >
                  {showCurrentPassword ? (
                    <VisibilityOffIcon fontSize="small" />
                  ) : (
                    <VisibilityIcon fontSize="small" />
                  )}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  if (!event.target.value) setShowNewPassword(false);
                }}
                placeholder="New password"
                aria-label="New password"
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 pr-12 outline-none focus:border-[#315b47]"
                required
              />
              {newPassword && (
                <button
                  type="button"
                  aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  onClick={() => setShowNewPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-3 flex items-center text-[#718078] hover:text-[#315b47]"
                >
                  {showNewPassword ? (
                    <VisibilityOffIcon fontSize="small" />
                  ) : (
                    <VisibilityIcon fontSize="small" />
                  )}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (!event.target.value) setShowConfirmPassword(false);
                }}
                placeholder="Confirm new password"
                aria-label="Confirm new password"
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 pr-12 outline-none focus:border-[#315b47]"
                required
              />
              {confirmPassword && (
                <button
                  type="button"
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-3 flex items-center text-[#718078] hover:text-[#315b47]"
                >
                  {showConfirmPassword ? (
                    <VisibilityOffIcon fontSize="small" />
                  ) : (
                    <VisibilityIcon fontSize="small" />
                  )}
                </button>
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isChangingPassword}
                className="rounded-full bg-[#315b47] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {isChangingPassword ? "Changing..." : "Change password"}
              </button>
            </div>
          </div>
        </form>
      </section>
  );

  return embedded ? (
    content
  ) : (
    <div
      className="modal-scrollbar-hidden fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#20231f]/55 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !isSaving &&
          !isChangingPassword
        ) {
          onClose();
        }
      }}
    >
      {content}
    </div>
  );
}

export default ProfileSettings;
