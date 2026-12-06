import { useMemo, useState } from "react";
import { DISCOVERIES } from "../data/discoveries";
import { getBook } from "../data/books";
import { BookArt } from "../lib/assets";
import { Icon } from "../components/Icon";
import { Card } from "../components/ui";

export default function Discoveries({ goals, randomReadings }) {
  const [cat, setCat] = useState("all");
  const readCount = useMemo(() => {
    const c = {};
    goals.forEach((g) => (g.readings || []).forEach((r) => { c[r.chapter] = (c[r.chapter] || 0) + 1; }));
    randomReadings.forEach((r) => { c[r.chapter] = (c[r.chapter] || 0) + 1; });
    return c;
  }, [goals, randomReadings]);
  const categories = ["all", ...new Set(DISCOVERIES.map((d) => d.category))];
  const visible = (cat === "all" ? DISCOVERIES : DISCOVERIES.filter((d) => d.category === cat))
    .slice().sort((a, b) => (readCount[b.chapter] ? 1 : 0) - (readCount[a.chapter] ? 1 : 0));
  const unlocked = DISCOVERIES.filter((d) => readCount[d.chapter]).length;

  return (
    <div className="page">
      <Card title="Discoveries" subtitle="Strange and wonderful moments hidden in the chapters. Read the right one to uncover each."
        right={<b className="display num" style={{ fontSize: 28, color: "var(--leaf)" }}>{unlocked}<span className="faint" style={{ fontSize: 18 }}>/{DISCOVERIES.length}</span></b>}>
        <div className="bar"><i style={{ width: `${(unlocked / DISCOVERIES.length) * 100}%`, background: "linear-gradient(90deg, var(--leaf-2), var(--gold))" }} /></div>
      </Card>
      <div className="chips">
        {categories.map((c) => <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>{c === "all" ? "All" : c}</button>)}
      </div>
      {visible.map((d) => {
        const n = readCount[d.chapter] || 0;
        return n ? (
          <article key={d.id} className="disc">
            <div className="disc-thumb"><BookArt book={getBook(d.chapter)} shape="square" /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <h4>{d.title}</h4>
                <span className="tiny faint num" style={{ whiteSpace: "nowrap" }}>read ×{n}</span>
              </div>
              <p className="eyebrow" style={{ color: "var(--gold)", marginTop: 2 }}>{d.chapter} · {d.category}</p>
              <p className="small muted" style={{ marginTop: 6, lineHeight: 1.5 }}>{d.fact}</p>
            </div>
          </article>
        ) : (
          <article key={d.id} className="disc locked">
            <div className="disc-thumb"><Icon type="lock" size={20} /></div>
            <div style={{ flex: 1 }}>
              <h4 className="faint">Undiscovered</h4>
              <p className="eyebrow" style={{ marginTop: 2 }}>{d.category}</p>
              <p className="small muted" style={{ marginTop: 6, fontStyle: "italic", lineHeight: 1.5 }}>{d.hint}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
