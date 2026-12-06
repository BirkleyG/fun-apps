// Small SVG charts with hover/tap tooltips. One green ramp for magnitude; thin marks;
// hairline axes; selective labels.
import { useEffect, useMemo, useRef, useState } from "react";
import { DAY_NAMES, fmtDate, fmtShort, parseDate } from "../lib/dates";

function useTip() {
  const ref = useRef(null);
  const [tip, setTip] = useState(null);
  const show = (e, content) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const src = e.touches?.[0] || e;
    const target = e.currentTarget.getBoundingClientRect();
    const x = Math.min(Math.max(target.left + target.width / 2 - box.left, 60), box.width - 60);
    setTip({ x, y: target.top - box.top, content, src: src.clientX });
  };
  const hide = () => setTip(null);
  const node = tip ? <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.content}</div> : null;
  return { ref, show, hide, node };
}

function useWidth(fallback = 600) {
  const ref = useRef(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ── calendar heatmap (last 53 weeks) ─────────────────────────────────────────
const bin = (c) => (c === 0 ? 0 : c === 1 ? 1 : c === 2 ? 2 : c <= 4 ? 3 : 4);

export function Heatmap({ cells }) {
  const { ref, show, hide, node } = useTip();
  const scroller = useRef(null);
  const C = 12, G = 3, top = 16, left = 26;
  const first = cells.length ? parseDate(cells[0].date) : new Date();
  const offset = (first.getDay() + 6) % 7; // Monday-start rows
  const cols = Math.ceil((cells.length + offset) / 7);
  const W = left + cols * (C + G), H = top + 7 * (C + G);
  const months = [];
  cells.forEach((c, i) => {
    const d = parseDate(c.date);
    if (d.getDate() <= 7 && (i + offset) % 7 === 0) months.push({ col: Math.floor((i + offset) / 7), label: d.toLocaleString("en-US", { month: "short" }) });
  });
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, [cells.length]);
  return (
    <div className="chart" ref={ref}>
      <div className="heat-scroll" ref={scroller}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, minWidth: W, height: H }} role="img" aria-label="Reading calendar for the last year">
          {months.map((m) => <text key={m.col} x={left + m.col * (C + G)} y={10}>{m.label}</text>)}
          {["Mon", "Wed", "Fri"].map((d, i) => <text key={d} x={0} y={top + (i * 2) * (C + G) + C - 2}>{d}</text>)}
          {cells.map((c, i) => {
            const k = i + offset;
            return (
              <rect key={c.date} x={left + Math.floor(k / 7) * (C + G)} y={top + (k % 7) * (C + G)} width={C} height={C} rx={3}
                fill={`var(--q${bin(c.count)})`}
                onMouseEnter={(e) => show(e, <><b>{c.count ? plural(c.count, "chapter") : "No reading"}</b><br />{fmtDate(c.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</>)}
                onMouseLeave={hide} onTouchStart={(e) => show(e, <><b>{plural(c.count, "chapter")}</b> · {fmtShort(c.date)}</>)} />
            );
          })}
        </svg>
      </div>
      <div className="legend" style={{ justifyContent: "flex-end", marginTop: 8, gap: 4, alignItems: "center" }}>
        <span style={{ marginRight: 4 }}>Less</span>
        {[0, 1, 2, 3, 4].map((q) => <i key={q} style={{ background: `var(--q${q})`, margin: 0 }} />)}
        <span style={{ marginLeft: 4 }}>More</span>
      </div>
      {node}
    </div>
  );
}

// ── vertical bars ────────────────────────────────────────────────────────────
export function Bars({ data, height = 120, label, tickEvery = 1, highlight, ariaLabel }) {
  const { ref, show, hide, node } = useTip();
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = data.length;
  const W = 600, H = height, bottom = 18, top = 14;
  const slot = W / n, gap = Math.min(4, slot * 0.25), bw = slot - gap;
  const r = Math.min(4, bw / 2);
  const barPath = (x, y, w, h) => (h <= 0 ? "" : h < r ? `M${x} ${y + h}h${w}v${-h}h${-w}Z` : `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`);
  const hiIdx = highlight ?? data.reduce((bi, d, i) => (d.value > data[bi].value ? i : bi), 0);
  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }} role="img" aria-label={ariaLabel}>
        <line x1={0} x2={W} y1={H - bottom + 0.5} y2={H - bottom + 0.5} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {data.map((d, i) => {
          const h = ((H - bottom - top) * d.value) / max;
          const x = i * slot + gap / 2, y = H - bottom - h;
          return (
            <g key={i} onMouseEnter={(e) => show(e, <><b>{label(d)}</b><br />{d.tip}</>)} onMouseLeave={hide} onTouchStart={(e) => show(e, <><b>{label(d)}</b> · {d.tip}</>)}>
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
              <path d={barPath(x, y, bw, h)} fill={i === hiIdx && d.value > 0 ? "var(--leaf)" : "var(--leaf-2)"} opacity={i === hiIdx || d.value === 0 ? 1 : 0.62} />
            </g>
          );
        })}
      </svg>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${n}, 1fr)`, marginTop: -14, overflow: "hidden" }}>
        {data.map((d, i) => <span key={i} style={{ fontSize: 10, color: "var(--ink-3)", textAlign: "center", fontFamily: "system-ui", visibility: i % tickEvery === 0 ? "visible" : "hidden", whiteSpace: "nowrap" }}>{d.tick}</span>)}
      </div>
      {node}
    </div>
  );
}

// ── plan progress: cumulative chapters vs. the line you need ────────────────
export function ProgressLine({ plan }) {
  const { ref, show, hide, node } = useTip();
  const [hover, setHover] = useState(null);
  const [wref, W] = useWidth();
  const H = 180, L = 34, R = 70, T = 12, B = 22;
  const pts = plan.cumulative;
  const endDate = useMemo(() => {
    const cands = [pts[pts.length - 1]?.date, plan.goal.targetDate, plan.projected].filter(Boolean).sort();
    return cands[cands.length - 1];
  }, [pts, plan]);
  if (pts.length < 2) return <p className="small faint" ref={wref}>Read a few days in this plan to see your progress line.</p>;
  const t0 = parseDate(plan.start).getTime(), t1 = Math.max(parseDate(endDate).getTime(), t0 + 86400000);
  const xs = (d) => L + ((parseDate(d).getTime() - t0) / (t1 - t0)) * (W - L - R);
  const ys = (v) => T + (1 - v / plan.total) * (H - T - B);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${xs(p.date).toFixed(1)} ${ys(p.value).toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  const guideTo = plan.goal.targetDate || plan.projected;
  const guideLabel = plan.goal.targetDate ? "Target" : "At this pace";
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(xs(p.date) - px) < Math.abs(xs(pts[best].date) - px)) best = i; });
    setHover(best);
    show({ currentTarget: { getBoundingClientRect: () => ({ left: box.left + (xs(pts[best].date) / W) * box.width, width: 0, top: box.top + (ys(pts[best].value) / H) * box.height }) }, clientX: e.clientX },
      <><b>{pts[best].value} of {plan.total} chapters</b><br />{fmtDate(pts[best].date)}</>);
  };
  return (
    <div className="chart" ref={(el) => { ref.current = el; wref.current = el; }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ height: H }} onMouseMove={onMove} onMouseLeave={() => { hide(); setHover(null); }} role="img" aria-label="Plan progress over time">
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={ys(plan.total * f)} y2={ys(plan.total * f)} stroke="var(--line)" /><text x={L - 6} y={ys(plan.total * f) + 3} textAnchor="end">{Math.round(plan.total * f)}</text></g>)}
        {guideTo && <>
          <line x1={xs(last.date)} y1={ys(last.value)} x2={xs(guideTo)} y2={ys(plan.total)} stroke="var(--gold)" strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />
          <text x={xs(guideTo) + 6} y={ys(plan.total) + 4} style={{ fill: "var(--ink-2)" }}>{guideLabel}</text>
          <text x={xs(guideTo) + 6} y={ys(plan.total) + 16}>{fmtShort(guideTo)}</text>
        </>}
        <path d={`${line}L${xs(last.date).toFixed(1)} ${ys(0)}L${xs(pts[0].date).toFixed(1)} ${ys(0)}Z`} fill="var(--leaf-2)" opacity="0.12" />
        <path d={line} fill="none" stroke="var(--leaf)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={xs(last.date)} cy={ys(last.value)} r="4.5" fill="var(--leaf)" stroke="var(--card-solid)" strokeWidth="2" />
        <text x={xs(last.date) + 8} y={ys(last.value) - 6} style={{ fill: "var(--ink-2)", fontWeight: 600 }}>Read</text>
        {hover != null && <line x1={xs(pts[hover].date)} x2={xs(pts[hover].date)} y1={T} y2={H - B} stroke="var(--line-strong)" />}
        <text x={L} y={H - 4}>{fmtShort(plan.start)}</text>
        <text x={W - R} y={H - 4} textAnchor="end">{fmtShort(endDate)}</text>
      </svg>
      <div className="legend" style={{ marginTop: 6 }}>
        <span><i style={{ background: "var(--leaf)" }} />Chapters read</span>
        {guideTo && <span><i style={{ background: "var(--gold)" }} />{plan.goal.targetDate ? "Line to your target date" : "Projected at your 30-day pace"}</span>}
      </div>
      {node}
    </div>
  );
}

// ── bookshelf: every book a spine, height ∝ length, fill ∝ read ──────────────
export function Bookshelf({ books }) {
  const { ref, show, hide, node } = useTip();
  const maxCh = Math.sqrt(150);
  return (
    <div className="chart" ref={ref}>
      <div className="shelf" role="img" aria-label="How much of each book you have read">
        {books.map((b) => (
          <div key={b.name} className={`spine ${b.pct === 1 ? "full" : ""}`} style={{ height: `${22 + (Math.sqrt(b.chapters) / maxCh) * 78}%` }}
            onMouseEnter={(e) => show(e, <><b>{b.name}</b><br />{b.read} of {b.chapters} chapters · {Math.round(b.pct * 100)}%</>)}
            onMouseLeave={hide} onTouchStart={(e) => show(e, <><b>{b.name}</b> · {b.read}/{b.chapters}</>)}>
            <i style={{ height: `${b.pct * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="shelf-axis eyebrow"><span>Genesis</span><span>Malachi | Matthew</span><span>Revelation</span></div>
      {node}
    </div>
  );
}

export function Meter({ value, color }) {
  return <div className="bar"><i style={{ width: `${Math.min(100, value * 100)}%`, background: color }} /></div>;
}

export const dowData = (dow) => DAY_NAMES.map((d, i) => ({ value: dow[i], tick: d, tip: plural(dow[i], "chapter") })).slice(1).concat([{ value: dow[0], tick: "Sun", tip: plural(dow[0], "chapter") }]);
export const hourLabel = (h) => (h === 0 ? "12a" : h < 12 ? `${h}a` : h === 12 ? "12p" : `${h - 12}p`);
export const hourData = (hours) => hours.map((v, h) => ({ value: v, tick: hourLabel(h), tip: plural(v, "chapter") }));
export const weekData = (weekly) => weekly.map((w) => ({ value: w.count, tick: fmtShort(w.week), tip: plural(w.count, "chapter"), week: w.week }));
export { plural };
