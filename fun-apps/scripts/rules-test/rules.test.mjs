// Security rules for the Scripture friends collections. Needs Java: `npm install && npm test`.
import test, { after, before, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { arrayUnion, collection, deleteDoc, deleteField, doc, FieldPath, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch } from "firebase/firestore";

let env;
const DATE = "2027-01-01";
const db = (uid) => env.authenticatedContext(uid).firestore();
const profile = (extra) => ({ name: "A", photo: "", code: "ABCD2345", tz: "Asia/Shanghai", offsetMin: 480, sharing: true, updatedAt: serverTimestamp(), ...extra });
const day = (uid, extra) => ({ uid, date: DATE, tz: "Asia/Shanghai", chapters: ["John 1"], updatedAt: serverTimestamp(), ...extra });
const request = (from, to, extra) => ({ from, to, fromName: from, fromPhoto: "", code: "BQBCQDE2", createdAt: serverTimestamp(), ...extra });
const nudge = (from, to, extra) => ({ from, to, fromName: from, createdAt: serverTimestamp(), seen: false, ...extra });
const seed = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const befriend = () => seed(async (d) => {
  await setDoc(doc(d, "friendships/alice_bob"), { users: ["alice", "bob"] });
  await setDoc(doc(d, "social/alice"), { sharing: true, offsetMin: 480 });
  await setDoc(doc(d, "social/bob"), { sharing: true, offsetMin: -300 });
  await setDoc(doc(d, `social/alice/days/${DATE}`), { uid: "alice", date: DATE, tz: "x", chapters: ["John 1"], updatedAt: Timestamp.now() });
});

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-scripture", firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8") } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed((d) => setDoc(doc(d, "inviteCodes/BQBCQDE2"), { uid: "bob", name: "Bob", photo: "" }));
});

test("private reading data stays private, even between friends", async () => {
  await befriend();
  await assertFails(getDoc(doc(db("bob"), "users/alice/apps/bible-tracker")));
});

test("profile and days: owner and accepted friends only", async () => {
  await assertSucceeds(setDoc(doc(db("alice"), "social/alice"), profile()));
  await assertFails(setDoc(doc(db("bob"), "social/alice"), profile()));
  await assertFails(getDoc(doc(db("bob"), "social/alice")));
  await assertFails(getDocs(collection(db("bob"), "social/alice/days")));
  await befriend();
  await assertSucceeds(getDoc(doc(db("bob"), "social/alice")));
  await assertSucceeds(getDocs(query(collection(db("bob"), "social/alice/days"), orderBy("date", "desc"), limit(7))));
  await assertFails(getDoc(doc(db("carol"), `social/alice/days/${DATE}`)));
  await seed((d) => updateDoc(doc(d, "social/alice"), { sharing: false }));
  await assertFails(getDoc(doc(db("bob"), `social/alice/days/${DATE}`)));
});

test("only you write your days, within limits", async () => {
  const mine = doc(db("alice"), `social/alice/days/${DATE}`);
  await assertSucceeds(setDoc(mine, day("alice", { chapters: arrayUnion("John 1") }), { merge: true }));
  await assertSucceeds(setDoc(mine, day("alice", { notes: [{ chapter: "John 1", text: "hi", verse: 1, quote: "", at: 1 }] }), { merge: true }));
  await assertFails(setDoc(mine, day("alice", { notes: [{ chapter: "John 1", text: "x".repeat(501), verse: 1, quote: "", at: 1 }] })));
  await assertFails(setDoc(mine, day("alice", { extra: true })));
  await assertFails(setDoc(mine, day("bob")));
  await assertFails(setDoc(mine, day("alice", { reactions: { bob: "love" } })));
  await befriend();
  await assertFails(setDoc(doc(db("bob"), `social/alice/days/${DATE}`), day("alice")));
});

test("reactions: a friend changes only their own", async () => {
  await befriend();
  const post = doc(db("bob"), `social/alice/days/${DATE}`);
  await assertSucceeds(updateDoc(post, new FieldPath("reactions", "bob"), "love"));
  await assertSucceeds(updateDoc(post, new FieldPath("reactions", "bob"), deleteField()));
  await assertFails(updateDoc(post, new FieldPath("reactions", "carol"), "love"));
  await assertFails(updateDoc(post, new FieldPath("reactions", "bob"), "rude"));
  await assertFails(updateDoc(post, { chapters: [] }));
  await assertFails(updateDoc(doc(db("carol"), `social/alice/days/${DATE}`), new FieldPath("reactions", "carol"), "love"));
});

test("invite codes: get by id, never list, only your own", async () => {
  await assertSucceeds(getDoc(doc(db("alice"), "inviteCodes/BQBCQDE2")));
  await assertFails(getDocs(collection(db("alice"), "inviteCodes")));
  await assertFails(setDoc(doc(db("alice"), "inviteCodes/BQBCQDE2"), { uid: "alice", name: "A", photo: "" }));
  await assertFails(setDoc(doc(db("alice"), "inviteCodes/ALCECDE2"), { uid: "bob", name: "A", photo: "" }));
});

test("requests need the code and can't be forged", async () => {
  await assertFails(setDoc(doc(db("carol"), "friendRequests/alice_bob"), request("alice", "bob")));
  await assertFails(setDoc(doc(db("alice"), "friendRequests/alice_carol"), request("alice", "carol")));
  await assertSucceeds(setDoc(doc(db("alice"), "friendRequests/alice_bob"), request("alice", "bob")));
  await assertSucceeds(getDocs(query(collection(db("bob"), "friendRequests"), where("to", "==", "bob"))));
  await assertFails(getDoc(doc(db("carol"), "friendRequests/alice_bob")));
});

test("friendship needs the other person's request, accepted by you", async () => {
  const pair = () => ({ users: ["alice", "bob"], createdAt: serverTimestamp() });
  await assertFails(setDoc(doc(db("alice"), "friendships/alice_bob"), pair()));
  await seed((d) => setDoc(doc(d, "friendRequests/alice_bob"), { from: "alice", to: "bob" }));
  await assertFails(setDoc(doc(db("alice"), "friendships/alice_bob"), pair())); // sender can't self-accept
  const alice = db("alice"), sneaky = writeBatch(alice);
  sneaky.set(doc(alice, "friendships/alice_bob"), pair());
  sneaky.delete(doc(alice, "friendRequests/alice_bob"));
  await assertFails(sneaky.commit());
  await assertFails(setDoc(doc(db("bob"), "friendships/alice_bob"), pair())); // must use up the request
  const bob = db("bob"), batch = writeBatch(bob);
  batch.set(doc(bob, "friendships/alice_bob"), pair());
  batch.delete(doc(bob, "friendRequests/alice_bob"));
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDocs(query(collection(db("alice"), "friendships"), where("users", "array-contains", "alice"))));
  await assertFails(deleteDoc(doc(db("carol"), "friendships/alice_bob")));
  await assertSucceeds(deleteDoc(doc(db("alice"), "friendships/alice_bob")));
});

test("nudges: friends only, once a day, no spoofing", async () => {
  await assertFails(setDoc(doc(db("alice"), "nudges/alice_bob"), nudge("alice", "bob")));
  await befriend();
  const ref = doc(db("alice"), "nudges/alice_bob");
  await assertFails(setDoc(doc(db("carol"), "nudges/alice_bob"), nudge("alice", "bob")));
  await assertFails(setDoc(ref, nudge("alice", "bob", { createdAt: Timestamp.fromMillis(0) })));
  await assertSucceeds(setDoc(ref, nudge("alice", "bob")));
  await assertFails(setDoc(ref, nudge("alice", "bob")));
  await assertFails(deleteDoc(ref)); // can't delete to reset the limit
  await assertSucceeds(getDocs(query(collection(db("bob"), "nudges"), where("to", "==", "bob"))));
  await assertSucceeds(updateDoc(doc(db("bob"), "nudges/alice_bob"), { seen: true }));
  await seed((d) => updateDoc(doc(d, "nudges/alice_bob"), { createdAt: Timestamp.fromMillis(Date.now() - 2 * 86400000) }));
  await assertSucceeds(setDoc(ref, nudge("alice", "bob")));
});

test("shared notes: owner writes, only accepted friends read, private journal stays closed", async () => {
  const path = "social/alice/shared/42-3";
  const note = (extra) => ({ uid: "alice", chapter: "John 3", verse: 16, text: "hi", updatedAt: serverTimestamp(), ...extra });
  await befriend();
  await assertSucceeds(setDoc(doc(db("alice"), path), note()));
  await assertFails(setDoc(doc(db("bob"), path), note()));
  await assertFails(setDoc(doc(db("alice"), path), note({ verse: 500 })));
  await assertFails(setDoc(doc(db("alice"), path), note({ text: "x".repeat(4001) })));
  await assertFails(setDoc(doc(db("alice"), path), note({ extra: 1 })));
  await assertSucceeds(getDocs(query(collection(db("bob"), "social/alice/shared"), orderBy("updatedAt", "desc"), limit(7))));
  await assertFails(getDoc(doc(db("carol"), path)));
  await assertFails(getDoc(doc(db("bob"), "users/alice/apps/bible-tracker-journal-42-3")));
  await seed((d) => updateDoc(doc(d, "social/alice"), { sharing: false }));
  await assertFails(getDoc(doc(db("bob"), path)));
  await assertFails(deleteDoc(doc(db("bob"), path)));
  await assertSucceeds(deleteDoc(doc(db("alice"), path)));
});
