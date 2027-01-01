// Artwork uploaded from the Fun Apps admin page overrides the generated watercolors.
// Manifest lives at Firestore appAssets/bible-tracker: { books: { [bookName]: { url } }, backdrop: { url } }.
import { createContext, createElement, useContext, useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { bookArt } from "../art/bookArt";

const KEY = "bt-art-manifest";

/** Painted artwork that ships with the app (public/art). */
export const artUrl = (name) => `${import.meta.env.BASE_URL}art/${name.toLowerCase().replace(/ /g, "-")}.webp`;
const ArtContext = createContext({ manifest: {}, mode: "light" });

function readCached() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } }

export function ArtProvider({ mode, children }) {
  const [manifest, setManifest] = useState(readCached);
  useEffect(() => onSnapshot(
    doc(db, "appAssets", "bible-tracker"),
    (snap) => { const d = snap.data() || {}; setManifest(d); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } },
    () => undefined,
  ), []);
  const value = useMemo(() => ({ manifest, mode }), [manifest, mode]);
  return createElement(ArtContext.Provider, { value }, children);
}

export const useArt = () => useContext(ArtContext);

export function useBookArtSrc(book, shape = "banner") {
  const { manifest, mode } = useArt();
  const uploaded = manifest?.books?.[book]?.url;
  const generated = useMemo(() => (book ? bookArt(book, { shape, mode }) : ""), [book, shape, mode]);
  return { uploaded, generated };
}

export function BookArt({ book, shape = "banner", className = "", style, alt = "" }) {
  const { uploaded, generated } = useBookArtSrc(book, shape);
  // Admin upload, then the shipped painting, then the generated watercolour.
  const sources = [uploaded, book && artUrl(book), generated].filter(Boolean);
  const [failed, setFailed] = useState(0);
  useEffect(() => setFailed(0), [uploaded, book]);
  return createElement("img", {
    src: sources[Math.min(failed, sources.length - 1)],
    onError: () => setFailed((n) => n + 1),
    alt, loading: "lazy", decoding: "async", draggable: false,
    className: `book-art ${className}`, style,
  });
}
