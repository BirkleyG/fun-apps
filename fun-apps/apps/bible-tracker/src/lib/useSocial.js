// Live social state. If the Firestore rules for it aren't published yet, status is "off" and
// nothing else in the app is affected.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase";
import * as api from "./social";
import { nudgedToday, readingToday, withNote } from "./socialLogic";
import { todayStr } from "./dates";

const PAGE = 7; // days of history per person
const MAX_FRIENDS = 40;
const millis = (t) => t?.toMillis?.() ?? Date.now(); // pending server timestamps count as "now"

const OK_KEY = "bt-notes-shareable:";
const remembered = (uid) => { try { return localStorage.getItem(OK_KEY + uid) === "1"; } catch { return false; } };
const remember = (uid, ok) => { try { localStorage.setItem(OK_KEY + uid, ok ? "1" : "0"); } catch { /* ignore */ } };

export function useSocial(user, ready, sharing) {
  const uid = user?.uid;
  const [status, setStatus] = useState("loading"); // loading | on | off | error
  const [me, setMe] = useState(null);
  const [friendIds, setFriendIds] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [received, setReceived] = useState([]);
  const [sent, setSent] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [days, setDays] = useState({});
  const [depth, setDepth] = useState(PAGE);
  const [shared, setShared] = useState({}); // favorite verses and reflections, by person
  // Whether the rules for shared notes are published. Only a server answer counts; remembered for offline starts.
  const [notesOk, setNotesOk] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [, setTick] = useState(0);
  const tried = useRef("");
  const daysRef = useRef(days);
  daysRef.current = days;

  const fail = useCallback((e) => setStatus(e?.code === "permission-denied" ? "off" : "error"), []);
  const on = status === "on";

  // Midnight passes somewhere: recompute bubbles now and then.
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(t); }, []);

  useEffect(() => {
    setStatus("loading"); setMe(null); setFriendIds([]); setIncoming([]); setOutgoing([]); setReceived([]); setSent([]); setProfiles({}); setDays({}); setShared({});
    setNotesOk(remembered(uid));
    if (!uid || !ready) return;
    return onSnapshot(api.profileRef(uid), { includeMetadataChanges: true }, (snap) => {
      if (!snap.exists() && snap.metadata.fromCache) return; // wait for the server before creating
      setMe((prev) => {
        const next = snap.exists() ? snap.data() : {};
        return prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
      setStatus("on");
    }, fail);
  }, [uid, ready, attempt, fail]);

  useEffect(() => {
    if (!on || !me) return;
    // Try each version once: a rejected write rolls back locally and must not be retried in a loop.
    const key = JSON.stringify([user.uid, api.identity(user), api.zone(), sharing]);
    if (tried.current === key) return;
    tried.current = key;
    api.syncProfile(user, me, sharing).catch(() => undefined);
  }, [on, me, user, sharing]);

  useEffect(() => {
    if (!on) return;
    const list = (name, field, set) => onSnapshot(query(collection(db, name), where(field, "==", uid)),
      (s) => set(s.docs.map((d) => ({ ...d.data(), at: millis(d.data().createdAt) }))), fail);
    const subs = [
      onSnapshot(query(collection(db, "friendships"), where("users", "array-contains", uid)),
        (s) => setFriendIds(s.docs.map((d) => d.data().users.find((u) => u !== uid)).slice(0, MAX_FRIENDS)), fail),
      list("friendRequests", "to", setIncoming),
      list("friendRequests", "from", setOutgoing),
      list("nudges", "to", setReceived),
      list("nudges", "from", setSent),
    ];
    return () => subs.forEach((u) => u());
  }, [on, uid, fail]);

  // One profile and one bounded day query per person.
  const peopleKey = on ? [uid, ...friendIds].join(",") : "";
  // A friend turning sharing off or on changes what we may read, so resubscribe then.
  const sharingKey = friendIds.map((id) => (profiles[id]?.sharing === false ? 0 : 1)).join("");
  useEffect(() => {
    if (!peopleKey) return;
    const subs = [];
    peopleKey.split(",").forEach((id) => {
      const drop = () => setDays((p) => ({ ...p, [id]: [] })); // not sharing, or just removed
      if (id !== uid) subs.push(onSnapshot(api.profileRef(id), (s) => setProfiles((p) => ({ ...p, [id]: s.data() || {} })), () => undefined));
      const own = id === uid;
      subs.push(onSnapshot(query(collection(db, "social", id, "shared"), orderBy("updatedAt", "desc"), limit(depth)), { includeMetadataChanges: own },
        (s) => {
          setShared((p) => ({ ...p, [id]: s.docs.map((d) => ({ ...d.data(), at: millis(d.data().updatedAt) })) }));
          if (own && !s.metadata.fromCache) { setNotesOk(true); remember(uid, true); }
        },
        (e) => {
          setShared((p) => ({ ...p, [id]: [] }));
          if (own && e?.code === "permission-denied") { setNotesOk(false); remember(uid, false); }
        }));
      subs.push(onSnapshot(query(collection(db, "social", id, "days"), orderBy("date", "desc"), limit(depth)),
        (s) => setDays((p) => ({ ...p, [id]: s.docs.map((d) => ({ ...d.data(), at: millis(d.data().updatedAt) })) })), drop));
    });
    return () => subs.forEach((u) => u());
  }, [peopleKey, depth, uid, sharingKey]);

  const friends = useMemo(() => friendIds.map((id) => ({ ...profiles[id], uid: id, name: profiles[id]?.name || "Friend" }))
    .sort((a, b) => a.name.localeCompare(b.name)), [friendIds, profiles]);
  const byPerson = Object.fromEntries([uid, ...friendIds].filter(Boolean).map((id) => [id, days[id] || []]));
  const sharedByPerson = Object.fromEntries([uid, ...friendIds].filter(Boolean).map((id) => [id, shared[id] || []]));
  const myToday = readingToday({ offsetMin: -new Date().getTimezoneOffset() }, byPerson[uid]);
  const nudges = received.filter((n) => !n.seen && friendIds.includes(n.from) && new Date(n.at).toDateString() === new Date().toDateString());
  const requests = incoming.filter((r) => !friendIds.includes(r.from));

  // Publishing never blocks or breaks the private save.
  const live = on && sharing;
  const publish = useCallback((chapter, date) => { if (live) api.publishChapter(uid, date, chapter).catch(() => undefined); }, [live, uid]);
  const unpublish = useCallback((chapter, date) => {
    // Runs even with sharing off, so an undo always takes the chapter back.
    if (on) api.unpublishChapter(uid, date, chapter, daysRef.current[uid]?.find((d) => d.date === date)?.notes).catch(() => undefined);
  }, [on, uid]);
  const addNote = useCallback((note) => {
    const date = todayStr();
    const day = daysRef.current[uid]?.find((d) => d.date === date);
    return api.saveNotes(uid, date, note.chapter, withNote(day?.notes, note));
  }, [uid]);

  return {
    status, uid, me, sharing, friends, byPerson, sharedByPerson, notesOn: on && notesOk, myToday, requests, nudges,
    outgoing: outgoing.filter((r) => !friendIds.includes(r.to)),
    badge: requests.length + nudges.length,
    publish, unpublish, addNote,
    retry: () => setAttempt((n) => n + 1),
    more: () => setDepth((n) => n + PAGE),
    hasMore: [...Object.values(byPerson), ...Object.values(sharedByPerson)].some((d) => d.length >= depth),
    nudged: (f) => nudgedToday(sent.find((n) => n.to === f.uid), f),
    nudge: (f) => api.sendNudge(user, f.uid),
    dismissNudges: () => nudges.forEach((n) => api.dismissNudge(n.from, uid).catch(() => undefined)),
    accept: (from) => api.acceptRequest(uid, from, outgoing.some((r) => r.to === from)),
    decline: (from) => api.cancelRequest(from, uid),
    cancel: (to) => api.cancelRequest(uid, to),
    remove: (other) => api.removeFriend(uid, other),
    react: (post, type) => api.react(post.uid, post.date, uid, type),
    lookup: api.lookupCode,
    invite: (to, code) => api.sendRequest(user, to, code),
  };
}
