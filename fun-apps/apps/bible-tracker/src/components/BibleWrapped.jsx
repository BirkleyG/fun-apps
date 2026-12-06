import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { computeStats } from "../lib/stats";
import { DAY_NAMES, fmtDate, fmtMonth } from "../lib/dates";
import { TOTAL_CHAPTERS } from "../data/books";
import { BookArt } from "../lib/assets";
import { Icon } from "./Icon";

const BG = [
  "linear-gradient(160deg,#2f5b3c 0%,#15281b 100%)",
  "linear-gradient(160deg,#8a6a26 0%,#3a2c10 100%)",
  "linear-gradient(160deg,#3f6f6b 0%,#14292a 100%)",
  "linear-gradient(160deg,#5e8c55 0%,#1f3420 100%)",
  "linear-gradient(160deg,#7d4f45 0%,#2e1915 100%)",
  "linear-gradient(160deg,#5c5288 0%,#221d38 100%)",
  "linear-gradient(160deg,#a0773a 0%,#2f5b3c 100%)",
  "linear-gradient(160deg,#18241a 0%,#2f5b3c 70%,#5e8c55 100%)",
];

export function BibleWrapped({ goals, randomReadings, onClose }) {
  const [slide, setSlide] = useState(0);
  const s = useMemo(() => computeStats({ goals, randomReadings, scope: "overall", range: "all" }), [goals, randomReadings]);
  const t = s.totals, r = s.records;
  const num = (n) => n.toLocaleString("en-US");
  const firstDate = Object.keys(s.allDayCount).sort()[0];
  const favBook = r.topBook?.[0];
  const plansDone = goals.filter((g) => g.chapters.length && new Set((g.readings || []).map((x) => x.chapter)).size >= g.chapters.length).length;
  const milestones = [1, 50, 100, 250, 500, 750, 1000, TOTAL_CHAPTERS];
  const nextMilestone = milestones.find((m) => t.completed < m);
  const maxDow = Math.max(1, ...s.dow);

  const Eyebrow = ({ children }) => <p style={{ fontSize: 11, letterSpacing: "0.16em", color: "rgba(255,255,255,0.7)", marginBottom: 10, textTransform: "uppercase", fontFamily: "system-ui" }}>{children}</p>;
  const Big = ({ children }) => <div className="display num" style={{ fontSize: 68, color: "#fff", lineHeight: 1 }}>{children}</div>;
  const Cap = ({ children }) => <p style={{ fontSize: 16, color: "rgba(255,255,255,0.88)", marginTop: 12, lineHeight: 1.55, maxWidth: 290, marginInline: "auto" }}>{children}</p>;

  const slides = [
    <div key="i"><Icon type="leaf" size={40} color="#fff" strokeWidth={1.3} /><p className="display" style={{ fontSize: 40, color: "#fff", marginTop: 14 }}>Bible Wrapped</p><Cap>{firstDate ? `Your journey since ${fmtDate(firstDate)}.` : "Your journey so far."} Tap to walk through it.</Cap></div>,
    <div key="c"><Eyebrow>Chapters read</Eyebrow><Big>{num(t.completed)}</Big><Cap>That's {Math.round(t.pctBible * 100)}% of the whole Bible, out of {num(TOTAL_CHAPTERS)} chapters.</Cap></div>,
    <div key="s"><Eyebrow>Time in Scripture</Eyebrow><Big>{(t.estMinutes / 60).toFixed(1)}<span style={{ fontSize: 30 }}> hrs</span></Big><Cap>{num(t.readings)} chapters logged across {num(t.activeDays)} different days.</Cap></div>,
    <div key="k"><Icon type="flame" size={30} color="#fff" /><Eyebrow>Reading streak</Eyebrow><Big>{s.streak.current}</Big><Cap>{s.streak.current === 1 ? "day" : "days"} in a row right now. Your longest ever: {s.streak.longest} {s.streak.longest === 1 ? "day" : "days"}.</Cap></div>,
    <div key="d" style={{ width: "100%" }}><Eyebrow>Your rhythm</Eyebrow><p className="display" style={{ fontSize: 40, color: "#fff" }}>{r.favDow != null ? `${DAY_NAMES[r.favDow]}days` : "—"}</p>
      <Cap>{r.topDay ? `Best day: ${r.topDay[1]} chapters on ${fmtDate(r.topDay[0])}.` : "Log a chapter to begin."}{r.topMonth ? ` Busiest month: ${fmtMonth(r.topMonth[0])}.` : ""}</Cap>
      <div style={{ display: "flex", gap: 6, alignItems: "flex-end", height: 56, marginTop: 20, justifyContent: "center" }}>
        {[1, 2, 3, 4, 5, 6, 0].map((i) => <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, width: 24 }}>
          <div style={{ width: "100%", borderRadius: "4px 4px 1px 1px", height: (s.dow[i] / maxDow) * 40, minHeight: s.dow[i] ? 3 : 0, background: i === r.favDow ? "#fff" : "rgba(255,255,255,0.4)" }} />
          <span style={{ fontSize: 10, color: "rgba(255,255,255,0.75)", fontFamily: "system-ui" }}>{DAY_NAMES[i][0]}</span></div>)}
      </div></div>,
    <div key="b" style={{ width: "100%" }}><Eyebrow>Favorite book</Eyebrow>
      {favBook && <div style={{ width: 150, height: 150, borderRadius: 20, overflow: "hidden", margin: "4px auto 12px", boxShadow: "0 18px 40px rgba(0,0,0,0.4)" }}><BookArt book={favBook} shape="square" /></div>}
      <p className="display" style={{ fontSize: 38, color: "#fff" }}>{favBook || "—"}</p>
      <Cap>{favBook ? `${r.topBook[1]} chapters read.` : "Nothing logged yet."} Old Testament {Math.round(s.testament[0].pct * 100)}% · New Testament {Math.round(s.testament[1].pct * 100)}%</Cap></div>,
    <div key="m" style={{ width: "100%" }}><Icon type="trophy" size={30} color="#fff" /><Eyebrow>Books finished</Eyebrow><Big>{s.booksFinished.length}</Big>
      <Cap>of 66 books{plansDone ? ` · ${plansDone} plan${plansDone !== 1 ? "s" : ""} completed` : ""}</Cap>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", marginTop: 16, maxWidth: 290, marginInline: "auto" }}>
        {milestones.map((m) => <span key={m} style={{ padding: "5px 10px", borderRadius: 14, fontSize: 12, fontWeight: 600, fontFamily: "system-ui", background: t.completed >= m ? "#fff" : "rgba(255,255,255,0.15)", color: t.completed >= m ? "#1f3420" : "rgba(255,255,255,0.6)" }}>{m === TOTAL_CHAPTERS ? "Whole Bible" : m}</span>)}
      </div>
      {nextMilestone && <p style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", marginTop: 12 }}>{nextMilestone - t.completed} chapters to your next milestone</p>}</div>,
    <div key="r" style={{ width: "100%" }}><Eyebrow>At a glance</Eyebrow>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, maxWidth: 300, margin: "0 auto" }}>
        {[["Chapters", num(t.completed)], ["Of the Bible", `${Math.round(t.pctBible * 100)}%`], ["Books finished", s.booksFinished.length], ["Longest streak", `${s.streak.longest}d`], ["Active days", num(t.activeDays)], ["Plans", goals.length]].map(([l, v]) => (
          <div key={l} style={{ background: "rgba(255,255,255,0.12)", borderRadius: 14, padding: "12px 8px" }}><div className="display num" style={{ fontSize: 26, color: "#fff" }}>{v}</div><div style={{ fontSize: 11, color: "rgba(255,255,255,0.75)", fontFamily: "system-ui" }}>{l}</div></div>))}
      </div>
      <p style={{ fontSize: 14, color: "rgba(255,255,255,0.75)", marginTop: 18, fontStyle: "italic" }}>Every chapter counts. Keep going.</p></div>,
  ];
  const go = (d) => setSlide((x) => Math.max(0, Math.min(slides.length - 1, x + d)));
  useEffect(() => {
    const k = (e) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return createPortal(
    <div className="overlay" style={{ alignItems: "center", background: "rgba(6,10,7,0.9)", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 390, display: "grid", gap: 10 }}>
        <div style={{ display: "flex", gap: 4 }}>{slides.map((_, i) => <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= slide ? "#fff" : "rgba(255,255,255,0.25)", transition: "background 0.3s" }} />)}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "system-ui" }}>{slide + 1} / {slides.length}</span>
          <button onClick={onClose} style={{ color: "#fff", background: "rgba(255,255,255,0.12)", borderRadius: 10, padding: "6px 11px", fontSize: 13, display: "flex", gap: 5, alignItems: "center" }}><Icon type="x" size={13} />Close</button>
        </div>
        <div style={{ position: "relative", borderRadius: 24, overflow: "hidden", boxShadow: "0 24px 64px rgba(0,0,0,0.6)" }}>
          <div key={slide} style={{ height: 500, background: BG[slide % BG.length], display: "grid", placeItems: "center", padding: 28, textAlign: "center", animation: "fadeUp 0.35s ease" }}>{slides[slide]}</div>
          <div onClick={() => go(-1)} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "32%" }} />
          <div onClick={() => go(1)} style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: "68%" }} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => go(-1)} disabled={!slide} style={{ flex: 1, padding: 12, borderRadius: 12, border: "1px solid rgba(255,255,255,0.2)", color: "#fff" }}>Back</button>
          {slide < slides.length - 1
            ? <button onClick={() => go(1)} style={{ flex: 1, padding: 12, borderRadius: 12, background: "#fff", color: "#1f3420", fontWeight: 600 }}>Next</button>
            : <button onClick={onClose} style={{ flex: 1, padding: 12, borderRadius: 12, background: "#fff", color: "#1f3420", fontWeight: 600 }}>Done</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
