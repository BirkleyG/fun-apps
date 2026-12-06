import { useMemo, useState } from "react";
import { computeStats, RANGES } from "../lib/stats";
import { DAY_NAMES, fmtDate, fmtMonth, fmtShort } from "../lib/dates";
import { Bars, Bookshelf, Heatmap, Meter, ProgressLine, dowData, hourData, hourLabel, plural, weekData } from "../components/charts";
import { Card } from "../components/ui";
import { Icon } from "../components/Icon";
import { BookArt } from "../lib/assets";

const pct = (v) => `${Math.round(v * 100)}%`;

export default function Analytics({ goals, randomReadings, activeGoalId, onOpenWrapped }) {
  const [scope, setScope] = useState("overall");
  const [range, setRange] = useState("90");
  const s = useMemo(() => computeStats({ goals, randomReadings, scope, range }), [goals, randomReadings, scope, range]);
  const t = s.totals, r = s.records;
  const rangeWord = s.rangeDef.days ? `last ${s.rangeDef.label}` : "all time";
  const empty = s.allEvents.length === 0 && s.completedSet.size === 0;

  return (
    <div className="page">
      <div className="filters">
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Which reading to analyze">
          <option value="overall">All reading</option>
          {goals.map((g) => <option key={g.id} value={g.id}>{g.name}{g.id === activeGoalId ? " (current)" : ""}</option>)}
        </select>
        <div className="seg" role="tablist" aria-label="Time range">
          {RANGES.map((x) => <button key={x.id} className={range === x.id ? "on" : ""} onClick={() => setRange(x.id)}>{x.id === "all" ? "All" : x.label.replace(" days", "d").replace("1 year", "1y")}</button>)}
        </div>
      </div>

      {empty ? (
        <Card><p className="muted">Nothing to chart yet. Mark your first chapter as read and this page will fill with your reading history.</p></Card>
      ) : <>
        <div className="tiles">
          <div className="tile"><span className="eyebrow">Chapters · {rangeWord}</span><b className="num">{t.readings}</b><small>{t.activeDays} active day{t.activeDays !== 1 ? "s" : ""}</small></div>
          <div className="tile"><span className="eyebrow">Current streak</span><b className="num">{s.streak.current}</b><small>{s.streak.readToday ? "kept today" : s.streak.current ? "read today to keep it" : "start one today"}</small></div>
          <div className="tile"><span className="eyebrow">Longest streak</span><b className="num">{s.streak.longest}</b><small>days in a row</small></div>
          <div className="tile"><span className="eyebrow">{s.goal ? "Plan done" : "Bible read"}</span><b className="num">{s.goal ? pct(s.plan.pct) : pct(t.pctBible)}</b><small>{s.goal ? `${s.plan.done} of ${s.plan.total}` : `${t.completed.toLocaleString()} of 1,189`}</small></div>
        </div>

        {s.plan && <PlanCard plan={s.plan} />}

        <Card title="Your reading year" subtitle="Each square is a day; deeper green means more chapters">
          <Heatmap cells={s.heatmap} />
        </Card>

        <Card title="Chapters per week" subtitle={rangeWord === "all time" ? "Last 26 weeks" : `Weeks in the ${rangeWord}`}
          right={<span className="tiny faint num">avg {(s.weekly.reduce((a, w) => a + w.count, 0) / Math.max(1, s.weekly.length)).toFixed(1)}/wk</span>}>
          <Bars data={weekData(s.weekly)} label={(d) => `Week of ${fmtShort(d.week)}`} tickEvery={Math.ceil(s.weekly.length / 6)} ariaLabel="Chapters read per week" highlight={s.weekly.length - 1} />
        </Card>

        <div className="two-col">
          <Card title="Which days" subtitle={r.favDow != null ? `${DAY_NAMES[r.favDow]} is your strongest day` : "Day of the week"}>
            <Bars data={dowData(s.dow)} label={(d) => d.tick} height={110} ariaLabel="Chapters by day of week" />
          </Card>
          <Card title="What time" subtitle={r.hourTop != null ? `Most often around ${hourLabel(r.hourTop)}m` : "Hour of the day"}>
            <Bars data={hourData(s.hours)} label={(d) => d.tick} height={110} tickEvery={6} ariaLabel="Chapters by hour of day" />
          </Card>
        </div>

        <Card title="The whole Bible" subtitle="Every book as a spine on the shelf: taller books have more chapters, and the green shows how much you've read">
          <Bookshelf books={s.bookCoverage} />
          <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
            {s.testament.map((x) => (
              <div key={x.id}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 4 }}>
                  <span><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: `var(--series-${x.id.toLowerCase()})`, marginRight: 7 }} />{x.label}</span>
                  <span className="num muted">{x.read} / {x.total} · {pct(x.pct)}</span>
                </div>
                <Meter value={x.pct} color={`var(--series-${x.id.toLowerCase()})`} />
              </div>
            ))}
          </div>
        </Card>

        <Card title="By section" subtitle="How far you've read in each section of the Bible">
          {s.categoryCoverage.map((c) => (
            <div key={c.id} className="cov-row">
              <span>{c.label}</span>
              <Meter value={c.pct} />
              <span className="num">{pct(c.pct)}</span>
            </div>
          ))}
        </Card>

        <BookMosaic books={s.bookCoverage} finished={s.booksFinished.length} />

        <div className="two-col">
          <Card title="Records" subtitle={rangeWord}>
            <Record icon="calendar" label="Best day" value={r.topDay ? `${fmtDate(r.topDay[0])} · ${plural(r.topDay[1], "chapter")}` : "—"} />
            <Record icon="trending" label="Best week" value={r.topWeek ? `Week of ${fmtShort(r.topWeek[0])} · ${r.topWeek[1]}` : "—"} />
            <Record icon="chart" label="Best month" value={r.topMonth ? `${fmtMonth(r.topMonth[0])} · ${r.topMonth[1]}` : "—"} />
            <Record icon="bookmark" label="Most-read book" value={r.topBook ? `${r.topBook[0]} · ${plural(r.topBook[1], "chapter")}` : "—"} />
            <Record icon="book" label="Most-returned-to chapter" value={r.topChapter && r.topChapter[1] > 1 ? `${r.topChapter[0]} · ×${r.topChapter[1]}` : "—"} />
          </Card>
          <Card title="Fun facts">
            <Record icon="clock" label="Time in Scripture (est.)" value={`${(t.estMinutes / 60).toFixed(1)} hours`} />
            <Record icon="book" label="Words read (est.)" value={`${t.estWords.toLocaleString()} words`} />
            <Record icon="leaf" label="Books touched" value={`${t.booksTouched} of 66`} />
            <Record icon="chart" label="Chapters per active day" value={t.avgPerActiveDay.toFixed(1)} />
            <Record icon="sun" label="Weekend reading" value={`${pct(t.weekendPct)} of chapters`} />
            <Record icon="alert" label="Longest break" value={t.longestGap ? plural(t.longestGap, "day") : "None"} />
          </Card>
        </div>

        {s.stuckBooks.length > 0 && (
          <Card title="Waiting for you" subtitle="Books you started but haven't opened in a week or more">
            {s.stuckBooks.slice(0, 8).map((b) => (
              <div key={b.book + b.goal} style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 0" }}>
                <div style={{ width: 52, height: 40, borderRadius: 10, overflow: "hidden", flexShrink: 0 }}><BookArt book={b.book} shape="square" /></div>
                <div style={{ flex: 1 }}><b>{b.book}</b><p className="tiny faint">Last read {fmtShort(b.lastRead)} · {b.goal}</p></div>
                <span className="num small muted">{b.done}/{b.total}</span>
              </div>
            ))}
          </Card>
        )}
      </>}

      <button className="btn btn-primary" style={{ padding: 14 }} onClick={onOpenWrapped}><Icon type="sparkle" size={18} />Open Bible Wrapped</button>
    </div>
  );
}

function PlanCard({ plan }) {
  const status = plan.goal.targetDate && plan.remaining > 0
    ? plan.pace >= plan.needed ? { ok: true, text: `On track: you're reading ${plan.pace.toFixed(1)}/day and need ${plan.needed.toFixed(1)}/day.` }
      : { ok: false, text: `Read ${plan.needed.toFixed(1)} chapters a day to finish by ${fmtDate(plan.goal.targetDate)}. Your 30-day pace is ${plan.pace.toFixed(1)}.` }
    : null;
  return (
    <Card title={plan.goal.name} subtitle={`${plan.done} of ${plan.total} chapters · ${plan.remaining} to go`}
      right={<b className="display num" style={{ fontSize: 30, color: "var(--leaf)" }}>{pct(plan.pct)}</b>}>
      <ProgressLine plan={plan} />
      <div className="tiles" style={{ marginTop: 14 }}>
        <div className="tile"><span className="eyebrow">30-day pace</span><b className="num" style={{ fontSize: 26 }}>{plan.pace.toFixed(1)}</b><small>chapters / day</small></div>
        <div className="tile"><span className="eyebrow">Finish at this pace</span><b style={{ fontSize: 22 }}>{plan.remaining === 0 ? "Done" : plan.projected ? fmtShort(plan.projected) : "—"}</b><small>{plan.projected && plan.remaining ? new Date(plan.projected).getFullYear() : ""}</small></div>
      </div>
      {status && <p className={`note ${status.ok ? "ok" : ""}`} style={{ marginTop: 12 }}>{status.text}</p>}
      {!plan.goal.targetDate && plan.remaining > 0 && <p className="tiny faint" style={{ marginTop: 10 }}>Tip: set a finish-by date for this plan in Settings → Your plans.</p>}
    </Card>
  );
}

function BookMosaic({ books, finished }) {
  const [testament, setTestament] = useState("OT");
  const shown = books.filter((b) => b.testament === testament);
  return (
    <Card title="Your library" subtitle={`${finished} book${finished !== 1 ? "s" : ""} finished. Each painting fills with colour as you read.`}
      right={<div className="seg"><button className={testament === "OT" ? "on" : ""} onClick={() => setTestament("OT")}>Old</button><button className={testament === "NT" ? "on" : ""} onClick={() => setTestament("NT")}>New</button></div>}>
      <div className="mosaic">
        {shown.map((b) => (
          <div key={b.name} className={`mosaic-tile ${b.pct === 1 ? "full" : b.read ? "started" : ""}`} title={`${b.name}: ${b.read}/${b.chapters}`}>
            <BookArt book={b.name} shape="square" />
            {b.pct === 1 && <em><Icon type="check" size={11} strokeWidth={3} /></em>}
            <span>{b.name}</span>
            <div className="mosaic-ring" style={{ width: `${b.pct * 100}%` }} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function Record({ icon, label, value }) {
  return (
    <div className="record">
      <div className="ic"><Icon type={icon} size={15} /></div>
      <div><p>{label}</p><b>{value}</b></div>
    </div>
  );
}
