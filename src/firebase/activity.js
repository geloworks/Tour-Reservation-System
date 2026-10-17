import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase.js";

export function recordActivity(user, type, description) {
  return addDoc(collection(db, "activities"), {
    userId: user.uid,
    userName: user.displayName || user.email || "Unknown user",
    userEmail: user.email || "",
    type,
    description,
    createdAt: serverTimestamp(),
  });
}
