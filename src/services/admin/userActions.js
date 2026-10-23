import {
  addDoc,
  collection,
  deleteField,
  doc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { auth, db } from "../firebase/firebase.js";
import { updateAdminUserProfile } from "../operatorApplications.js";
import { notifySuccess } from "../../utils/notifications.js";

export function createAdminUserActions({
  editingUser,
  setEditingUser,
  setErrorMessage,
  logAdminActivity,
}) {
  async function saveUser(event) {
    event.preventDefault();
    setErrorMessage("");
    if (
      editingUser &&
      (editingUser.id === auth.currentUser?.uid ||
        ["admin", "administrator"].includes(
          String(editingUser.role || "").trim().toLowerCase(),
        ))
    ) {
      setErrorMessage("Admin accounts cannot be changed from User Management.");
      return false;
    }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const firstName = String(form.get("firstName") || "").trim();
    const lastName = String(form.get("lastName") || "").trim();
    if (!firstName || !lastName) {
      setErrorMessage("Please enter the user's first and last name.");
      return false;
    }
    const user = {
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      email: form.get("email"),
      role: form.get("role"),
      status: form.get("status"),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingUser) {
        await updateAdminUserProfile(auth.currentUser, editingUser.id, {
          firstName,
          lastName,
          email: user.email,
          role: user.role,
          status: user.status,
        });
      }
      else {
        await addDoc(collection(db, "users"), {
          ...user,
          provider: "admin-created",
          createdAt: serverTimestamp(),
        });
      }
      logAdminActivity(
        editingUser ? "user_updated" : "user_created",
        `${editingUser ? "Updated" : "Created"} user: ${user.name || user.email}`,
      );
      notifySuccess(
        `User ${editingUser ? "updated" : "created"} successfully.`,
      );
      setEditingUser(null);
      formElement.reset();
      return true;
    } catch (error) {
      console.error("Unable to save user:", error);
      setErrorMessage(
        error?.message || "Unable to save the user profile. Please try again.",
      );
      return false;
    }
  }

  async function archiveUser(user) {
    try {
      await updateDoc(doc(db, "users", user.id), {
        status: "Archived",
        statusBeforeArchive: user.status || "Active",
        archivedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "user_archived",
        `Archived user: ${user.name || user.email || user.id}`,
      );
      notifySuccess("User archived successfully.");
      if (editingUser?.id === user.id) setEditingUser(null);
      return true;
    } catch (error) {
      console.error("Unable to archive user:", error);
      setErrorMessage(
        "Unable to archive the user profile. Check your Firestore permissions.",
      );
      return false;
    }
  }

  async function unarchiveUser(user) {
    try {
      await updateDoc(doc(db, "users", user.id), {
        status: user.statusBeforeArchive || "Active",
        statusBeforeArchive: deleteField(),
        archivedAt: deleteField(),
        updatedAt: serverTimestamp(),
      });
      logAdminActivity(
        "user_unarchived",
        `Unarchived user: ${user.name || user.email || user.id}`,
      );
      notifySuccess("User restored successfully.");
    } catch (error) {
      console.error("Unable to unarchive user:", error);
      setErrorMessage(
        "Unable to unarchive the user profile. Check your Firestore permissions.",
      );
    }
  }

  return { saveUser, archiveUser, unarchiveUser };
}
