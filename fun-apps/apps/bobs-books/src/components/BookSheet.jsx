import React from "react";
import { PencilSimple, Plus, Star, Trash, X } from "@phosphor-icons/react";
import { tagList } from "../lib/data";
import { bookLook } from "../lib/palette";
import { dayOf, fmtDay, fmtMinutes, fmtRelative, plural } from "../lib/dates";
import { projection } from "../lib/library";
import { Cover } from "./Cover";
import { Btn, Dialog, IconBtn, Stars } from "./ui";
import { place } from "./forms";

export const STATUS = { want: "Want to read", reading: "Reading", finished: "Finished" };

export function SessionRow({ s, ix, onEdit, onDelete, children }) {
  const book = ix.book(s.bookId);
  const add = ix.delta(s);
  const audio = book?.format === "audible";
  return (
    <li className="session">
      {children}
      <div className="session-add">
        <b>{s.isCorrection ? "Moved" : `+${audio ? fmtMinutes(add) : add.toLocaleString()}`}</b>
        {!audio && !s.isCorrection && <small>{add === 1 ? "page" : "pages"}</small>}
      </div>
      <div className="session-acts">
        <IconBtn icon={PencilSimple} size={17} label="Edit session" onClick={() => onEdit(s)} />
        <IconBtn icon={Trash} size={17} label="Delete session" onClick={() => onDelete(s)} />
      </div>
    </li>
  );
}

export default function BookSheet({ book, ix, settings, genres, onClose, onEdit, onDelete, onLog, onEditSession, onDeleteSession, onReview, toast }) {
  const m = ix.meta(book);
  const look = bookLook(book, genres);
  const audio = book.format === "audible";
  const proj = projection(book, ix, settings.projectionWindow);
  const done = m.status === "finished";
  const len = (v) => (audio ? fmtMinutes(v) : v.toLocaleString());
  const facts = [
    m.startedAt && ["Started", fmtDay(m.startedAt)],
    done && ["Finished", fmtDay(m.finishedAt)],
    done && ["Took", plural(m.days, "day")],
    proj && ["On pace for", fmtDay(proj.finish)],
    proj && ["Pace", audio ? `${fmtMinutes(proj.perDay)} a day` : `${plural(proj.perDay, "page")} a day`],
    ["Length", audio ? fmtMinutes(m.total) : plural(m.total, "page")],
    book.genre && ["Genre", book.genre],
  ].filter(Boolean);
  const log = m.sessions.slice().reverse();
  return (
    <Dialog label={book.title} side style={{ "--field": look.base, "--on": look.on }} onClose={onClose}>
      <header className="sheet-top">
        <IconBtn icon={X} label="Close" className="on-field" onClick={onClose} />
        <Cover book={book} genres={genres} />
        <div>
          <h2>{book.title}</h2>
          <p>{book.author}</p>
          <p className="sheet-status">{STATUS[m.status]}{m.status === "reading" && `, ${m.percent}%`}</p>
          {done && book.rating ? <Stars value={book.rating} size={20} /> : null}
        </div>
        {m.status === "reading" && (
          <div className="sheet-progress">
            <span className="bar"><i style={{ width: `${m.percent}%` }} /></span>
            <span>{len(m.current)} of {len(m.total)}</span>
          </div>
        )}
      </header>
      <div className="sheet-body">
        <div className="sheet-acts">
          {done
            ? <Btn kind="solid" icon={Star} onClick={() => onReview(book)}>{book.review || book.rating ? "Edit review" : "Write a review"}</Btn>
            : <Btn kind="solid" icon={Plus} onClick={() => onLog(book)}>{m.status === "want" ? "Start reading" : "Log reading"}</Btn>}
          <Btn icon={PencilSimple} onClick={() => onEdit(book)}>Edit</Btn>
          <Btn icon={Trash} onClick={() => onDelete(book)}>Delete</Btn>
        </div>
        {book.review && <blockquote>{book.review}</blockquote>}
        <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {tagList(book).length > 0 && <div className="chips">{tagList(book).map((t) => <span key={t} className="chip">{t}</span>)}</div>}
        <h3>Sessions</h3>
        {log.length === 0 && <p className="muted">Nothing logged yet. Start reading and this book moves to your current shelf.</p>}
        <ul className="sessions">
          {log.map((s) => (
            <SessionRow key={s.id} s={s} ix={ix} onEdit={onEditSession} onDelete={onDeleteSession}>
              <div className="session-main">
                <b>{fmtRelative(dayOf(s.date))}</b>
                <small>to {place(book, s.endValue)}{s.durationMinutes ? `, ${s.durationMinutes} min` : ""}</small>
              </div>
            </SessionRow>
          ))}
        </ul>
      </div>
      {toast}
    </Dialog>
  );
}
