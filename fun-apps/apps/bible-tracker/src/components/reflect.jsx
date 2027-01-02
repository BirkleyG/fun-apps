// The end-of-chapter favorite-verse card, the reflection editor and the journal list.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { Card, Sheet, Toggle } from "./ui";
import { byBibleOrder, questionFor, readDraft, shareChoice, TEXT_MAX, versePages, writeDraft } from "../lib/reflect";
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

/** Says who will see it, right next to the save button. `share` is { state, remembered }. */
function ShareRow({ on, share, wasShared, onChange }) {
  const can = share.state === "ok";
  const label = on
    ? (share.state === "setting" ? "Shared, but hidden while sharing is off" : "Friends can see this")
    : share.state === "setting" ? "Only you: sharing is off in Settings"
      : share.state === "unavailable" ? "Only you: sharing notes isn't available yet" : "Only you can see this";
  return (
    <div className={`share-row ${on ? "on" : ""}`}>
      <Icon type={on ? "users" : "lock"} size={15} />
      <span aria-live="polite">{label}</span>
      {(can || wasShared) && <Toggle on={on} onChange={onChange} label="Share with friends" />}
    </div>
  );
}

/**
 * Non-modal: the page behind stays usable and the chapter is already saved.
 * Pass and X both leave without saving.
 */
export function VerseDock({ chapter, entry, share, hidden, onKeep, onWrite, onClose, onDirty }) {
  const [verse, setVerse] = useState(null);
  const [choice, setChoice] = useState(null); // null until the switch is touched
  const can = share.state === "ok";
  // A private reflection already written for this chapter isn't visible here, so it can't be shared from here.
  const hiddenNote = !!entry && !entry.share && !!entry.text;
  const on = choice ?? shareChoice(entry, share.remembered, can);
  const changes = (v) => ({ verse: v, ...(hiddenNote ? {} : { share: on }) });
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
        <button className="dock-write" onClick={() => onWrite(verse, choice)}>
          <Icon type="edit" size={16} />Write a reflection
        </button>
      </div>
      {hiddenNote
        ? <p className="share-row"><Icon type="lock" size={15} /><span>Only you: your reflection here is private. Open it to share.</span></p>
        : <ShareRow on={on} share={share} wasShared={!!entry?.share} onChange={setChoice} />}
      <div className="dock-foot">
        <button className="btn btn-ghost" onClick={onClose}>Pass</button>
        <button className="btn btn-primary" disabled={verse == null} onClick={() => onKeep(changes(verse), choice)}>{verse == null ? "Keep verse" : `Keep verse ${verse}`}</button>
      </div>
    </section>,
    document.body,
  );
}

export function ReflectSheet({ uid, chapter, entry, startVerse, startShare, share, onSave, onDelete, onClose }) {
  // `draft` holds only what has been changed and not yet saved; it survives an accidental close.
  const [draft, setDraft] = useState(() => {
    const kept = readDraft(uid, chapter);
    const next = startVerse != null && startVerse !== entry?.verse ? { ...kept, verse: startVerse } : kept;
    return startShare != null ? { ...next, share: startShare } : next;
  });
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { writeDraft(uid, chapter, draft); }, [uid, chapter, draft]);
  const text = draft.text ?? entry?.text ?? "";
  const verse = draft.verse !== undefined ? draft.verse : entry?.verse ?? null;
  // A new note can only be shared when sharing actually works; a shared one can always be pulled back.
  const on = (share.state === "ok" || !!entry?.share) && (draft.share ?? shareChoice(entry, share.remembered, true));
  const changed = text !== (entry?.text || "") || verse !== (entry?.verse ?? null) || (!!entry && on !== entry.share);
  const done = (fn) => { writeDraft(uid, chapter, {}); fn(); onClose(); };

  return (
    <Sheet title={chapter} subtitle={on ? "Your journal, shared with friends" : "Your private journal"} onClose={onClose}
      footer={<>
        <ShareRow on={on} share={share} wasShared={!!entry?.share} onChange={(v) => setDraft((d) => ({ ...d, share: v }))} />
        {entry && (confirm
          ? <span className="foot-left"><button className="btn btn-danger btn-sm" onClick={() => done(onDelete)}>Delete for good</button><button className="btn btn-quiet btn-sm" onClick={() => setConfirm(false)}>Keep</button></span>
          : <span className="foot-left"><button className="btn btn-quiet btn-sm" onClick={() => setConfirm(true)}><Icon type="trash" size={14} />Delete</button></span>)}
        <button className="btn btn-primary" disabled={!changed} onClick={() => done(() => onSave({ ...draft, share: on }, draft.share))}>{on && share.state === "ok" ? "Save and share" : "Save"}</button>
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
      <Card title="Journal" subtitle="Your favorite verses and reflections. Friends see only the ones marked shared.">
        {saved.length === 0 && <p className="muted">Nothing here yet. Finish a chapter and keep a verse, or add one below.</p>}
        {saved.map((c) => (
          <button key={c} className="option" onClick={() => onOpen(c)}>
            <span style={{ minWidth: 0 }}>
              <b>{c}</b>
              {entries[c].text && <span className="journal-snip">{entries[c].text}</span>}
            </span>
            {entries[c].share && <span className="shared-mark" title="Shared with friends"><Icon type="users" size={14} />Shared</span>}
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
