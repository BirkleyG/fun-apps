// Pure helpers for the "Install to Home Screen" guide.

/** iPadOS reports itself as a Mac, so a touch screen decides it. */
export function detectPlatform(ua = "", touchPoints = 0) {
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1)) return "ios";
  return "android";
}

const STEPS = {
  ios: [
    { screen: "browser", text: "Open this page in Safari and tap the Share button (it may be behind the ••• button)." },
    { screen: "menu", text: "Scroll down and tap Add to Home Screen.", target: "Add to Home Screen", rows: ["Copy", "Add Bookmark", "Add to Home Screen", "Find on Page"] },
    { screen: "confirm", text: "Tap Add in the top corner.", target: "Add" },
    { screen: "home", text: "Open Scripture from your Home Screen." },
  ],
  android: [
    { screen: "browser", text: "Open this page in Chrome and tap the ⋮ menu." },
    { screen: "menu", text: "Tap Add to Home screen or Install app.", target: "Add to Home screen", rows: ["New tab", "Bookmarks", "Add to Home screen", "Settings"] },
    { screen: "confirm", text: "Tap Install.", target: "Install" },
    { screen: "home", text: "Open Scripture from your Home Screen or app list." },
  ],
};
export const installSteps = (platform) => STEPS[platform] || STEPS.android;

/** The guide's shareable link: drops invite codes and anything else in the address. */
export function inviteSafeUrl(href) {
  const u = new URL(href);
  return `${u.origin}${u.pathname}?install=1`;
}
