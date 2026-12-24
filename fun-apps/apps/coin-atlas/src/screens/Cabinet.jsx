import { useMemo, useState } from "react";
import { Page } from "../components/motion";
import { Icon, Tile } from "../components/ui";
import { yearNumber } from "../lib/pieces";

const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const SORTS = {
  new: ["Newest", () => 0],
  country: ["Country", (a, b) => (a.issuer?.name || "~").localeCompare(b.issuer?.name || "~")],
  old: ["Oldest", (a, b) => (yearNumber(a.year) ?? 9999) - (yearNumber(b.year) ?? 9999)],
  value: ["Value", (a, b) => (b.value?.high ?? -1) - (a.value?.high ?? -1)],
};

export default function Cabinet({ pieces, people, onOpen, onScan, away }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("new");
  const [kind, setKind] = useState("all");
  const [by, setBy] = useState("all");
  const [shown, setShown] = useState(90);
  const names = useMemo(() => [...new Set([...people.map((p) => p.name), ...pieces.map((p) => p.by)].filter((n) => n && pieces.some((p) => p.by === n)))], [pieces, people]);
  const list = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return pieces
      .filter((p) => (kind === "all" || p.kind === kind) && (by === "all" || p.by === by))
      .filter((p) => { const t = fold(`${p.name} ${p.issuer?.name || ""} ${p.year} ${p.metal} ${p.notes} ${p.blurb}`); return words.every((w) => t.includes(w)); })
      .sort(SORTS[sort][1]);
  }, [pieces, q, sort, kind, by]);
  return (
    <Page className="cabinet" title="Cabinet" away={away} count={list.length === pieces.length ? pieces.length : `${list.length} of ${pieces.length}`}>
      {pieces.length > 0 && (
        <div className="filters">
          <label className="search"><Icon name="search" size={18} /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(90); }} placeholder="Country, year, metal, note" aria-label="Search the collection" /></label>
          <div>
            <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
            <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">All types</option><option value="coin">Coins</option><option value="bill">Notes</option></select>
            {names.length > 1 && <select aria-label="Added by" value={by} onChange={(e) => setBy(e.target.value)}><option value="all">Everyone</option>{names.map((n) => <option key={n}>{n}</option>)}</select>}
          </div>
        </div>
      )}
      {list.length > 0 ? (
        <>
          <div className="grid tray">{list.slice(0, shown).map((p) => <Tile key={p.key} piece={p} onOpen={onOpen} />)}</div>
          {list.length > shown && <button className="act ghost" onClick={() => setShown(shown + 90)}>Show more</button>}
        </>
      ) : pieces.length ? <p className="nothing">Nothing matches “{q}”.</p> : (
        <div className="nothing"><p>The drawers are empty.</p><button className="act" onClick={onScan}><Icon name="scan" />Scan the first piece</button></div>
      )}
    </Page>
  );
}
