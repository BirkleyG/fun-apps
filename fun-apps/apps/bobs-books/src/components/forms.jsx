import React, { useState } from "react";
import { Books, Headphones } from "@phosphor-icons/react";
import { ART, DEFAULT_GENRES, DEFAULT_TAGS, artId, tagList } from "../lib/data";
import { bookLook } from "../lib/palette";
import { addDays, fmtMinutes, plural, today, toLocalInput } from "../lib/dates";
import { Art, Cover } from "./Cover";
import { Bar, Btn, Confetti, Dialog, DialogHead, Field, Segmented, StarInput } from "./ui";

export const place = (book, value) => (book?.format === "audible" ? fmtMinutes(value) : `page ${Number(value || 0).toLocaleString()}`);

export function BookForm({ initial, settings, onSave, onClose }) {
  const genres = settings.genres || DEFAULT_GENRES;
  const [f, setF] = useState(() => ({
    title: "", author: "", genre: "", format: "paged", totalPages: "", totalMinutes: "", rating: "", review: "",
    ...initial,
    icon: artId(initial?.icon || initial?.emoji),
    tags: initial?.tags || "",
  }));
  const [hours, setHours] = useState(initial?.totalMinutes ? String(Math.floor(initial.totalMinutes / 60)) : "");
  const [mins, setMins] = useState(initial?.totalMinutes ? String(initial.totalMinutes % 60) : "");
  const [errors, setErrors] = useState({});
  // A new book gets its real id now, so the preview is the cover it will keep.
  const [id] = useState(() => initial?.id || Math.random().toString(36).slice(2, 10));
  const set = (k) => (e) => { const v = e?.target ? e.target.value : e; setF((p) => ({ ...p, [k]: v })); setErrors((p) => ({ ...p, [k]: null })); };

  const chosen = tagList(f);
  const allTags = [...new Set([...(settings.tags || DEFAULT_TAGS), ...chosen])];
  const toggleTag = (t) => set("tags")((chosen.includes(t) ? chosen.filter((x) => x !== t) : [...chosen, t]).join(", "));
  const genreNames = [...new Set([...genres.map((g) => g.name), ...(f.genre ? [f.genre] : [])])];

  const submit = (e) => {
    e.preventDefault();
    const minutes = (parseInt(hours, 10) || 0) * 60 + (parseInt(mins, 10) || 0);
    const pages = parseInt(f.totalPages, 10) || 0;
    const bad = {};
    if (!f.title.trim()) bad.title = "Add a title.";
    if (!f.author.trim()) bad.author = "Add an author.";
    if (f.format === "paged" && pages < 1) bad.length = "How many pages is it?";
    if (f.format === "audible" && minutes < 1) bad.length = "How long is it?";
    setErrors(bad);
    if (Object.keys(bad).length) {
      const first = bad.title ? "book-title" : bad.author ? "book-author" : f.format === "paged" ? "book-pages" : "book-hours";
      document.getElementById(first)?.focus();
      return;
    }
    onSave({ ...f, id, title: f.title.trim(), author: f.author.trim(), emoji: "", totalPages: pages, totalMinutes: minutes, rating: f.rating ? parseFloat(f.rating) : null });
  };

  const preview = { ...f, id };
  const look = bookLook(preview, genres);
  return (
    <Dialog label={initial ? "Edit book" : "Add a book"} wide onClose={onClose}>
      <DialogHead title={initial ? "Edit book" : "Add a book"} onClose={onClose} />
      <form onSubmit={submit} className="book-form" noValidate>
        <div className="book-form-preview" style={{ background: look.soft }}>
          <Cover book={{ ...preview, title: f.title || "Your title" }} genres={genres} />
        </div>
        <div className="book-form-fields">
          <Field label="Title" error={errors.title}><input id="book-title" data-autofocus={initial ? undefined : ""} value={f.title} onChange={set("title")} autoComplete="off" /></Field>
          <Field label="Author" error={errors.author}><input id="book-author" value={f.author} onChange={set("author")} autoComplete="off" /></Field>
          <div className="row2">
            <Field label="Genre">
              <select id="book-genre" value={f.genre} onChange={set("genre")}>
                <option value="">None</option>
                {genreNames.map((g) => <option key={g}>{g}</option>)}
              </select>
            </Field>
            <div className="field">
              <span>Format</span>
              <Segmented label="Format" className="fill" value={f.format} onChange={set("format")} options={[["paged", <><Books size={17} aria-hidden="true" /> Print</>], ["audible", <><Headphones size={17} aria-hidden="true" /> Audio</>]]} />
            </div>
          </div>
          {f.format === "paged" ? (
            <Field label="Pages" error={errors.length}><input id="book-pages" type="number" inputMode="numeric" min="1" value={f.totalPages || ""} onChange={set("totalPages")} /></Field>
          ) : (
            <div className="row2">
              <Field label="Hours" error={errors.length}><input id="book-hours" type="number" inputMode="numeric" min="0" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
              <Field label="Minutes"><input id="book-minutes" type="number" inputMode="numeric" min="0" max="59" value={mins} onChange={(e) => setMins(e.target.value)} /></Field>
            </div>
          )}
          <fieldset>
            <legend>Cover art</legend>
            <div className="art-pick">
              {ART.map(([key, label]) => (
                <button key={key} type="button" aria-pressed={f.icon === key} aria-label={label} title={label} onClick={() => set("icon")(key)}>
                  <Art id={key} look={look} />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Tags</legend>
            <div className="chips">
              {allTags.map((t) => <button key={t} type="button" className="chip" aria-pressed={chosen.includes(t)} onClick={() => toggleTag(t)}>{t}</button>)}
            </div>
          </fieldset>
          <div className="field"><span>Rating</span><StarInput value={f.rating} onChange={set("rating")} size={28} /></div>
        </div>
        <footer className="dialog-foot">
          <Btn kind="quiet" onClick={onClose}>Cancel</Btn>
          <Btn kind="solid" type="submit">{initial ? "Save changes" : "Add to library"}</Btn>
        </footer>
      </form>
    </Dialog>
  );
}

export function SessionForm({ ix, book: preset, initial, genres, onSave, onClose }) {
  const [bookId, setBookId] = useState(initial?.bookId || preset?.id || ix.withStatus("reading")[0]?.id || ix.books[0]?.id || "");
  const book = ix.book(bookId);
  const audio = book?.format === "audible";
  const meta = ix.meta(book);
  const start = initial?.endValue ?? "";
  const [value, setValue] = useState(String(start));
  const [hours, setHours] = useState(start === "" ? "" : String(Math.floor(start / 60)));
  const [mins, setMins] = useState(start === "" ? "" : String(start % 60));
  const [date, setDate] = useState(toLocalInput(initial?.date));
  const [dur, setDur] = useState(initial?.durationMinutes ? String(initial.durationMinutes) : "");
  const [correction, setCorrection] = useState(!!initial?.isCorrection);
  const [error, setError] = useState("");

  const typed = audio ? hours !== "" || mins !== "" : value !== "";
  const end = audio ? (parseInt(hours, 10) || 0) * 60 + (parseInt(mins, 10) || 0) : parseInt(value, 10);
  const setEnd = (n) => {
    const v = Math.min(meta.total || n, n);
    setValue(String(v));
    setHours(String(Math.floor(v / 60)));
    setMins(String(v % 60));
    setError("");
  };
  const step = audio ? [15, 30, 60] : [10, 25, 50];

  const submit = (e) => {
    e.preventDefault();
    if (!book) return setError("Pick a book first.");
    if (!typed || Number.isNaN(end) || end < 0) return setError(audio ? "Where did you stop listening?" : "What page are you on now?");
    if (meta.total > 0 && end > meta.total) return setError(`This book ends at ${place(book, meta.total)}.`);
    if (!initial && !correction && end < meta.current) return setError(`You were already at ${place(book, meta.current)}. To move back, tick “Move my bookmark back”.`);
    if (!date) return setError("Add a date.");
    return onSave({ bookId, date: new Date(date).toISOString(), endValue: end, durationMinutes: parseInt(dur, 10) || null, isCorrection: correction });
  };

  const percent = meta.total && typed && end >= 0 ? Math.min(100, Math.round((end / meta.total) * 100)) : meta.percent;
  return (
    <Dialog label={initial ? "Edit session" : "Log reading"} onClose={onClose}>
      <DialogHead title={initial ? "Edit session" : "Log reading"} onClose={onClose} />
      <form onSubmit={submit} noValidate>
        <div className="session-book">
          {book && <Cover book={book} genres={genres} />}
          <div>
            <Field label="Book">
              <select id="session-book" value={bookId} onChange={(e) => { setBookId(e.target.value); setValue(""); setHours(""); setMins(""); setError(""); }}>
                {[["reading", "Reading"], ["want", "Want to read"], ["finished", "Finished"]].map(([key, label]) => {
                  const list = ix.withStatus(key);
                  return list.length ? <optgroup key={key} label={label}>{list.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</optgroup> : null;
                })}
              </select>
            </Field>
            <Bar percent={percent} />
            <small>{percent}%{book && !initial ? `, last at ${place(book, meta.current)} of ${audio ? fmtMinutes(meta.total) : meta.total.toLocaleString()}` : ""}</small>
          </div>
        </div>
        {audio ? (
          <div className="row2">
            <Field label="Stopped at, hours"><input id="session-hours" data-autofocus="" type="number" inputMode="numeric" min="0" value={hours} onChange={(e) => { setHours(e.target.value); setError(""); }} /></Field>
            <Field label="Minutes"><input id="session-minutes" type="number" inputMode="numeric" min="0" value={mins} onChange={(e) => { setMins(e.target.value); setError(""); }} /></Field>
          </div>
        ) : (
          <Field label="I'm on page"><input id="session-page" className="big" data-autofocus="" type="number" inputMode="numeric" min="0" value={value} placeholder={String(meta.current || 0)} onChange={(e) => { setValue(e.target.value); setError(""); }} /></Field>
        )}
        {!initial && book && meta.status !== "finished" && (
          <div className="chips">
            {step.map((n) => <button key={n} type="button" className="chip" onClick={() => setEnd((typed ? end : meta.current) + n)}>+{n}{audio ? " min" : ""}</button>)}
            {meta.total > 0 && <button type="button" className="chip" onClick={() => setEnd(meta.total)}>Finished it</button>}
          </div>
        )}
        <div className="row2 when">
          <Field label="When"><input id="session-date" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Minutes spent" hint="Optional"><input id="session-duration" type="number" inputMode="numeric" min="0" value={dur} onChange={(e) => setDur(e.target.value)} /></Field>
        </div>
        <label className="check"><input id="session-correction" type="checkbox" checked={correction} onChange={(e) => setCorrection(e.target.checked)} /><span>Move my bookmark back<small>Fixes a wrong entry. Doesn't count toward goals.</small></span></label>
        <footer className="dialog-foot">
          {error && <p className="err" role="alert">{error}</p>}
          <Btn kind="quiet" onClick={onClose}>Cancel</Btn>
          <Btn kind="solid" type="submit">{initial ? "Save changes" : "Save"}</Btn>
        </footer>
      </form>
    </Dialog>
  );
}

export function GoalForm({ initial, onSave, onClose }) {
  const [f, setF] = useState({ name: "", startDate: today(), endDate: "", type: "pages", target: "", ...initial });
  const [error, setError] = useState("");
  const set = (k) => (e) => { const v = e?.target ? e.target.value : e; setF((p) => ({ ...p, [k]: v })); setError(""); };
  const submit = (e) => {
    e.preventDefault();
    const target = parseInt(f.target, 10) || 0;
    if (!f.name.trim()) return setError("Give the goal a name.");
    if (target < 1) return setError("Set a target of at least 1.");
    if (!f.startDate || !f.endDate) return setError("Pick a start and end date.");
    if (f.endDate < f.startDate) return setError("The end date is before the start date.");
    return onSave({ ...f, name: f.name.trim(), target });
  };
  const spans = [["30 days", addDays(f.startDate || today(), 29)], ["3 months", addDays(f.startDate || today(), 90)], ["End of year", `${(f.startDate || today()).slice(0, 4)}-12-31`]];
  return (
    <Dialog label={initial ? "Edit goal" : "New goal"} onClose={onClose}>
      <DialogHead title={initial ? "Edit goal" : "New goal"} onClose={onClose} />
      <form onSubmit={submit} noValidate>
        <Field label="Name"><input id="goal-name" data-autofocus="" value={f.name} onChange={set("name")} placeholder="Summer reading" autoComplete="off" /></Field>
        <div className="row2">
          <div className="field"><span>Count</span><Segmented label="Count" className="fill" value={f.type} onChange={set("type")} options={[["pages", "Pages"], ["books", "Books"]]} /></div>
          <Field label="Target"><input id="goal-target" type="number" inputMode="numeric" min="1" value={f.target} onChange={set("target")} /></Field>
        </div>
        <div className="row2">
          <Field label="Starts"><input id="goal-start" type="date" value={f.startDate} onChange={set("startDate")} /></Field>
          <Field label="Ends"><input id="goal-end" type="date" value={f.endDate} onChange={set("endDate")} /></Field>
        </div>
        <div className="chips">{spans.map(([label, d]) => <button key={label} type="button" className="chip" aria-pressed={f.endDate === d} onClick={() => set("endDate")(d)}>{label}</button>)}</div>
        <footer className="dialog-foot">
          {error && <p className="err" role="alert">{error}</p>}
          <Btn kind="quiet" onClick={onClose}>Cancel</Btn>
          <Btn kind="solid" type="submit">{initial ? "Save changes" : "Set goal"}</Btn>
        </footer>
      </form>
    </Dialog>
  );
}

export function ReviewForm({ book, ix, genres, celebrate, onSave, onClose }) {
  const [rating, setRating] = useState(book.rating || 0);
  const [review, setReview] = useState(book.review || "");
  const look = bookLook(book, genres);
  const { days } = ix.meta(book);
  return (
    <Dialog label={celebrate ? "You finished it" : "Your review"} className="review" style={{ "--field": look.base, "--on": look.on }} onClose={onClose}>
      {celebrate && <Confetti colors={[look.base, look.accent, look.second, "#e8401c"]} />}
      <div className="review-top">
        <Cover book={book} genres={genres} />
        <h2>{celebrate ? "You finished it!" : "Your review"}</h2>
        <p>{book.title}{celebrate && days ? `, in ${plural(days, "day")}` : ""}</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); onSave({ rating: rating || null, review: review.trim() }); }}>
        <div className="review-stars"><StarInput value={rating} onChange={setRating} size={40} /></div>
        <Field label="What did you think?" hint="Optional"><textarea id="review-text" rows="4" value={review} onChange={(e) => setReview(e.target.value)} /></Field>
        <footer className="dialog-foot">
          <Btn kind="quiet" onClick={onClose}>{celebrate ? "Skip" : "Cancel"}</Btn>
          <Btn kind="solid" type="submit">Save review</Btn>
        </footer>
      </form>
    </Dialog>
  );
}
