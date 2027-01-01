// Friends, shared reading days and nudges in Firestore. Private reading data stays in users/{uid};
// everything here is what accepted friends may see (see firestore.rules).
//
//   social/{uid}                 name, photo, tz, offsetMin, sharing, code
//   social/{uid}/days/{date}     chapters, notes, reactions   (one per person per local day)
//   inviteCodes/{code}           uid, name, photo             (readable only by exact code)
//   friendRequests/{from}_{to}   pending until the recipient accepts
//   friendships/{a}_{b}          users: [a, b] sorted
//   nudges/{from}_{to}           createdAt, seen              (one per friend per day)
import { arrayRemove, arrayUnion, deleteDoc, deleteField, doc, FieldPath, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { makeCode } from "./socialLogic";

export const profileRef = (uid) => doc(db, "social", uid);
export const dayRef = (uid, date) => doc(db, "social", uid, "days", date);
const codeRef = (code) => doc(db, "inviteCodes", code);
const requestRef = (from, to) => doc(db, "friendRequests", `${from}_${to}`);
const friendshipRef = (a, b) => doc(db, "friendships", [a, b].sort().join("_"));
const nudgeRef = (from, to) => doc(db, "nudges", `${from}_${to}`);

export const identity = (user) => ({
  name: (user.displayName || "Friend").slice(0, 60),
  photo: user.photoURL && user.photoURL.length <= 500 ? user.photoURL : "",
});
export const zone = () => ({
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
  offsetMin: 0 - new Date().getTimezoneOffset(), // never -0, which the rules wouldn't see as an integer
});

/** Create the profile and invite code, or refresh whatever changed. */
export async function syncProfile(user, current, sharing) {
  const want = { ...identity(user), ...zone(), sharing };
  if (current?.code && Object.keys(want).every((k) => current[k] === want[k])) return;
  const code = current?.code || makeCode();
  const batch = writeBatch(db);
  batch.set(codeRef(code), { uid: user.uid, ...identity(user), createdAt: serverTimestamp() });
  batch.set(profileRef(user.uid), { ...want, code, updatedAt: serverTimestamp() });
  await batch.commit();
}

const dayBase = (uid, date) => ({ uid, date, tz: zone().tz, updatedAt: serverTimestamp() });

export const publishChapter = (uid, date, chapter) =>
  setDoc(dayRef(uid, date), { ...dayBase(uid, date), chapters: arrayUnion(chapter) }, { merge: true });

/** Undo: drop the chapter and any thought written about it. */
export function unpublishChapter(uid, date, chapter, notes) {
  const patch = { chapters: arrayRemove(chapter), updatedAt: serverTimestamp() };
  if (notes?.some((n) => n.chapter === chapter)) patch.notes = notes.filter((n) => n.chapter !== chapter);
  return updateDoc(dayRef(uid, date), patch);
}

export const saveNotes = (uid, date, chapter, notes) =>
  setDoc(dayRef(uid, date), { ...dayBase(uid, date), chapters: arrayUnion(chapter), notes }, { merge: true });

export const react = (ownerUid, date, myUid, type) =>
  updateDoc(dayRef(ownerUid, date), new FieldPath("reactions", myUid), type || deleteField());

export async function lookupCode(code) {
  const snap = await getDoc(codeRef(code));
  return snap.exists() ? snap.data() : null;
}

export const sendRequest = (user, to, code) => {
  const me = identity(user);
  return setDoc(requestRef(user.uid, to), { from: user.uid, to, fromName: me.name, fromPhoto: me.photo, code, createdAt: serverTimestamp() });
};
export const cancelRequest = (from, to) => deleteDoc(requestRef(from, to));

export function acceptRequest(me, from, iAlsoAsked) {
  const batch = writeBatch(db);
  batch.set(friendshipRef(me, from), { users: [me, from].sort(), createdAt: serverTimestamp() });
  batch.delete(requestRef(from, me));
  if (iAlsoAsked) batch.delete(requestRef(me, from));
  return batch.commit();
}
export const removeFriend = (me, other) => deleteDoc(friendshipRef(me, other));

export const sendNudge = (user, to) =>
  setDoc(nudgeRef(user.uid, to), { from: user.uid, to, fromName: identity(user).name, createdAt: serverTimestamp(), seen: false });
export const dismissNudge = (from, to) => updateDoc(nudgeRef(from, to), { seen: true });
