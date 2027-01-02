import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BIBLE_BOOKS } from "../src/data/books.js";
import { VERSE_COUNTS, verseCount } from "../src/data/verses.js";
import { cleanEntry, docIdFor, planSave, planShare, shareChoice, shareIdFor, readDraft, shouldAsk, versePages, writeDraft } from "../src/lib/reflect.js";

test("verse table matches the Bible's totals", () => {
  assert.equal(VERSE_COUNTS.length, 66);
  VERSE_COUNTS.forEach((book, i) => assert.equal(book.length, BIBLE_BOOKS[i].chapters, BIBLE_BOOKS[i].name));
  assert.equal(VERSE_COUNTS.flat().length, 1189);
  assert.equal(VERSE_COUNTS.flat().reduce((a, b) => a + b, 0), 31102);
  assert.deepEqual(["Psalms 119", "Psalms 117", "John 3", "3 John 1"].map(verseCount), [176, 2, 36, 14]);
});

test("picker pages cover every verse exactly once", () => {
  for (const n of VERSE_COUNTS.flat()) {
    const got = versePages(n).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    assert.equal(got.length, n);
    assert.equal(got.at(-1), n);
  }
  assert.equal(versePages(36).length, 1);
  assert.equal(versePages(176).length, 6);
});

test("one document per chapter", () => {
  assert.equal(docIdFor("Psalms 119"), "bible-tracker-journal-18-119");
  assert.equal(docIdFor("1 John 2"), "bible-tracker-journal-61-2");
});

test("saving sends only changed fields and deletes empty entries", () => {
  const saved = cleanEntry("John 3", { verse: 16, text: "hi", share: true });
  assert.deepEqual(planSave("John 3", saved, { verse: 5 }), { op: "set", data: { chapter: "John 3", verse: 5 } });
  assert.deepEqual(planSave("John 3", saved, { verse: null }), { op: "set", data: { chapter: "John 3", verse: null } });
  assert.deepEqual(planSave("John 3", saved, { verse: null, text: "  " }), { op: "delete" });
  assert.deepEqual(planSave("John 3", undefined, { text: "" }), { op: "none" });
  assert.equal(cleanEntry("Psalms 117", { verse: 3 }).verse, null);
});

test("the prompt stays out of the way", () => {
  assert.equal(shouldAsk("John 3", { enabled: true }), true);
  assert.equal(shouldAsk("John 3", { enabled: false }), false);
  assert.equal(shouldAsk("John 3", { enabled: true, busy: true }), false);
  assert.equal(shouldAsk("John 3", { enabled: true, entry: { verse: 16 } }), false);
  assert.equal(shouldAsk("John 3", { enabled: true, entry: { text: "x" } }), true);
});

test("drafts survive until cleared, per person and chapter", () => {
  const map = new Map();
  const store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
  writeDraft("a", "John 3", { text: "half a thought" }, store);
  assert.deepEqual(readDraft("a", "John 3", store), { text: "half a thought" });
  assert.deepEqual(readDraft("b", "John 3", store), {});
  writeDraft("a", "John 3", {}, store);
  assert.equal(map.size, 0);
});

test("only entries the user shares get a friend-readable copy", () => {
  const before = cleanEntry("John 3", { verse: 16, text: "old private" }); // saved before sharing existed
  assert.equal(before.share, false);
  assert.deepEqual(planShare("John 3", before, { verse: 5 }), { op: "none" });
  assert.deepEqual(planShare("John 3", before, { share: true }), { op: "set", data: { chapter: "John 3", verse: 16, text: "old private" } });
  const shared = { ...before, share: true };
  assert.deepEqual(planShare("John 3", shared, { share: false }), { op: "delete" });
  assert.deepEqual(planShare("John 3", shared, { verse: null, text: "" }), { op: "delete" });
  assert.equal(shareIdFor("John 3"), "42-3");
  assert.equal(shareChoice(undefined, true, true), true);
  assert.equal(shareChoice(undefined, false, true), false);
  assert.equal(shareChoice(undefined, true, false), false);
  assert.equal(shareChoice(before, true, true), false);
});

test("social code never touches the private journal", () => {
  for (const f of ["lib/social.js", "lib/socialLogic.js", "lib/useSocial.js", "pages/Feed.jsx", "pages/Friends.jsx", "components/social.jsx"]) {
    assert.doesNotMatch(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), /useJournal|bible-tracker-journal|DOC_PREFIX|"apps"/, f);
  }
});
