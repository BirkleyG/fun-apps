// The end-of-chapter favorite-verse card, the reflection editor and the journal list.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { Card, Sheet } from "./ui";
import { byBibleOrder, questionFor, readDraft, TEXT_MAX, versePages, writeDraft } from "../lib/reflect";
import { verseCount } from "../data/verses";

/** Verse numbers only. Long chapters are split into ranges, so every verse stays a comfortable tap. */
export function VersePicker({ chapter, value, onChange }) {
  const pages = versePages(verseCount(chapter));
  const [page, setPage] = useState(() => Math.max(0, pages.findIndex(([a, b]) => value >= a && value <= b)));
  const [from, to] = pages[page] || pages[0] || [1, 0];
  return (
    <div className="verse-picker">
      {pages.length > 1 && (
        <div className="chips" role="group" aria-label="Verse range">
          {pages.map(([a, b], i) => (
            <button key={a} type="button" className={`chip num ${i === page ? "on" : ""} ${value >= a && value <= b ? "has" : ""}`} aria-pressed={i === page} onClick={() => setPage(i)}>{a}–{b}</button>
          ))}
        </div>
      )}
      <div className="verse-grid" role="group" aria-label={`Verses in ${chapter}`}>
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((v) => (
          <button key={v} type="button" className={`verse-dot num ${v === value ? "on" : ""}`} aria-pressed={v === value} aria-label={`Verse ${v}`}
            onClick={() => onChange(v === value ? null : v)}>{v}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * Non-modal: the page behind stays usable and the chapter is already saved.
 * Pass and X both leave without saving.
 */
export function VerseDock({ chapter, hidden, onKeep, onWrite, onClose, onDirty }) {
  const [verse, setVerse] = useState(null);
  const pick = (v) => { setVerse(v); onDirty(v != null); };
  useEffect(() => {
    if (hidden) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden, onClose]);
  return createPortal(
    <section className="reflect-dock" role="dialog" aria-label={`Favorite verse from ${chapter}`} style={hidden ? { display: "none" } : undefined}>
      <div className="dock-head">
        <div>
          <p className="eyebrow">{chapter} · optional</p>
          <h2>A favorite verse?</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close without saving"><Icon type="x" size={16} /></button>
      </div>
      <div className="dock-body">
        <VersePicker chapter={chapter} value={verse} onChange={pick} />
        <button className="dock-write" onClick={() => onWrite(verse)}>
          <Icon type="edit" size={16} />Write a reflection<span className="faint tiny"><Icon type="lock" size={11} />only you</span>
        </button>
      </div>
      <div className="dock-foot">
        <button className="btn btn-ghost" onClick={onClose}>Pass</button>
        <button className="btn btn-primary" disabled={verse == null} onClick={() => onKeep(verse)}>{verse == null ? "Keep verse" : `Keep verse ${verse}`}</button>
      </div>
    </section>,
    document.body,
  );
}

export function ReflectSheet({ uid, chapter, entry, startVerse, onSave, onDelete, onClose }) {
  // `draft` holds only what has been changed and not yet saved; it survives an accidental close.
  const [draft, setDraft] = useState(() => {
    const kept = readDraft(uid, chapter);
    return startVerse != null && startVerse !== entry?.verse ? { ...kept, verse: startVerse } : kept;
  });
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { writeDraft(uid, chapter, draft); }, [uid, chapter, draft]);
  const text = draft.text ?? entry?.text ?? "";
  const verse = draft.verse !== undefined ? draft.verse : entry?.verse ?? null;
  const changed = text !== (entry?.text || "") || verse !== (entry?.verse ?? null);
  const done = (fn) => { writeDraft(uid, chapter, {}); fn(); onClose(); };

  return (
    <Sheet title={chapter} subtitle="Private. Only you can see this." onClose={onClose}
      footer={<>
        {entry && (confirm
          ? <span className="foot-left"><button className="btn btn-danger btn-sm" onClick={() => done(onDelete)}>Delete for good</button><button className="btn btn-quiet btn-sm" onClick={() => setConfirm(false)}>Keep</button></span>
          : <span className="foot-left"><button className="btn btn-quiet btn-sm" onClick={() => setConfirm(true)}><Icon type="trash" size={14} />Delete</button></span>)}
        <button className="btn btn-primary" disabled={!changed} onClick={() => done(() => onSave(draft))}>Save</button>
      </>}>
      <div className="form">
        <label>{questionFor(chapter)}
          <textarea className="field" rows={6} maxLength={TEXT_MAX} value={text} onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))} placeholder="A word, a line, a page. Whatever you like." />
        </label>
        {changed && <p className="tiny faint">Not saved yet. Closing keeps your draft on this device. <button className="link-btn" onClick={() => setDraft({})}>Discard changes</button></p>}
        <div>
          <p className="eyebrow" style={{ marginBottom: 8 }}>Favorite verse{verse ? ` · ${verse}` : " · none"}</p>
          <VersePicker chapter={chapter} value={verse} onChange={(v) => setDraft((d) => ({ ...d, verse: v }))} />
        </div>
      </div>
    </Sheet>
  );
}

export function Journal({ entries, finished, onOpen }) {
  const saved = Object.keys(entries).sort(byBibleOrder);
  const others = [...new Set(finished)].filter((c) => !entries[c] && verseCount(c)).sort(byBibleOrder);
  return (
    <div className="page">
      <Card title="Journal" subtitle="Your favorite verses and reflections. Only you can see them.">
        {saved.length === 0 && <p className="muted">Nothing here yet. Finish a chapter and keep a verse, or add one below.</p>}
        {saved.map((c) => (
          <button key={c} className="option" onClick={() => onOpen(c)}>
            <span style={{ minWidth: 0 }}>
              <b>{c}</b>
              {entries[c].text && <span className="journal-snip">{entries[c].text}</span>}
            </span>
            {entries[c].verse && <span className="verse-chip num">v. {entries[c].verse}</span>}
          </button>
        ))}
        {others.length > 0 && (
          <label className="small muted" style={{ display: "grid", gap: 5, marginTop: 14 }}>Add to a chapter you've finished
            <select className="field" value="" onChange={(e) => e.target.value && onOpen(e.target.value)}>
              <option value="">Choose a chapter…</option>
              {others.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        )}
      </Card>
    </div>
  );
}
