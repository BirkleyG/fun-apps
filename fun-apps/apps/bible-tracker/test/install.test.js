import test from "node:test";
import assert from "node:assert/strict";
import { detectPlatform, installSteps, inviteSafeUrl } from "../src/lib/install.js";

test("picks the platform, including iPads that claim to be Macs", () => {
  assert.equal(detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), "ios");
  assert.equal(detectPlatform("Mozilla/5.0 (Macintosh)", 5), "ios");
  assert.equal(detectPlatform("Mozilla/5.0 (Linux; Android 15)", 5), "android");
});
test("both platforms have steps ending on the home screen", () => {
  for (const p of ["ios", "android"]) assert.equal(installSteps(p).at(-1).screen, "home");
});
test("the shared link carries no invite code", () => {
  assert.equal(inviteSafeUrl("https://x.io/fun-apps/bible-tracker/?invite=ABC#a"), "https://x.io/fun-apps/bible-tracker/?install=1");
});
