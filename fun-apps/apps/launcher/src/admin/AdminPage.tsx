// Fun Apps · Admin — an asset library for every app. Sign in with Google; access is granted
// by a Firestore document admins/{your uid} (see README). Firestore/Storage rules enforce it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { deleteField, doc, FieldPath, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, db, provider, storage } from "./firebase";
import { ASSET_APPS, matchSlot, type AssetCollection, type AssetSlot } from "./registry";
import "./admin.css";

type Uploaded = { url: string; path: string; updatedAt?: number; updatedBy?: string; width?: number; height?: number; bytes?: number };
type Manifest = Record<string, Record<string, Uploaded> | undefined>;
type Busy = Record<string, string>; // slot id → status text

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

async function resizeImage(file: File, maxWidth: number): Promise<{ blob: Blob; width: number; height: number; type: string }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bmp.width);
  const width = Math.round(bmp.width * scale), height = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let blob = await toBlob("image/webp", 0.86);
  let type = "image/webp";
  if (!blob || blob.type !== "image/webp") { blob = await toBlob("image/jpeg", 0.88); type = "image/jpeg"; }
  if (!blob) throw new Error("Couldn't process that image.");
  return { blob, width, height, type };
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setReady(true); setIsAdmin(null); }), []);
  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, "admins", user.uid)).then((s) => setIsAdmin(s.exists())).catch(() => setIsAdmin(false));
  }, [user]);

  return (
    <div className="adm">
      <header className="adm-top">
        <a className="adm-back" href="./" onClick={() => { window.location.hash = ""; }}>← Fun Apps</a>
        <h1>Admin <span>Asset library</span></h1>
        {user && <button className="adm-btn adm-ghost" onClick={() => signOut(auth)}>Sign out</button>}
      </header>

      {!ready ? <p className="adm-muted">Loading…</p>
        : !user ? (
          <section className="adm-card adm-center">
            <h2>Sign in</h2>
            <p className="adm-muted">Use the Google account that has admin access.</p>
            <button className="adm-btn" onClick={() => signInWithPopup(auth, provider).catch((e) => setError(e.message))}>Sign in with Google</button>
            {error && <p className="adm-error">{error}</p>}
          </section>
        ) : isAdmin === null ? <p className="adm-muted">Checking access…</p>
        : !isAdmin ? <NotAdmin user={user} />
        : <Library user={user} />}
    </div>
  );
}

function NotAdmin({ user }: { user: User }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="adm-card">
      <h2>You're signed in, but not an admin yet</h2>
      <p className="adm-muted">Admin access is a one-time setup in the Firebase console, so only you can grant it:</p>
      <ol className="adm-steps">
        <li>Open the Firebase console → <b>Firestore Database</b>.</li>
        <li>Start a collection called <code>admins</code>.</li>
        <li>Add a document whose <b>Document ID</b> is your user ID below. Add any field to it, for example <code>name</code> = your name.</li>
        <li>Reload this page.</li>
      </ol>
      <div className="adm-uid">
        <code>{user.uid}</code>
        <button className="adm-btn adm-ghost" onClick={() => navigator.clipboard.writeText(user.uid).then(() => setCopied(true))}>{copied ? "Copied" : "Copy ID"}</button>
      </div>
      <p className="adm-muted adm-small">Signed in as {user.email}</p>
    </section>
  );
}

function Library({ user }: { user: User }) {
  const [appId, setAppId] = useState(ASSET_APPS[0].id);
  const app = ASSET_APPS.find((a) => a.id === appId)!;
  const [colKey, setColKey] = useState(app.collections[0].key);
  const col = app.collections.find((c) => c.key === colKey) || app.collections[0];
  const [manifest, setManifest] = useState<Manifest>({});
  const [busy, setBusy] = useState<Busy>({});
  const [filter, setFilter] = useState<"all" | "custom" | "generated">("all");
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState("");
  const bulkInput = useRef<HTMLInputElement>(null);

  const manifestRef = useMemo(() => doc(db, "appAssets", app.id), [app.id]);
  useEffect(() => onSnapshot(manifestRef, (s) => setManifest((s.data() as Manifest) || {}), (e) => setNotice(e.message)), [manifestRef]);
  const uploaded = (manifest[col.key] || {}) as Record<string, Uploaded>;

  const setSlotBusy = (id: string, text: string | null) => setBusy((b) => { const n = { ...b }; if (text) n[id] = text; else delete n[id]; return n; });

  const upload = useCallback(async (slot: AssetSlot, file: File) => {
    if (!file.type.startsWith("image/")) { setNotice(`${file.name} isn't an image.`); return; }
    setSlotBusy(slot.id, "Resizing…");
    try {
      const { blob, width, height, type } = await resizeImage(file, col.maxWidth);
      setSlotBusy(slot.id, "Uploading…");
      const path = `app-assets/${app.id}/${col.key}/${slug(slot.id)}-${Date.now()}.${type === "image/webp" ? "webp" : "jpg"}`;
      const r = storageRef(storage, path);
      await uploadBytes(r, blob, { contentType: type, cacheControl: "public, max-age=31536000, immutable" });
      const url = await getDownloadURL(r);
      const prev = uploaded[slot.id];
      await setDoc(manifestRef, {
        [col.key]: { [slot.id]: { url, path, width, height, bytes: blob.size, updatedAt: Date.now(), updatedBy: user.email || user.uid } },
        updatedAt: serverTimestamp(),
      }, { merge: true });
      if (prev?.path) deleteObject(storageRef(storage, prev.path)).catch(() => undefined);
    } catch (e) {
      setNotice(`${slot.label}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSlotBusy(slot.id, null);
    }
  }, [app.id, col, manifestRef, uploaded, user]);

  const remove = async (slot: AssetSlot) => {
    const prev = uploaded[slot.id];
    if (!prev || !confirm(`Remove the custom art for ${slot.label}? The app goes back to its generated painting.`)) return;
    setSlotBusy(slot.id, "Removing…");
    try {
      await updateDoc(manifestRef, new FieldPath(col.key, slot.id), deleteField());
      if (prev.path) await deleteObject(storageRef(storage, prev.path)).catch(() => undefined);
    } catch (e) { setNotice(e instanceof Error ? e.message : String(e)); }
    setSlotBusy(slot.id, null);
  };

  const bulk = async (files: FileList | File[]) => {
    const list = Array.from(files);
    const matched: [AssetSlot, File][] = [];
    const unmatched: string[] = [];
    list.forEach((f) => { const s = matchSlot(f.name, col.slots); if (s) matched.push([s, f]); else unmatched.push(f.name); });
    setNotice(unmatched.length ? `Couldn't match: ${unmatched.join(", ")}. Name files after the item, e.g. "1-samuel.jpg".` : `Uploading ${matched.length} image${matched.length !== 1 ? "s" : ""}…`);
    for (const [s, f] of matched) await upload(s, f); // one at a time keeps it gentle on phones
    if (!unmatched.length) setNotice(`Uploaded ${matched.length} image${matched.length !== 1 ? "s" : ""}.`);
  };

  const shown = col.slots.filter((s) => {
    if (q && !s.label.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "custom") return !!uploaded[s.id];
    if (filter === "generated") return !uploaded[s.id];
    return true;
  });
  const groups = [...new Set(shown.map((s) => s.group))];
  const customCount = col.slots.filter((s) => uploaded[s.id]).length;

  return (
    <>
      <nav className="adm-apps">
        {ASSET_APPS.map((a) => <button key={a.id} className={a.id === appId ? "on" : ""} onClick={() => { setAppId(a.id); setColKey(a.collections[0].key); }}>{a.name}</button>)}
        <a className="adm-link" href={app.href} target="_blank" rel="noreferrer">Open {app.name} ↗</a>
      </nav>

      <section className="adm-card">
        <div className="adm-head">
          <div>
            {app.collections.length > 1
              ? <select value={col.key} onChange={(e) => setColKey(e.target.value)}>{app.collections.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select>
              : <h2>{col.label}</h2>}
            <p className="adm-muted">{col.hint}</p>
          </div>
          <div className="adm-stat"><b>{customCount}</b>/{col.slots.length} custom</div>
        </div>
        <div className="adm-toolbar">
          <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="adm-seg">
            {(["all", "custom", "generated"] as const).map((f) => <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>)}
          </div>
          <button className="adm-btn" onClick={() => bulkInput.current?.click()}>Upload many…</button>
          <input ref={bulkInput} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) bulk(e.target.files); e.target.value = ""; }} />
        </div>
        <p className="adm-muted adm-small">Tip: drop a whole folder of images here, named after each item (<code>genesis.jpg</code>, <code>1-samuel.png</code>), or drop one image on a card. Images are resized to {col.maxWidth}px and converted to WebP before uploading.</p>
        {notice && <p className="adm-notice" onClick={() => setNotice("")}>{notice}</p>}
      </section>

      <div className="adm-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) bulk(e.dataTransfer.files); }}>
        {groups.map((g) => (
          <section key={g}>
            <h3 className="adm-group">{g}</h3>
            <div className="adm-grid">
              {shown.filter((s) => s.group === g).map((s) => <SlotCard key={s.id} slot={s} col={col} up={uploaded[s.id]} busy={busy[s.id]} onUpload={upload} onRemove={remove} />)}
            </div>
          </section>
        ))}
        {!shown.length && <p className="adm-muted">Nothing matches.</p>}
      </div>
    </>
  );
}

function SlotCard({ slot, col, up, busy, onUpload, onRemove }: {
  slot: AssetSlot; col: AssetCollection; up?: Uploaded; busy?: string;
  onUpload: (s: AssetSlot, f: File) => void; onRemove: (s: AssetSlot) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const generated = useMemo(() => slot.preview?.() || "", [slot]);
  const onDrop = (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onUpload(slot, f); };
  return (
    <article className={`adm-slot ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
      <div className="adm-img" style={{ aspectRatio: String(col.aspect) }}>
        {(up?.url || generated) && <img src={up?.url || generated} alt="" loading="lazy" />}
        <span className={`adm-badge ${up ? "custom" : ""}`}>{up ? "Custom" : "Generated"}</span>
        {busy && <div className="adm-busy">{busy}</div>}
      </div>
      <div className="adm-slot-foot">
        <div>
          <b>{slot.label}</b>
          {up && <small>{up.width}×{up.height} · {Math.round((up.bytes || 0) / 1024)} KB</small>}
        </div>
        <div className="adm-actions">
          <button className="adm-btn adm-sm" disabled={!!busy} onClick={() => input.current?.click()}>{up ? "Replace" : "Upload"}</button>
          {up && <button className="adm-btn adm-ghost adm-sm" disabled={!!busy} onClick={() => onRemove(slot)}>Remove</button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(slot, f); e.target.value = ""; }} />
    </article>
  );
}
