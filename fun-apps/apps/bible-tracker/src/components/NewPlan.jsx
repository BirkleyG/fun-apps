import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { BIBLE_BOOKS, BOOK_CATS, catFilter } from "../data/books";
import { getChapterList, PLAN_TYPES } from "../lib/plans";
import { addDays, fmtDate, todayStr } from "../lib/dates";
import { Icon } from "./Icon";
import { Sheet } from "./ui";
import { BookArt } from "../lib/assets";

const PLAN_ART = { canonical: "Genesis", chronological: "Exodus", nt: "Matthew", ot: "Isaiah", gospels: "John", custom: "Psalms" };

export function NewPlan({ onClose, onCreate }) {
  const [step, setStep] = useState(1);
  const [type, setType] = useState(null);
  const [customBooks, setCustomBooks] = useState(BIBLE_BOOKS.map((b) => ({ name: b.name, selected: true })));
  const [showCustom, setShowCustom] = useState(false);
  const [startMode, setStartMode] = useState("fresh");
  const [startChapter, setStartChapter] = useState("");
  const [name, setName] = useState("");
  const [targetDate, setTargetDate] = useState("");

  const chs = useMemo(() => (type ? getChapterList(type, customBooks) : []), [type, customBooks]);
  const typeLabel = PLAN_TYPES.find((t) => t.id === type)?.label || "Custom";

  if (showCustom) return <CustomBookPicker initialBooks={customBooks} onConfirm={(b) => { setCustomBooks(b); setShowCustom(false); setStep(2); }} onBack={() => { setShowCustom(false); setType(null); }} />;

  const create = () => {
    const readings = [];
    const today = todayStr();
    if (startMode === "mid" && startChapter) {
      const idx = chs.indexOf(startChapter);
      const base = Date.now() - idx * 1000;
      if (idx > 0) chs.slice(0, idx).forEach((c, i) => readings.push({ chapter: c, date: today, ts: base + i, backfilled: true }));
    }
    onCreate({ id: Date.now().toString(), name: name.trim() || `${typeLabel} Plan`, type, chapters: chs, readings, createdAt: today, targetDate: targetDate || null });
  };

  const footer = <>
    {step > 1 && <button className="btn btn-ghost" onClick={() => setStep((s) => s - 1)}>Back</button>}
    {step < 3 && type && <button className="btn btn-primary" disabled={step === 2 && startMode === "mid" && !startChapter} onClick={() => setStep((s) => s + 1)}>Next</button>}
    {step === 3 && <button className="btn btn-primary" onClick={create}><Icon type="leaf" size={16} />Create plan</button>}
  </>;

  const perDay = targetDate ? (chs.length - (startMode === "mid" && startChapter ? chs.indexOf(startChapter) : 0)) / Math.max(1, (new Date(targetDate) - new Date(todayStr())) / 86400000 + 1) : null;

  return (
    <Sheet title="New reading plan" subtitle={["Choose a path", "Where are you starting?", "Name it and set a pace"][step - 1]} onClose={onClose} footer={footer}>
      {step === 1 && PLAN_TYPES.map((tp) => (
        <button key={tp.id} className={`option ${type === tp.id ? "on" : ""}`} style={{ padding: 0, overflow: "hidden" }}
          onClick={() => { setType(tp.id); tp.id === "custom" ? setShowCustom(true) : setStep(2); }}>
          <div style={{ width: 70, alignSelf: "stretch", flexShrink: 0 }}><BookArt book={PLAN_ART[tp.id]} shape="square" /></div>
          <div style={{ flex: 1, padding: "11px 4px" }}><b>{tp.label}</b><span className="small muted">{tp.desc}</span></div>
          <Icon type="chevron-right" size={15} color="var(--ink-3)" style={{ marginRight: 12 }} />
        </button>
      ))}

      {step === 2 && <>
        {[["fresh", "Start fresh", "Begin with the very first chapter"], ["mid", "I'm already partway", "Pick where you are and earlier chapters are checked off"]].map(([m, l, d]) => (
          <button key={m} className={`option ${startMode === m ? "on" : ""}`} onClick={() => setStartMode(m)}>
            <div><b>{l}</b><span className="small muted">{d}</span></div>
            {startMode === m && <Icon type="check-circle" size={18} color="var(--leaf)" />}
          </button>
        ))}
        {startMode === "mid" && (
          <select className="field" style={{ marginTop: 10 }} value={startChapter} onChange={(e) => setStartChapter(e.target.value)}>
            <option value="">Choose your next chapter…</option>
            {chs.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
      </>}

      {step === 3 && <>
        <label className="small muted">Plan name
          <input className="field display" style={{ marginTop: 6, fontSize: 20 }} value={name} autoFocus onChange={(e) => setName(e.target.value)} placeholder={`My ${typeLabel} Plan`} />
        </label>
        <p className="small muted" style={{ margin: "16px 0 6px" }}>Finish by <span className="faint">(optional, gives you a daily pace)</span></p>
        <div className="chips" style={{ marginBottom: 8 }}>
          {[["90 days", 89], ["6 months", 182], ["1 year", 364], ["None", null]].map(([l, d]) => (
            <button key={l} className={`chip ${(d == null ? !targetDate : targetDate === addDays(todayStr(), d)) ? "on" : ""}`} onClick={() => setTargetDate(d == null ? "" : addDays(todayStr(), d))}>{l}</button>
          ))}
        </div>
        <input className="field" type="date" min={todayStr()} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        <div className="note ok" style={{ marginTop: 14 }}>
          <b>{chs.length.toLocaleString()} chapters</b> · {typeLabel} · {startMode === "mid" && startChapter ? `starting at ${startChapter}` : "from the beginning"}
          {perDay && <><br />About <b>{perDay.toFixed(1)} chapters a day</b> to finish by {fmtDate(targetDate)}.</>}
        </div>
      </>}
    </Sheet>
  );
}

function CustomBookPicker({ initialBooks, onConfirm, onBack }) {
  const [books, setBooks] = useState(initialBooks);
  const [cat, setCat] = useState("all");
  const [view, setView] = useState("browse");
  const [dragIdx, setDragIdx] = useState(null);
  const [overIdx, setOverIdx] = useState(null);
  const visible = books.filter((b) => { const bd = BIBLE_BOOKS.find((x) => x.name === b.name); return bd && catFilter(bd, cat); });
  const selected = books.filter((b) => b.selected);
  const allVisSel = visible.length > 0 && visible.every((b) => b.selected);
  const toggle = (n) => setBooks((p) => p.map((b) => (b.name === n ? { ...b, selected: !b.selected } : b)));
  const toggleAll = () => { const ns = new Set(visible.map((b) => b.name)); setBooks((p) => p.map((b) => (ns.has(b.name) ? { ...b, selected: !allVisSel } : b))); };
  const move = (from, to) => {
    if (from == null || from === to || to < 0 || to >= selected.length) return;
    const ns = selected.map((b) => b.name);
    const [mv] = ns.splice(from, 1); ns.splice(to, 0, mv);
    const nSet = new Set(ns);
    setBooks((p) => [...ns.map((n) => p.find((b) => b.name === n)), ...p.filter((b) => !nSet.has(b.name))]);
  };
  const chapters = (n) => BIBLE_BOOKS.find((b) => b.name === n)?.chapters || 0;

  return createPortal(
    <div className="overlay" style={{ alignItems: "stretch", padding: 0 }}>
      <div className="sheet" style={{ maxWidth: 560, maxHeight: "100dvh", height: "100dvh", borderRadius: 0, margin: "0 auto" }}>
        <div className="sheet-head" style={{ paddingTop: "calc(14px + env(safe-area-inset-top, 0px))", alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon type="chevron-left" size={16} /></button>
          <div style={{ flex: 1 }}><h2>Custom plan</h2><p className="tiny faint">{selected.length} of 66 books · {selected.reduce((a, b) => a + chapters(b.name), 0)} chapters</p></div>
          <button className="btn btn-primary btn-sm" disabled={!selected.length} onClick={() => onConfirm(books)}>Continue</button>
        </div>
        <div style={{ padding: "10px 16px", borderBottom: "1px solid var(--line)", display: "grid", gap: 10 }}>
          <div className="seg" style={{ justifySelf: "start" }}>
            <button className={view === "browse" ? "on" : ""} onClick={() => setView("browse")}>Choose books</button>
            <button className={view === "order" ? "on" : ""} onClick={() => setView("order")}>Reading order ({selected.length})</button>
          </div>
          {view === "browse" && <div className="chips">{Object.entries(BOOK_CATS).map(([id, { label }]) => <button key={id} className={`chip ${cat === id ? "on" : ""}`} onClick={() => setCat(id)}>{label}</button>)}</div>}
        </div>
        <div className="sheet-body">
          {view === "browse" && <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span className="small muted">{visible.filter((b) => b.selected).length} / {visible.length} selected</span>
              <button className="btn btn-quiet btn-sm" onClick={toggleAll}>{allVisSel ? "Deselect all" : "Select all"}</button>
            </div>
            {visible.map((b) => (
              <button key={b.name} className={`option ${b.selected ? "on" : ""}`} style={{ padding: "6px 12px 6px 6px" }} onClick={() => toggle(b.name)}>
                <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ width: 44, height: 34, borderRadius: 9, overflow: "hidden", flexShrink: 0 }}><BookArt book={b.name} shape="square" /></span>
                  <span style={{ fontSize: 16, fontWeight: b.selected ? 600 : 400 }}>{b.name}</span>
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="tiny faint">{chapters(b.name)} ch.</span>
                  <Icon type={b.selected ? "check-circle" : "plus"} size={18} color={b.selected ? "var(--leaf)" : "var(--ink-3)"} />
                </span>
              </button>
            ))}
          </>}
          {view === "order" && (selected.length === 0
            ? <p className="muted" style={{ textAlign: "center", padding: 40 }}>No books selected yet.</p>
            : selected.map((b, i) => (
              <div key={b.name} draggable onDragStart={() => setDragIdx(i)} onDragOver={(e) => { e.preventDefault(); setOverIdx(i); }} onDrop={(e) => { e.preventDefault(); move(dragIdx, i); setDragIdx(null); setOverIdx(null); }} onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                className={`option ${overIdx === i ? "on" : ""}`} style={{ cursor: "grab", opacity: dragIdx === i ? 0.4 : 1, padding: "9px 10px" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Icon type="drag" size={16} color="var(--ink-3)" />
                  <span className="num faint" style={{ width: 20, textAlign: "right" }}>{i + 1}</span>
                  <span>{b.name}</span>
                </span>
                <span style={{ display: "flex", gap: 2 }}>
                  <button className="btn-quiet" style={{ padding: 6, borderRadius: 8 }} onClick={() => move(i, i - 1)} aria-label="Move up"><Icon type="chevron-down" size={14} style={{ transform: "rotate(180deg)" }} /></button>
                  <button className="btn-quiet" style={{ padding: 6, borderRadius: 8 }} onClick={() => move(i, i + 1)} aria-label="Move down"><Icon type="chevron-down" size={14} /></button>
                  <button className="btn-quiet" style={{ padding: 6, borderRadius: 8 }} onClick={() => toggle(b.name)} aria-label="Remove"><Icon type="x" size={14} /></button>
                </span>
              </div>
            )))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function LogReading({ onClose, onLog }) {
  const [book, setBook] = useState("");
  const [ch, setCh] = useState("");
  const bd = BIBLE_BOOKS.find((b) => b.name === book);
  return (
    <Sheet title="Log a reading" subtitle="Something you read outside your plans" onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!book || !ch} onClick={() => { onLog(`${book} ${ch}`); onClose(); }}>Log reading</button></>}>
      {bd && <div style={{ height: 110, borderRadius: 14, overflow: "hidden", marginBottom: 12 }}><BookArt book={book} /></div>}
      <div style={{ display: "grid", gap: 10 }}>
        <select className="field" value={book} onChange={(e) => { setBook(e.target.value); setCh(""); }}>
          <option value="">Choose a book…</option>
          <optgroup label="Old Testament">{BIBLE_BOOKS.filter((b) => b.testament === "OT").map((b) => <option key={b.name}>{b.name}</option>)}</optgroup>
          <optgroup label="New Testament">{BIBLE_BOOKS.filter((b) => b.testament === "NT").map((b) => <option key={b.name}>{b.name}</option>)}</optgroup>
        </select>
        {bd && (
          <div className="pills" style={{ padding: 0 }}>
            {Array.from({ length: bd.chapters }, (_, i) => String(i + 1)).map((n) => (
              <button key={n} className={`pill ${ch === n ? "done" : ""}`} style={ch === n ? { background: "var(--leaf)", color: "var(--on-leaf)" } : undefined} onClick={() => setCh(n)}>{n}</button>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
