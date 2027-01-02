// Favorite verses and reflections. The journal is stored as users/{uid}/apps/bible-tracker-journal-*,
// which the security rules limit to their owner. Entries the user shares also get a separate copy in
// social/{uid}/shared, which is all friends can read. Never import this from social code.
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, documentId, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { cleanEntry, docIdFor, DOC_PREFIX, planSave, planShare, shareIdFor } from "./reflect";

export function useJournal(user) {
  const [entries, setEntries] = useState({});
  const ref = useRef(entries);
  ref.current = entries;
  const uid = user?.uid;

  useEffect(() => {
    setEntries({});
    if (!uid) return;
    const q = query(collection(db, "users", uid, "apps"), where(documentId(), ">=", DOC_PREFIX), where(documentId(), "<", `${DOC_PREFIX}\uf8ff`));
    return onSnapshot(q, (snap) => {
      const next = {};
      snap.forEach((d) => { const v = d.data(); if (v.chapter) next[v.chapter] = cleanEntry(v.chapter, v); });
      setEntries(next);
    }, () => undefined);
  }, [uid]);

  const copyRef = useCallback((chapter) => doc(db, "social", uid, "shared", shareIdFor(chapter)), [uid]);

  /** Resolves when the server has it; the local copy updates at once, online or not. */
  const save = useCallback((chapter, changes) => {
    const saved = ref.current[chapter];
    const plan = planSave(chapter, saved, changes);
    const copy = planShare(chapter, saved, changes);
    const target = doc(db, "users", uid, "apps", docIdFor(chapter));
    const jobs = [];
    if (plan.op === "set") jobs.push(setDoc(target, { ...plan.data, updatedAt: serverTimestamp() }, { merge: true }));
    if (plan.op === "delete") jobs.push(deleteDoc(target));
    // Separate writes on purpose: a refused share must not take the private save down with it.
    if (copy.op === "set") jobs.push(setDoc(copyRef(chapter), { uid, ...copy.data, updatedAt: serverTimestamp() }).catch((e) => {
      if (!saved?.share) setDoc(target, { share: false }, { merge: true }).catch(() => undefined);
      throw Object.assign(e, { shareFailed: true });
    }));
    if (copy.op === "delete") jobs.push(deleteDoc(copyRef(chapter)).catch((e) => { throw Object.assign(e, { unshareFailed: true }); }));
    return Promise.all(jobs);
  }, [uid, copyRef]);

  const remove = useCallback((chapter) => {
    const shared = ref.current[chapter]?.share;
    return Promise.all([
      deleteDoc(doc(db, "users", uid, "apps", docIdFor(chapter))),
      shared && deleteDoc(copyRef(chapter)).catch((e) => { throw Object.assign(e, { unshareFailed: true }); }),
    ]);
  }, [uid, copyRef]);

  return { entries, save, remove };
}
