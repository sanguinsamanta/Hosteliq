// The only file that talks to Firebase. Screens call these functions.
import { GoogleAuthProvider, onIdTokenChanged, signInWithPopup, signOut as fbSignOut } from "firebase/auth";
import {
  collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, writeBatch,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "../firebase";

const MESSAGES = {
  "permission-denied": "You don’t have permission to do that. If you were just made an admin, sign out and in again.",
  "functions/permission-denied": "Only hostel office admins can do this.",
  "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
  "auth/network-request-failed": "Couldn’t reach Google. Check your connection and try again.",
  unavailable: "Couldn’t reach the server. Check your connection and try again.",
};

export function messageFor(error) {
  if (MESSAGES[error.code]) return MESSAGES[error.code];
  // Our own functions send messages written for people. "internal" is the exception.
  if (error.code?.startsWith("functions/") && error.code !== "functions/internal") return error.message;
  return "Something went wrong and nothing was saved. Try again.";
}

export function watchUser(callback) {
  return onIdTokenChanged(auth, async (user) => {
    if (!user) return callback(null);
    const { claims } = await user.getIdTokenResult();
    if (auth.currentUser?.uid !== user.uid) return;
    callback({
      uid: user.uid,
      name: user.displayName ?? "",
      email: user.email,
      isAdmin: claims.admin === true,
    });
  });
}

export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (!["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error.code)) throw error;
  }
}

export const signOut = () => fbSignOut(auth);

const watchDoc = (path) => (onData, onError) =>
  onSnapshot(doc(db, path), (snap) => onData(snap.exists() ? { ...snap.data(), id: snap.id } : null), onError);

const watchCollection = (path) => (onData, onError) =>
  onSnapshot(
    collection(db, path),
    (snap) => onData(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    onError,
  );

export const watchSettings = watchDoc("settings/allocation");
export const watchApplication = (uid) => watchDoc(`applications/${uid}`);
export const watchResult = (uid) => watchDoc(`results/${uid}`);
export const watchApplications = watchCollection("applications");
export const watchResults = watchCollection("results");
export const watchHostels = watchCollection("hostels");
export const watchRooms = watchCollection("rooms");

export function submitApplication(user, form, existing) {
  return setDoc(doc(db, "applications", user.uid), {
    uid: user.uid,
    email: user.email,
    name: form.name.trim(),
    rollNumber: form.rollNumber.trim(),
    hostelType: form.hostelType,
    year: Number(form.year),
    distanceKm: Number(form.distanceKm),
    medical: form.medical,
    incomeBand: form.incomeBand,
    pastUsage: form.pastUsage,
    roomPreferences: form.roomPreferences,
    status: "submitted",
    review: null,
    reviewNote: "",
    createdAt: existing?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function saveReview(uid, fields) {
  return updateDoc(doc(db, "applications", uid), {
    ...fields,
    reviewedAt: serverTimestamp(),
    reviewedBy: auth.currentUser.email,
  });
}
export const reviewApplication = (uid, review) =>
  saveReview(uid, { status: "reviewed", review, reviewNote: "" });
export const returnApplication = (uid, note) =>
  saveReview(uid, { status: "returned", review: null, reviewNote: note.trim() });

export const addHostel = (name, type) => setDoc(doc(collection(db, "hostels")), { name: name.trim(), type });
export const deleteHostel = (id) => deleteDoc(doc(db, "hostels", id));
export const deleteRoom = (id) => deleteDoc(doc(db, "rooms", id));
export function addRooms(hostelId, numbers, type) {
  const batch = writeBatch(db);
  for (const number of numbers) {
    batch.set(doc(db, "rooms", `${hostelId}_${number}`), { hostelId, number, type });
  }
  return batch.commit();
}

export function saveSettings({ applicationsOpen, collegeDomain, maxDistanceKm, weights }) {
  return setDoc(doc(db, "settings/allocation"), { applicationsOpen, collegeDomain, maxDistanceKm, weights });
}

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data;
export const previewAllocation = call("previewAllocation");
export const publishAllocation = call("publishAllocation");
export const setWithdrawn = call("setWithdrawn");
export const explainMyResult = call("explainMyResult");
