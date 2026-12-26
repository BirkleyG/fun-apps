import React, { useMemo, useState } from "react";
import { ArrowRight, Plus } from "@phosphor-icons/react";
import { bookLook } from "../lib/palette";
import { addDays, dayOf, fmtDay, fmtMinutes, fmtRelative, parseDay, plural, today, weekStart } from "../lib/dates";
import { currentStreak, projection, sumDays } from "../lib/library";
import { Cover, Spine } from "../components/Cover";
import { SessionRow } from "../components/BookSheet";
import { place } from "../components/forms";
import { Btn, CountUp, useWidth } from "../components/ui";

function QuickLog({ book, meta, onSave, onMore }) {
  const audio = book.format === "audible";
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return setError("Type a number first.");
    if (n < meta.current) return setError(`You were already at ${place(book, meta.current)}.`);
    if (n > meta.total) return setError(`It ends at ${place(book, meta.total)}.`);
    onSave({ bookId: book.id, date: new Date().toISOString(), endValue: n, durationMinutes: null, isCorrection: false });
    return setValue("");
  };
  if (audio) return <div className="quick"><button type="button" className="quick-go" onClick={onMore}>Log listening</button></div>;
  return (
    <form className="quick" onSubmit={submit} noValidate>
      <label htmlFor="quick-page">I'm on page</label>
      <input id="quick-page" type="number" inputMode="numeric" value={value} placeholder={String(meta.current)} onChange={(e) => { setValue(e.target.value); setError(""); }} />
      <button type="submit" className="quick-go">Save</button>
      <button type="button" className="link" onClick={onMore}>Add details</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function Hero({ ix, settings, genres, onLog, onQuickLog, onOpen, onAdd, go }) {
  const reading = ix.withStatus("reading").sort((a, b) => String(ix.meta(b).lastAt).localeCompare(String(ix.meta(a).lastAt)));
  const [pick, setPick] = useState(null);
  const book = reading.find((b) => b.id === pick) || reading[0];
  if (!book) {
    const next = ix.withStatus("want")[0];
    return (
      <section className="hero empty">
        <div className="wrap">
          <div>
            <h1>{next ? "What's next?" : ix.books.length ? "All caught up." : "Start with a book."}</h1>
            <p>{next ? `${plural(ix.withStatus("want").length, "book")} waiting on your shelf. Pick one and log your first pages.` : "Add what you're reading now and this page keeps your place, your pace and your history."}</p>
            <div className="hero-acts">
              {next && <Btn kind="solid" onClick={() => go("library")}>Choose from the shelf</Btn>}
              <Btn kind={next ? "" : "solid"} icon={Plus} onClick={onAdd}>Add a book</Btn>
            </div>
          </div>
          {next && <button className="hero-cover" onClick={() => onOpen(next)} aria-label={`Open ${next.title}`}><Cover book={next} genres={genres} /></button>}
        </div>
      </section>
    );
  }
  const m = ix.meta(book);
  const look = bookLook(book, genres);
  const proj = projection(book, ix, settings.projectionWindow);
  const audio = book.format === "audible";
  const left = m.total - m.current;
  return (
    <section className="hero" style={{ "--field": look.base, "--on": look.on, "--deep": look.deep }}>
      <div className="wrap">
        <button className="hero-cover" key={book.id} onClick={() => onOpen(book)} aria-label={`Open ${book.title}`}><Cover book={book} genres={genres} /></button>
        <div className="hero-main">
          <h1 className={book.title.length > 30 ? "long" : ""}>{book.title}</h1>
          <p className="hero-author">{book.author}</p>
          <div className="hero-progress">
            <strong>{m.percent}%</strong>
            <div>
              <span className="bar"><i style={{ width: `${m.percent}%` }} /></span>
              <p>{audio ? `${fmtMinutes(left)} left` : `${plural(left, "page")} left`}{proj && `, on pace to finish ${fmtDay(proj.finish)}`}</p>
            </div>
          </div>
          <QuickLog key={`q${book.id}`} book={book} meta={m} onSave={onQuickLog} onMore={() => onLog(book)} />
        </div>
        {reading.length > 1 && (
          <div className="hero-others">
            <h2>Also reading</h2>
            <div>
              {reading.filter((b) => b !== book).slice(0, 4).map((b) => (
                <button key={b.id} onClick={() => setPick(b.id)} aria-label={`Show ${b.title}`}>
                  <Cover book={b} genres={genres} />
                  <span><b>{b.title}</b><small>{ix.meta(b).percent}%</small></span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Week({ ix }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));
  const max = Math.max(1, ...days.map((d) => ix.perDay[d] || 0));
  return (
    <div className="week">
      {days.map((d) => {
        const v = ix.perDay[d] || 0;
        return (
          <div key={d} title={`${fmtDay(d)}: ${plural(v, "page")}`} className={d === today() ? "now" : ""}>
            <small>{v || ""}</small>
            <i style={{ height: `${(v / max) * 100}%` }} className={v ? "" : "none"} />
            <span>{parseDay(d).toLocaleDateString(undefined, { weekday: "short" })}</span>
          </div>
        );
      })}
    </div>
  );
}

const levels = [1, 15, 30, 50];
function YearGrid({ ix }) {
  const [ref, w] = useWidth();
  const [tip, setTip] = useState(null);
  const gap = 3;
  const weeks = w ? Math.min(53, Math.floor(w / 13)) : 0;
  const cell = weeks ? Math.min(20, (w + gap) / weeks - gap) : 0;
  const first = addDays(weekStart(today()), -7 * (weeks - 1));
  let lastMonth = -1;
  const cols = Array.from({ length: weeks }, (_, i) => {
    const monday = addDays(first, i * 7);
    const month = parseDay(monday).getMonth();
    const label = month !== lastMonth && i < weeks - 2 ? parseDay(monday).toLocaleDateString(undefined, { month: "short" }) : "";
    if (month !== lastMonth) lastMonth = month;
    return { monday, label: i === 0 && parseDay(monday).getDate() > 14 ? "" : label };
  });
  const active = Object.entries(ix.perDay).filter(([d, v]) => d >= first && v > 0);
  const total = active.reduce((n, [, v]) => n + v, 0);
  return (
    <div className="year">
      <p className="chart-note" aria-live="off">{tip || `${plural(total, "page")} across ${plural(active.length, "day")}${weeks >= 52 ? " in the past year" : ` in the past ${weeks} weeks`}`}</p>
      <div ref={ref} onPointerLeave={() => setTip(null)}>
        {cell > 0 && (
          <svg width={w} height={7 * (cell + gap) + 18} role="img" aria-label={`Pages read each day. ${plural(total, "page")} on ${plural(active.length, "day")}.`}>
            {cols.map(({ monday, label }, x) => (
              <g key={monday} transform={`translate(${x * (cell + gap)} 0)`}>
                {label && <text y="11">{label}</text>}
                {Array.from({ length: 7 }, (_, y) => {
                  const d = addDays(monday, y);
                  if (d > today()) return null;
                  const v = ix.perDay[d] || 0;
                  const say = () => setTip(`${fmtDay(d, { weekday: "long", month: "long", day: "numeric" })}: ${v ? plural(v, "page") : "no reading"}`);
                  return <rect key={y} y={18 + y * (cell + gap)} width={cell} height={cell} rx="2" className={`lv${levels.filter((l) => v >= l).length}`} onPointerEnter={say} onPointerDown={say} />;
                })}
              </g>
            ))}
          </svg>
        )}
      </div>
      <div className="year-key">Fewer {[0, 1, 2, 3, 4].map((n) => <i key={n} className={`lv${n}`} />)} More</div>
    </div>
  );
}

export default function Reading({ ix, settings, genres, onLog, onQuickLog, onOpen, onAdd, onEditSession, onDeleteSession, go }) {
  const [count, setCount] = useState(8);
  const now = today();
  const year = now.slice(0, 4);
  const streak = useMemo(() => currentStreak(ix.readDays), [ix]);
  const thisYear = ix.withStatus("finished").filter((b) => ix.meta(b).finishedAt.startsWith(year)).sort((a, b) => ix.meta(a).finishedAt.localeCompare(ix.meta(b).finishedAt));
  const recent = useMemo(() => ix.sessions.slice().sort((a, b) => new Date(b.date) - new Date(a.date)), [ix]);
  const week = sumDays(ix.perDay, addDays(now, -6), now);
  const prior = sumDays(ix.perDay, addDays(now, -13), addDays(now, -7));
  return (
    <>
      <Hero {...{ ix, settings, genres, onLog, onQuickLog, onOpen, onAdd, go }} />
      {recent.length > 0 && (<>
        <section className="wrap pulse">
          <div className="figure"><strong><CountUp value={ix.perDay[now] || 0} /></strong><span>pages today</span></div>
          <div className="figure"><strong><CountUp value={streak} /></strong><span>day streak</span></div>
          <div className="figure"><strong><CountUp value={week} /></strong><span>pages in 7 days{prior > 0 && `, ${week >= prior ? "up" : "down"} from ${prior.toLocaleString()}`}</span></div>
          <Week ix={ix} />
        </section>
        <section className="wrap block">
          <h2>Your reading year</h2>
          <YearGrid ix={ix} />
        </section>
        {thisYear.length > 0 && (
          <section className="year-shelf">
            <div className="wrap">
              <div className="block-head"><h2>{plural(thisYear.length, "book")} finished in {year}</h2><button className="link" onClick={() => go("library", "finished")}>See them all <ArrowRight size={16} weight="bold" aria-hidden="true" /></button></div>
              <div className="shelf">{thisYear.map((b) => <Spine key={b.id} book={b} genres={genres} pagesPerMinute={settings.pagesPerMinute} onClick={onOpen} />)}</div>
            </div>
          </section>
        )}
        <section className="wrap block">
          <div className="block-head"><h2>Reading log</h2><Btn icon={Plus} onClick={() => onLog(null)}>Log reading</Btn></div>
          <ul className="sessions">
            {recent.slice(0, count).map((s) => {
              const book = ix.book(s.bookId);
              return (
                <SessionRow key={s.id} s={s} ix={ix} onEdit={onEditSession} onDelete={onDeleteSession}>
                  <button className="session-book-btn" disabled={!book} onClick={() => onOpen(book)}>
                    {book && <Cover book={book} genres={genres} />}
                    <span className="session-main">
                      <b>{book?.title || "Deleted book"}</b>
                      <small>{fmtRelative(dayOf(s.date))}, to {place(book, s.endValue)}{s.durationMinutes ? `, ${s.durationMinutes} min` : ""}</small>
                    </span>
                  </button>
                </SessionRow>
              );
            })}
          </ul>
          {recent.length > count && <Btn className="more" onClick={() => setCount(count + 20)}>Show more</Btn>}
        </section>
      </>)}
    </>
  );
}
