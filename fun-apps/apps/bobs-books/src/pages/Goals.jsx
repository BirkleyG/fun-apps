import React, { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle, Minus, PencilSimple, Plus, Trash, TrendDown, TrendUp } from "@phosphor-icons/react";
import { DEFAULT_GOAL_STATS } from "../lib/data";
import { dayOf, fmtDay, fmtNum, plural } from "../lib/dates";
import { goalStats, librarian } from "../lib/goals";
import { Btn, Segmented, useWidth } from "../components/ui";

const num = (n, isPages) => (isPages || n >= 10 ? fmtNum(n) : n.toLocaleString(undefined, { maximumFractionDigits: n < 1 ? 2 : 1 }));

function Status({ status }) {
  const Icon = status.key === "good" ? (status.label === "Complete" ? CheckCircle : TrendUp) : status.key === "bad" ? TrendDown : Minus;
  return <span className={`status ${status.key}`}><Icon size={16} weight="bold" aria-hidden="true" />{status.label}</span>;
}

// One track: how far you are, with a marker for where today says you should be.
function Track({ g }) {
  const live = !g.over && !g.upcoming && !g.complete;
  return (
    <div className="track" role="img" aria-label={`${g.percent}% done, ${g.timePercent}% of the time gone`}>
      <span className="bar"><i style={{ width: `${g.percent}%` }} /></span>
      {live && <span className="track-now" style={{ left: `${g.timePercent}%` }}><small className={g.timePercent > 88 ? "end" : g.timePercent < 12 ? "start" : ""}>Even pace</small></span>}
    </div>
  );
}

const Facts = ({ items }) => <dl className="facts">{items.filter(Boolean).map(([k, v, sub]) => <div key={k}><dt>{k}</dt><dd>{v}{sub && <small>{sub}</small>}</dd></div>)}</dl>;

function ProgressChart({ g, goal }) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState(null);
  const H = 260, L = 44, R = 12, T = 12, B = 28;
  const last = g.curve[g.curve.length - 1];
  const end = g.over || g.upcoming ? last.value : last.value + g.rate * (g.totalDays - last.day);
  const rough = Math.max(g.target, last.value, Math.min(end, g.target * 1.5), 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= rough));
  const top = Math.ceil((Math.max(g.target, last.value, Math.min(end, g.target * 1.5)) * 1.02) / step) * step;
  const x = (d) => L + (d / g.totalDays) * (w - L - R);
  const y = (v) => T + (1 - Math.min(v, top) / top) * (H - T - B);
  const line = g.curve.map((p) => `${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join(" L");
  const p = at === null ? last : g.curve[Math.min(at, g.curve.length - 1)];
  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.round(((e.clientX - box.left - L) / (w - L - R)) * g.totalDays)));
  };
  const projecting = last.day < g.totalDays && !g.complete && g.rate > 0;
  return (
    <figure className="chart">
      <figcaption>
        <h3>Running total</h3>
        <p className="chart-note"><b>{fmtDay(p.date)}</b>: {num(p.value, g.isPages)} {g.unit}, even pace {num((g.target * p.day) / g.totalDays, g.isPages)}</p>
      </figcaption>
      <div className="key"><span><i className="k-line" />You</span><span><i className="k-even" />Even pace</span>{projecting && <span><i className="k-proj" />At your current rate</span>}</div>
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={H} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} role="img" aria-label={`${num(last.value, g.isPages)} of ${g.target} ${g.unit} so far`}>
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((t) => <g key={t}><line className="grid" x1={L} x2={w - R} y1={y(t)} y2={y(t)} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t.toLocaleString()}</text></g>)}
            <text x={L} y={H - 6}>{fmtDay(goal.startDate)}</text>
            <text x={w - R} y={H - 6} textAnchor="end">{fmtDay(goal.endDate)}</text>
            <path className="even" d={`M${x(0)},${y(0)} L${x(g.totalDays)},${y(g.target)}`} />
            {projecting && <path className="proj" d={`M${x(last.day)},${y(last.value)} L${end > top ? `${x(last.day + (top - last.value) / g.rate)},${y(top)}` : `${x(g.totalDays)},${y(end)}`}`} />}
            <path className="area" d={`M${line} L${x(last.day)},${y(0)} L${x(0)},${y(0)}Z`} />
            <path className="line" d={`M${line}`} />
            {at !== null && <line className="cross" x1={x(p.day)} x2={x(p.day)} y1={T} y2={H - B} />}
            <circle className="dot" cx={x(p.day)} cy={y(p.value)} r="5" />
          </svg>
        )}
      </div>
    </figure>
  );
}

function SegmentChart({ g }) {
  const [at, setAt] = useState(null);
  const max = Math.max(1e-9, ...g.segments.map((s) => Math.max(s.value, s.target)));
  const s = g.segments[at];
  return (
    <figure className="chart">
      <figcaption>
        <h3>The goal in {g.segments.length} stretches</h3>
        <p className="chart-note">{s ? <><b>{fmtDay(s.from)} to {fmtDay(s.to)}</b>: {num(s.value, g.isPages)} {g.unit}{s.future ? " expected" : ""}, needs {num(s.target, g.isPages)}</> : `Each one needs about ${num(g.target / g.segments.length, g.isPages)} ${g.unit}`}</p>
      </figcaption>
      <div className="key"><span><i className="k-bar" />Read</span><span><i className="k-ghost" />Expected</span><span><i className="k-tick" />Needed</span></div>
      <div className="cols" onPointerLeave={() => setAt(null)}>
        {g.segments.map((seg, i) => (
          <div key={seg.from} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className={at === i ? "at" : ""}>
            <span><i className={seg.future ? "ghost" : ""} style={{ height: `${(seg.value / max) * 100}%` }} /><em style={{ bottom: `${(seg.target / max) * 100}%` }} /></span>
            <small className={i % 3 ? "opt" : ""}>{fmtDay(seg.from, { month: "numeric", day: "numeric" })}</small>
          </div>
        ))}
      </div>
    </figure>
  );
}

function Rows({ items, unit }) {
  const max = Math.max(1, ...items.map(([, v]) => v));
  return (
    <div className="rows">
      {items.map(([label, v]) => <div key={label}><span>{label}</span><i className="rowbar"><i style={{ width: `${(v / max) * 100}%` }} /></i><b>{fmtNum(v)}{unit && <small> {unit}</small>}</b></div>)}
    </div>
  );
}

function GoalDetail({ goal, ix, settings, onBack, onEdit, onDelete }) {
  const g = useMemo(() => goalStats(goal, ix), [goal, ix]);
  const [per, setPer] = useState("day");
  const show = { ...DEFAULT_GOAL_STATS, ...(settings.goalStats || {}) };
  const k = per === "week" ? 7 : 1;
  const rates = [["Last 7 days", g.last7 / 7], ["Average so far", g.rate], ["Goal pace", g.goalRate], !g.over && !g.complete && g.needed !== null && ["Needed from here", g.needed]].filter(Boolean);
  const maxRate = Math.max(1e-9, ...rates.map(([, v]) => v));
  const live = !g.over && !g.upcoming && !g.complete;
  return (
    <div className="wrap page goal">
      <button className="link back" onClick={onBack}><ArrowLeft size={16} weight="bold" aria-hidden="true" /> All goals</button>
      <div className="page-head">
        <div><h1>{goal.name}</h1><p>{fmtDay(goal.startDate)} to {fmtDay(goal.endDate)}</p></div>
        <div className="acts"><Btn icon={PencilSimple} onClick={() => onEdit(goal)}>Edit</Btn><Btn icon={Trash} onClick={() => onDelete(goal)}>Delete</Btn></div>
      </div>
      <section className="goal-top">
        <div className="goal-figure"><strong>{fmtNum(g.done)}</strong><span>of {plural(g.target, g.isPages ? "page" : "book")}</span><Status status={g.status} /></div>
        <Track g={g} />
        <div className="goal-line">
          <span><b>{g.percent}%</b> done</span><span><b>{fmtNum(g.remaining)}</b> to go</span><span><b>{plural(g.daysLeft, "day")}</b> left</span>
        </div>
        {show.showCoreMetrics && !g.upcoming && <blockquote className="librarian"><p>{librarian(goal, g)}</p><cite>The Librarian</cite></blockquote>}
      </section>

      {show.showRateStats && g.sessions.length > 0 && (
        <section className="block">
          <div className="block-head"><h2>Pace</h2><Segmented label="Show pace per" value={per} onChange={setPer} options={[["day", "Per day"], ["week", "Per week"]]} /></div>
          <div className="two">
            <div className="rows">
              {rates.map(([label, v]) => <div key={label}><span>{label}</span><i className="rowbar"><i style={{ width: `${(v / maxRate) * 100}%` }} className={label === "Goal pace" || label === "Needed from here" ? "neutral" : ""} /></i><b>{(v * k).toLocaleString(undefined, { maximumFractionDigits: v * k < 10 ? (g.isPages ? 1 : 2) : 0 })}</b></div>)}
              <p className="muted">{g.isPages ? "Pages" : "Books finished"} per {per}</p>
            </div>
            <Facts items={[
              ["Average session", plural(g.avgSession, "page"), `median ${fmtNum(g.medianSession)}`],
              g.longest && ["Longest session", plural(g.longest.p, "page"), fmtDay(dayOf(g.longest.s.date))],
              ["Sessions a week", g.sessionsPerWeek.toFixed(1)],
              ["Average week", `${num(g.avgWeek, g.isPages)} ${g.unit}`],
              g.bestWeek && ["Best week", `${num(g.bestWeek[1], g.isPages)} ${g.unit}`, `from ${fmtDay(g.bestWeek[0])}`],
              g.worstWeek && g.worstWeek !== g.bestWeek && ["Slowest week", `${num(g.worstWeek[1], g.isPages)} ${g.unit}`, `from ${fmtDay(g.worstWeek[0])}`],
            ]} />
          </div>
        </section>
      )}

      {show.showProjections && !g.upcoming && (
        <section className="block">
          <h2>{live ? (g.projFinish ? (g.early >= 0 ? `On pace to finish ${fmtDay(g.projFinish)}, ${g.early === 0 ? "right on time" : `${plural(g.early, "day")} early`}` : `On pace to finish ${fmtDay(g.projFinish)}, ${plural(-g.early, "day")} late`) : "Forecast starts with your first pages") : g.complete ? "How you got there" : "How it went"}</h2>
          <div className="two charts"><ProgressChart g={g} goal={goal} />{g.totalDays >= 12 && <SegmentChart g={g} />}</div>
          {live && <Facts items={[["By the end date", `${g.projPercent}%`, "at your current rate"], ["Momentum", g.momentum, "this week against last"], ["Forecast confidence", g.confidence, `from ${plural(g.sessions.length, "session")}`]]} />}
        </section>
      )}

      {show.showTimePatterns && g.sessions.length > 0 && (
        <section className="block">
          <h2>Habits</h2>
          <div className="two">
            <Rows unit="pages" items={["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d, i) => [d, g.weekdays[i]])} />
            <Facts items={[
              ["Current streak", plural(g.streak, "day")],
              ["Best streak", plural(g.best, "day")],
              ["Days with reading", `${g.consistency}%`, `${g.activeDays} of ${g.elapsedDays}`],
              ["Days off", fmtNum(Math.max(0, g.elapsedDays - g.activeDays))],
              ["Pages per reading day", fmtNum(g.perActiveDay)],
              ["Longest break", plural(g.gap, "day")],
            ]} />
          </div>
        </section>
      )}

      {show.showBookBreakdown && g.finished.length > 0 && (
        <section className="block">
          <h2>{plural(g.finished.length, "book")} finished</h2>
          <div className="two">
            {g.genres.length > 0 && <Rows items={g.genres} />}
            <Facts items={[
              g.fastest && ["Fastest", plural(g.fastest.days, "day"), g.fastest.book.title],
              g.slowest && ["Slowest", plural(g.slowest.days, "day"), g.slowest.book.title],
              g.printPercent !== null && ["Print and audio", `${g.printPercent}% print`, `${100 - g.printPercent}% audio, by pages`],
            ]} />
          </div>
        </section>
      )}

      {show.showMotivation && g.topDays.length > 0 && (
        <section className="block"><h2>Biggest days</h2><Rows unit="pages" items={g.topDays.map(([d, v]) => [fmtDay(d, { weekday: "short", month: "short", day: "numeric" }), v])} /></section>
      )}
    </div>
  );
}

function GoalCard({ goal, ix, onOpen }) {
  const g = useMemo(() => goalStats(goal, ix), [goal, ix]);
  return (
    <button className="goal-card" onClick={() => onOpen(goal)}>
      <span className="goal-card-head"><b>{goal.name}</b><Status status={g.status} /></span>
      <span className="goal-figure"><strong>{fmtNum(g.done)}</strong><span>of {plural(g.target, g.isPages ? "page" : "book")}</span></span>
      <Track g={g} />
      <small>{g.over ? `Ended ${fmtDay(goal.endDate)}` : g.upcoming ? `Starts ${fmtDay(goal.startDate)}` : `${plural(g.daysLeft, "day")} left${g.complete || !g.needed ? "" : `, ${num(g.isPages ? Math.ceil(g.needed) : g.needed * 30, g.isPages)} ${g.isPages ? "pages a day" : "books a month"} gets you there`}`}</small>
    </button>
  );
}

export default function Goals({ goals, ix, settings, selected, setSelected, onAdd, onEdit, onDelete }) {
  const goal = goals.find((g) => g.id === selected);
  if (goal) return <GoalDetail key={goal.id} goal={goal} ix={ix} settings={settings} onBack={() => setSelected(null)} onEdit={onEdit} onDelete={onDelete} />;
  const now = goals.filter((g) => goalStats(g, ix).over === false);
  const past = goals.filter((g) => !now.includes(g));
  return (
    <div className="wrap page">
      <div className="page-head"><h1>Goals</h1>{goals.length > 0 && <Btn kind="solid" icon={Plus} onClick={onAdd}>New goal</Btn>}</div>
      {goals.length === 0 && <div className="blank"><h2>Pick a number worth chasing.</h2><p>Set a target in pages or books and a finish date. You'll see your pace, a forecast and the Librarian's honest opinion.</p><Btn kind="solid" icon={Plus} onClick={onAdd}>Set a goal</Btn></div>}
      {now.length > 0 && <div className="goal-cards">{now.map((g) => <GoalCard key={g.id} goal={g} ix={ix} onOpen={(x) => setSelected(x.id)} />)}</div>}
      {past.length > 0 && <><h2>Past goals</h2><div className="goal-cards">{past.map((g) => <GoalCard key={g.id} goal={g} ix={ix} onOpen={(x) => setSelected(x.id)} />)}</div></>}
    </div>
  );
}
