// Every app's uploadable artwork, in one place. To give another app an asset library,
// add an entry here and have that app read Firestore appAssets/{appId}.
import { bookArt } from "../../../bible-tracker/src/art/bookArt.js";
import { BIBLE_BOOKS } from "../../../bible-tracker/src/data/books.js";

export type AssetSlot = {
  id: string;          // key in the manifest, e.g. "Genesis"
  label: string;
  group: string;
  preview?: () => string; // what the app shows when nothing is uploaded
};

export type AssetCollection = {
  key: string;         // field in appAssets/{appId}, e.g. "books"
  label: string;
  hint: string;
  aspect: number;      // width / height the app displays it at
  maxWidth: number;    // uploads are resized to this
  slots: AssetSlot[];
};

export type AssetApp = { id: string; name: string; href: string; collections: AssetCollection[] };

export const ASSET_APPS: AssetApp[] = [
  {
    id: "bible-tracker",
    name: "Bible Tracker",
    href: "./bible-tracker/",
    collections: [
      {
        key: "books",
        label: "Book artwork",
        hint: "Shown on the Up Next card, book headers, the library and Discoveries. Wide images work best (about 12:5). The app crops to fit, keeping the centre.",
        aspect: 720 / 300,
        maxWidth: 1600,
        slots: BIBLE_BOOKS.map((b) => ({
          id: b.name,
          label: b.name,
          group: b.testament === "OT" ? "Old Testament" : "New Testament",
          preview: () => bookArt(b.name, { shape: "banner", mode: "light" }),
        })),
      },
    ],
  },
];

/** "1-samuel.webp", "1 Samuel.png", "song_of_solomon.jpg" → slot id. */
export function matchSlot(fileName: string, slots: AssetSlot[]): AssetSlot | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "");
  const n = norm(fileName);
  const exact = slots.find((s) => norm(s.id) === n);
  if (exact) return exact;
  return slots
    .filter((s) => norm(s.id).length > 3 && n.startsWith(norm(s.id)))
    .sort((a, b) => norm(b.id).length - norm(a.id).length)[0];
}
