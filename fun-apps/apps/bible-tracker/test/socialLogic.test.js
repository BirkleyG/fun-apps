import test from "node:test";
import assert from "node:assert/strict";
import { buildFeed, cleanNote, dateIn, inviteLink, makeCode, nudgedToday, parseCode, readingToday, summarizeChapters, withNote } from "../src/lib/socialLogic.js";

// 2027-01-01 02:00 UTC: already Jan 1 10:00 in China, still Dec 31 in the US.
const now = new Date("2027-01-01T02:00:00Z");
const china = { tz: "Asia/Shanghai", offsetMin: 480 };
const us = { tz: "America/New_York", offsetMin: -300 };

test("today is the friend's own local day", () => {
  assert.equal(dateIn(china.tz, 480, now), "2027-01-01");
  assert.equal(dateIn(us.tz, -300, now), "2026-12-31");
});
test("falls back to the offset for a missing or unknown zone", () => {
  assert.equal(dateIn("Not/AZone", -300, now), "2026-12-31");
  assert.equal(dateIn(undefined, 480, now), "2027-01-01");
});
test("zone wins over a stale offset (daylight saving)", () => {
  assert.equal(dateIn("America/New_York", -300, new Date("2027-07-01T04:30:00Z")), "2027-07-01");
});
test("bubble fills only for the friend's today with chapters", () => {
  const days = [{ date: "2027-01-01", chapters: [] }, { date: "2026-12-31", chapters: ["John 1"] }];
  assert.equal(readingToday(us, days, now).chapters[0], "John 1");
  assert.equal(readingToday(china, days, now), null);
});
test("nudge limit resets at the friend's midnight", () => {
  const at = Date.parse("2027-01-01T04:00:00Z"); // 23:00 Dec 31 in New York
  assert.equal(nudgedToday({ at }, us, new Date("2027-01-01T04:59:00Z")), true);
  assert.equal(nudgedToday({ at }, us, new Date("2027-01-01T05:01:00Z")), false);
  assert.equal(nudgedToday(null, us, now), false);
});
test("chapter runs are summarised", () => {
  assert.equal(summarizeChapters(["John 1", "John 2", "John 3", "Psalms 1", "1 John 2"]), "John 1–3, Psalms 1, 1 John 2");
});
test("notes are trimmed, bounded and need content", () => {
  assert.equal(cleanNote({ chapter: "John 3", text: "  ", verse: "999" }), null);
  const n = cleanNote({ chapter: "John 3", text: "x".repeat(900), verse: "16" }, 1);
  assert.equal(n.text.length, 500);
  assert.equal(n.verse, 16);
  let notes = [];
  for (let i = 1; i <= 8; i++) notes = withNote(notes, { chapter: `John ${i}` });
  assert.equal(notes.length, 6);
  assert.equal(withNote(notes, { chapter: "John 8", text: "again" }).length, 6);
});
test("feed is newest first and skips undone days", () => {
  const f = buildFeed({ a: [{ date: "2027-01-01", at: 5, chapters: ["John 1"] }], b: [{ date: "2027-01-01", at: 9, chapters: ["John 2"] }, { date: "2026-12-31", at: 1, chapters: [] }] });
  assert.deepEqual(f.map((x) => x.uid), ["b", "a"]);
});
test("invite codes survive links, spacing and case", () => {
  const code = makeCode();
  assert.equal(parseCode(code.toLowerCase()), code);
  const link = inviteLink("https://x.github.io", "/fun-apps/bible-tracker/", code);
  assert.equal(link, `https://x.github.io/fun-apps/bible-tracker/?invite=${code}`);
  assert.equal(parseCode(link), code);
  assert.equal(parseCode("nope"), "");
});
