// Favorite verses and reflections. Private: stored as users/{uid}/apps/bible-tracker-journal-*,
// which the security rules already limit to their owner. Never import this from social code.
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, documentId, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { cleanEntry, docIdFor, DOC_PREFIX, planSave } from "./reflect";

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

  /** Resolves when the server has it; the local copy updates at once, online or not. */
  const save = useCallback((chapter, changes) => {
    const plan = planSave(chapter, ref.current[chapter], changes);
    const target = doc(db, "users", uid, "apps", docIdFor(chapter));
    if (plan.op === "set") return setDoc(target, { ...plan.data, updatedAt: serverTimestamp() }, { merge: true });
    if (plan.op === "delete") return deleteDoc(target);
    return Promise.resolve();
  }, [uid]);

  const remove = useCallback((chapter) => deleteDoc(doc(db, "users", uid, "apps", docIdFor(chapter))), [uid]);

  return { entries, save, remove };
}
