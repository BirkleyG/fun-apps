import { useEffect, useMemo, useRef, useState } from "react";
import { getBook, getChapterNum } from "../data/books";
import { bookTheme } from "../art/bookArt";
import { BookArt } from "../lib/assets";
import { Icon } from "../components/Icon";
import { fmtShort, greeting } from "../lib/dates";
import { bookProgressInPlan } from "../lib/plans";

export const readUrl = (chapter, translation = "ESV") =>
  `https://www.biblegateway.com/passage/?search=${encodeURIComponent(chapter)}&version=${encodeURIComponent(translation)}`;

export default function Reading({ goal, settings, streak, readToday, onComplete, onUncomplete, onNewPlan, banner, prompt, entries = {}, onReflect }) {
  const heroRef = useRef(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [groupsShown, setGroupsShown] = useState(5);

  const { doneInOrder, dateMap, remaining } = useMemo(() => {
    const sorted = [...(goal?.readings || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const seen = new Set(), order = [], dates = {};
    sorted.forEach((r) => { if (!seen.has(r.chapter)) { seen.add(r.chapter); order.push(r.chapter); dates[r.chapter] = r.backfilled ? null : r.date; } });
    return { doneInOrder: order, dateMap: dates, remaining: (goal?.chapters || []).filter((c) => !seen.has(c)) };
  }, [goal]);

  useEffect(() => { setGroupsShown(5); }, [goal?.id]);
  useEffect(() => {
    if (settings.autoScroll && heroRef.current && !window.matchMedia("(min-width: 1000px)").matches) setTimeout(() => heroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
  }, [goal?.id, settings.autoScroll]);

  if (!goal) return <Welcome onNewPlan={onNewPlan} />;

  const next = remaining[0] || null;
  const groups = [];
  remaining.slice(1).forEach((ch) => {
    const bk = getBook(ch);
    if (!groups.length || groups[groups.length - 1].book !== bk) groups.push({ book: bk, chs: [] });
    groups[groups.length - 1].chs.push(ch);
  });
  const history = showAllHistory ? [...doneInOrder].reverse() : doneInOrder.slice(-3).reverse();
  const pct = goal.chapters.length ? doneInOrder.length / goal.chapters.length : 0;
  const tap = (e, ch) => { const r = e.currentTarget.getBoundingClientRect(); onComplete(ch, { x: r.left + r.width / 2, y: r.top + r.height / 2 }); };

  return (
    <div className="page reading">
      <div className="col">
      <div>
        <p className="eyebrow">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
        <p className="display" style={{ fontSize: 30, lineHeight: 1.1, marginTop: 2 }}>{greeting()}{readToday ? ", well read." : "."}</p>
      </div>

      {banner}

      <div className="today">
        <div><b className="num">{streak.current}</b><span className="eyebrow"><Icon type="flame" size={12} color="var(--gold)" />day streak</span></div>
        <div><b className="num">{readToday}</b><span className="eyebrow"><Icon type="leaf" size={12} color="var(--leaf-2)" />read today</span></div>
        <div><b className="num">{Math.round(pct * 100)}%</b><span className="eyebrow"><Icon type="target" size={12} color="var(--leaf-2)" />of plan</span></div>
      </div>

      {next ? <NextCard refEl={heroRef} goal={goal} next={next} remaining={remaining.length} settings={settings} onTap={tap} />
        : <PlanComplete goal={goal} />}

      {prompt}

      {history.length > 0 && (
        <section className="card" style={{ padding: "8px 6px" }}>
          <div className="section-title" style={{ margin: "4px 8px 4px" }}>
            <span className="eyebrow">Recently read · tap to undo</span>
            {doneInOrder.length > 3 && <button className="btn btn-quiet btn-sm" onClick={() => setShowAllHistory((v) => !v)}>{showAllHistory ? "Show less" : `All ${doneInOrder.length}`}</button>}
          </div>
          <div style={{ maxHeight: showAllHistory ? 320 : "none", overflowY: "auto" }}>
            {history.map((ch) => (
              <div key={ch} className="history-line">
              <button className="history-row" onClick={() => onUncomplete(ch)} title="Mark as unread">
                <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                  <Icon type="check-circle" size={15} color="var(--leaf-2)" />
                  <span>{ch}</span>
                </span>
                <span className="tiny faint" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {dateMap[ch] ? fmtShort(dateMap[ch]) : "earlier"} <Icon type="undo" size={12} />
                </span>
              </button>
              <button className={`history-note ${entries[ch] ? "on" : ""}`} onClick={() => onReflect(ch)} aria-label={`${entries[ch] ? "Open" : "Add"} your verse and reflection for ${ch}`} title="Your verse and reflection (private)">
                {entries[ch]?.verse ? <span className="verse-chip num">v. {entries[ch].verse}</span> : <Icon type="edit" size={15} />}
              </button>
              </div>
            ))}
          </div>
        </section>
      )}

      </div>

      {groups.length > 0 && <div className="col">
        <div className="section-title"><span className="eyebrow">Coming up</span><span className="tiny faint">{remaining.length - 1} chapters</span></div>
        {groups.slice(0, groupsShown).map((g, gi) => (
          <section key={`${g.book}-${gi}`} className="book-group">
            <div className="book-strip">
              <BookArt book={g.book} />
              <div className="book-strip-label"><b>{g.book}</b><span>{g.chs.length} chapter{g.chs.length !== 1 ? "s" : ""}</span></div>
            </div>
            <div className="pills">
              {g.chs.map((ch) => <button key={ch} className="pill" onClick={(e) => tap(e, ch)} aria-label={`Mark ${ch} as read`}>{getChapterNum(ch)}</button>)}
            </div>
          </section>
        ))}
        {groups.length > groupsShown && (
          <button className="btn btn-ghost" onClick={() => setGroupsShown((n) => n + 10)}>
            Show more ({groups.length - groupsShown} more book{groups.length - groupsShown !== 1 ? "s" : ""})
          </button>
        )}
      </div>}
    </div>
  );
}

function NextCard({ refEl, goal, next, remaining, settings, onTap }) {
  const book = getBook(next);
  const bp = bookProgressInPlan(goal, next);
  return (
    <section className="hero" ref={refEl} style={{ scrollMarginTop: 12 }}>
      <div className="hero-art">
        <BookArt book={book} />
        <div className="hero-label">
          <p className="eyebrow">Up next · {goal.name}</p>
          <h2>{next}</h2>
        </div>
      </div>
      <div className="hero-body">
        <p className="hero-epithet">{bookTheme(book).epithet}</p>
        <div className="book-progress">
          <span>{book}</span>
          <div className="bar"><i style={{ width: `${(bp.done / bp.total) * 100}%` }} /></div>
          <span className="num">{bp.done}/{bp.total}</span>
        </div>
        <div className="hero-actions">
          <button className="btn btn-primary" onClick={(e) => onTap(e, next)}><Icon type="check" size={18} strokeWidth={2.4} />Mark as read</button>
          <a className="btn btn-ghost" href={readUrl(next, settings.translation)} target="_blank" rel="noreferrer" title={`Open ${next} (${settings.translation || "ESV"})`}>
            <Icon type="book" size={16} />Read<Icon type="external" size={12} />
          </a>
        </div>
        <p className="tiny faint" style={{ marginTop: 10 }}>{remaining} chapter{remaining !== 1 ? "s" : ""} left in this plan</p>
      </div>
    </section>
  );
}

function PlanComplete({ goal }) {
  const lastBook = getBook(goal.chapters[goal.chapters.length - 1] || "Revelation 22");
  return (
    <section className="hero">
      <div className="hero-art"><BookArt book={lastBook} /></div>
      <div className="hero-body" style={{ textAlign: "center", paddingTop: 14 }}>
        <Icon type="trophy" size={34} color="var(--gold)" />
        <h2 className="display" style={{ fontSize: 34, marginTop: 6 }}>Plan complete</h2>
        <p className="muted" style={{ marginTop: 4 }}>You finished {goal.name}: all {goal.chapters.length} chapters.</p>
      </div>
    </section>
  );
}

function Welcome({ onNewPlan }) {
  return (
    <div className="page">
      <section className="card empty">
        <div className="empty-art"><BookArt book="Genesis" /></div>
        <h2>Welcome to Scripture</h2>
        <p>Choose a reading plan and walk through the Bible one chapter at a time. Every book has its own painting.</p>
        <button className="btn btn-primary" onClick={onNewPlan}><Icon type="plus" size={16} />Create a plan</button>
      </section>
    </div>
  );
}
