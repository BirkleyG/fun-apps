// Artwork uploaded from the Fun Apps admin page overrides the generated watercolors.
// Manifest lives at Firestore appAssets/bible-tracker: { books: { [bookName]: { url } }, backdrop: { url } }.
import { createContext, createElement, useContext, useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { bookArt } from "../art/bookArt";

const KEY = "bt-art-manifest";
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
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uploaded]);
  return createElement("img", {
    src: uploaded && !failed ? uploaded : generated,
    onError: () => setFailed(true),
    alt, loading: "lazy", decoding: "async", draggable: false,
    className: `book-art ${className}`, style,
  });
}
