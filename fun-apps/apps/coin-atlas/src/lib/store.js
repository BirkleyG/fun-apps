import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadString } from "firebase/storage";
import { db, storage } from "../firebase";
import { uid } from "./pieces";
import { sampleEntries } from "../data/sample";

/*
  A store is: watch(callback) → unsubscribe, put(entry), patch(id, fields), remove(id), photo(id, dataUrl, side).
  Entries keep the shape the first Coin Atlas used, so everything already catalogued carries over.
  Pieces waiting in the review queue are ordinary entries with status "review".
*/

// Firestore refuses undefined.
const clean = (o) => JSON.parse(JSON.stringify(o));

export function cloudStore(user) {
  const entries = collection(db, "sharedApps", "coin-atlas", "entries");
  const people = collection(db, "sharedApps", "coin-atlas", "users");
  const name = user.displayName?.trim() || user.email?.split("@")[0] || "Collector";
  setDoc(doc(people, user.uid), {
    uid: user.uid, name, email: user.email || null, photoURL: user.photoURL || null, updatedAt: serverTimestamp(),
  }, { merge: true }).catch(() => undefined);

  return {
    me: { id: user.uid, name },
    watch(cb) {
      const state = { entries: [], people: [{ id: user.uid, name }], loaded: false, error: null };
      const push = (p) => cb(Object.assign(state, p) && { ...state });
      const a = onSnapshot(entries,
        (s) => push({ loaded: true, error: null, entries: s.docs.map((d) => ({ ...d.data(), id: d.id })) }),
        () => push({ loaded: true, error: "The collection could not be loaded. Check the connection and reopen the app." }));
      const b = onSnapshot(people,
        (s) => push({ people: s.docs.map((d) => ({ id: d.id, name: d.data().name || "Collector" })) }),
        () => undefined);
      return () => { a(); b(); };
    },
    put: (entry) => setDoc(doc(entries, entry.id), { ...clean({ ...entry, updatedAt: undefined }), updatedAt: serverTimestamp() }),
    patch: (id, fields) => updateDoc(doc(entries, id), { ...clean(fields), updatedAt: serverTimestamp() }),
    remove: (id) => deleteDoc(doc(entries, id)),
    async photo(entryId, dataUrl, side) {
      const r = ref(storage, `coin-atlas/${entryId}/entry/${side}-${uid()}.jpg`);
      await uploadString(r, dataUrl, "data_url");
      return { url: await getDownloadURL(r), side };
    },
    /** Delete photo files for good. One that is already gone counts as deleted. */
    forget: (photos) => Promise.all(photos.filter((p) => p?.url?.startsWith("https:")).map((p) =>
      deleteObject(ref(storage, p.url)).catch((e) => { if (e.code !== "storage/object-not-found") throw e; }))),
  };
}

/** The sample cabinet: lives in memory, forgets everything on reload. */
export function sampleStore({ empty = false } = {}) {
  let entries = empty ? [] : sampleEntries();
  const subs = new Set();
  const people = [{ id: "you", name: "You" }, { id: "dad", name: "Dad" }];
  const emit = () => subs.forEach((f) => f({ entries, people, loaded: true, error: null }));
  const set = (next) => { entries = next; emit(); };
  return {
    sample: true,
    me: people[0],
    watch(cb) {
      subs.add(cb);
      cb({ entries, people, loaded: true, error: null });
      return () => subs.delete(cb);
    },
    put: async (e) => set([...entries.filter((x) => x.id !== e.id), clean(e)]),
    patch: async (id, f) => set(entries.map((x) => (x.id === id ? { ...x, ...clean(f) } : x))),
    remove: async (id) => set(entries.filter((x) => x.id !== id)),
    photo: async (_, url, side) => ({ url, side }),
    forget: async () => undefined,
  };
}
