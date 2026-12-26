/* Sign-in, cloud progress and online matches. Firebase is only fetched when
   needed, so the game itself plays offline and without an account. */
const env = import.meta.env;
export const online = Boolean(env.VITE_FIREBASE_API_KEY);
const EMULATOR = env.DEV && env.VITE_FIREBASE_EMULATOR === "1";
const LOBBIES = "emoji-battle-lobbies";
let fb = null;

function load() {
  fb ||= (async () => {
    const [A, S, F] = await Promise.all([import("firebase/auth"), import("firebase/firestore"), import("../firebase.js")]);
    if (EMULATOR) {
      A.connectAuthEmulator(F.auth, "http://127.0.0.1:9099", { disableWarnings: true });
      S.connectFirestoreEmulator(F.db, "127.0.0.1", 8080);
    }
    return { A, S, ...F };
  })();
  return fb;
}

export function watchUser(cb) {
  if (!online) { cb(null); return () => {}; }
  let stop = () => {};
  let dead = false;
  load().then(({ A, auth }) => { if (!dead) stop = A.onAuthStateChanged(auth, cb); }).catch(() => cb(null));
  return () => { dead = true; stop(); };
}
export async function signIn() {
  const { A, auth, provider } = await load();
  if (EMULATOR) {
    const who = new URLSearchParams(window.location.search).get("as") || "tester";
    return A.signInWithCredential(auth, A.GoogleAuthProvider.credential(JSON.stringify({ sub: who, email: `${who}@example.com`, email_verified: true, name: who })));
  }
  return A.signInWithPopup(auth, provider);
}
export async function signOutUser() { const { A, auth } = await load(); return A.signOut(auth); }

const profileRef = ({ S, db }, uid) => S.doc(db, "users", uid, "apps", "emoji-battle");
export async function pullProfile(uid) {
  const f = await load();
  const snap = await f.S.getDoc(profileRef(f, uid));
  return snap.data()?.progress || null;
}
export async function pushProfile(uid, { muted, ...progress }) {
  const f = await load();
  return f.S.setDoc(profileRef(f, uid), { progress, updatedAt: f.S.serverTimestamp() }, { merge: true });
}

/* ---- Past teams ----
   One document per player and round, holding their latest teams for it. They sit
   beside the lobbies, marked `past`, so the lobby rules cover them: any signed-in
   player can read them and only their owner can write them. */
export async function sharePast(uid, round, entries) {
  const { S, db } = await load();
  return S.setDoc(S.doc(db, LOBBIES, `past5-${uid}-${round}`), { v: "past", past: `5:${round}`, host: { uid }, guest: { uid }, teams: JSON.stringify(entries), updatedAt: S.serverTimestamp() });
}
export async function pullPast(uid, round) {
  const { S, db } = await load();
  const q = await S.getDocs(S.query(S.collection(db, LOBBIES), S.where("past", "==", `5:${round}`), S.limit(30)));
  return q.docs.filter((d) => d.data().host?.uid !== uid).flatMap((d) => {
    try { return JSON.parse(d.data().teams).slice(0, 8).map((t) => ({ name: t.name, team: t.team, key: `${d.id}:${t.key}` })); } catch { return []; }
  });
}

/* ---- Online matches ----
   Each player shops on their own device and posts their team for the round.
   Both devices then play out the identical fight from the shared seed, so the
   score is always worked out from the posted teams, never stored. */
const CODE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const makeCode = () => Array.from({ length: 5 }, () => CODE[Math.floor(Math.random() * CODE.length)]).join("");
export const cleanCode = (v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
const seed = () => Math.floor(Math.random() * 2 ** 32);

export async function createLobby(user, name) {
  const { S, db } = await load();
  for (let i = 0; i < 6; i += 1) {
    const code = makeCode();
    const ref = S.doc(db, LOBBIES, code);
    if ((await S.getDoc(ref)).exists()) continue;
    await S.setDoc(ref, { v: 5, code, host: { uid: user.uid, name }, guest: null, seed: seed(), match: 1, teams: {}, runs: {}, createdAt: S.serverTimestamp(), updatedAt: S.serverTimestamp() });
    return code;
  }
  throw new Error("Couldn't make a code. Try again.");
}
export async function joinLobby(user, name, code) {
  const { S, db } = await load();
  const ref = S.doc(db, LOBBIES, code);
  const snap = await S.getDoc(ref);
  const d = snap.data();
  if (!d || d.v !== 5) throw new Error("No match with that code. Check it with your friend.");
  if (d.host.uid === user.uid || d.guest?.uid === user.uid) return code;
  if (d.guest) throw new Error("That match already has two players.");
  await S.updateDoc(ref, { guest: { uid: user.uid, name }, updatedAt: S.serverTimestamp() });
  return code;
}
export function watchLobby(code, cb) {
  let stop = () => {};
  let dead = false;
  load().then(({ S, db }) => { if (!dead) stop = S.onSnapshot(S.doc(db, LOBBIES, code), (s) => cb(s.exists() ? s.data() : null), () => cb(null)); });
  return () => { dead = true; stop(); };
}
export function watchMyLobbies(uid, cb) {
  const parts = { host: [], guest: [] };
  const stops = [];
  let dead = false;
  load().then(({ S, db }) => {
    if (dead) return;
    ["host", "guest"].forEach((k) => stops.push(S.onSnapshot(S.query(S.collection(db, LOBBIES), S.where(`${k}.uid`, "==", uid), S.where("v", "==", 5)), (q) => {
      parts[k] = q.docs.map((d) => d.data());
      cb([...parts.host, ...parts.guest].sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)));
    }, () => undefined)));
  });
  return () => { dead = true; stops.forEach((s) => s()); };
}
export async function patchLobby(code, patch) {
  const { S, db } = await load();
  return S.updateDoc(S.doc(db, LOBBIES, code), { ...patch, updatedAt: S.serverTimestamp() });
}
export const rematch = (code, match) => patchLobby(code, { match: match + 1, seed: seed(), teams: {}, runs: {} });
export async function deleteLobby(code) { const { S, db } = await load(); return S.deleteDoc(S.doc(db, LOBBIES, code)); }
