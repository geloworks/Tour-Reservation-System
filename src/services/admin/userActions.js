import {
  addDoc,
  collection,
  deleteField,
  doc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase/firebase.js";

export function createAdminUserActions({
  editingUser,
  setEditingUser,
  setErrorMessage,
  logAdminActivity,
}) {
  async function saveUser(event) {
    event.preventDefault();
    setErrorMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const user = {
      name: form.get("name"),
      email: form.get("email"),
      role: form.get("role"),
      status: form.get("status"),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingUser) await updateDoc(doc(db, "users", editingUser.id), user);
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
      setEditingUser(null);
      formElement.reset();
      return true;
    } catch (error) {
      console.error("Unable to save user:", error);
      setErrorMessage(
        "Unable to save the user profile. Check your Firestore permissions.",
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
    } catch (error) {
      console.error("Unable to unarchive user:", error);
      setErrorMessage(
        "Unable to unarchive the user profile. Check your Firestore permissions.",
      );
    }
  }

  return { saveUser, archiveUser, unarchiveUser };
}
