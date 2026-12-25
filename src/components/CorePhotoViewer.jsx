// TASKS.csv #5296 — the photos of one hole, one at a time: the depth list on the left, the picture (a 2,000 px copy, made in the renderer and cached on disk), Previous / Next,
// the hole and the label to show, a rotation that is stored for the folder, Fit / Zoom, and "Open original" in the person's own picture viewer. A photo whose file
// is gone says so and keeps its depths; a project's stored folder asks "Use this folder" first, once per session. The photo's identity is its folder id + relative path (#5297 builds on it).
import React, { useEffect, useMemo, useState } from "react";
import { X } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { overlay } from "../lib/modalStyles.js";
import { activateOnKey } from "../lib/a11y.js";
import { photoOpenOriginal } from "../lib/corePhotos/bridge.js";
import { loadThumb, peekThumb } from "../lib/corePhotos/thumbs.js";
import { useRootAccess, grantFolder, locateFolder } from "../lib/corePhotos/rootAccess.js";
import { photosOfHole } from "../lib/corePhotos/records.js";
import AlphaBetaPanel from "./CorePhotoAlphaBeta.jsx"; // #5297
import { PhotoSpectrum } from "./SpectraView.jsx"; // TASKS.csv #5634
import { nearestReading } from "../lib/spectra/sets.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #5398
import { depthAt, rowAt, rowsOf } from "../lib/corePhotos/alphaBetaPick.js";
import { useMarksPref, setMarksOn } from "../lib/corePhotos/marksPref.js";

const num = (n) => String(Math.round(n * 100) / 100);

// the one-line bar a photo folder that is not open yet shows: "Use this folder" (once per session) or "Locate folder…"
export function PhotoAccessBar({ roots }) {
  const { workspaceTabs = [], activeTabId, setProjectCorePhotos } = useStore();
  const state = useRootAccess();
  const projectPath = workspaceTabs.find((t) => t.id === activeTabId)?.filePath || null;
  const [busy, setBusy] = useState(null), [msg, setMsg] = useState("");
  const shut = (roots || []).filter((r) => state(r.id) !== "ok");
  if (!shut.length) return null;
  const r = shut[0];
  const use = async () => { setBusy(r.id); setMsg(""); const res = await grantFolder(r, projectPath); setBusy(null); if (!res?.found) setMsg(res?.error || tr("Folder not found")); };
  const locate = async () => {
    setBusy(r.id); setMsg("");
    const res = await locateFolder(r, projectPath); setBusy(null);
    if (res?.ok) { setProjectCorePhotos((cp) => ({ ...cp, roots: cp.roots.map((x) => (x.id === r.id ? { ...x, abs: res.abs, rel: res.rel, seen: Date.now() } : x)) })); } else if (!res?.canceled) setMsg(res?.error || "");
  };
  return (
    <div data-photo-access="" role="status" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "6px 10px", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>
      <span>{tr("Photos in {folder}", { folder: r.abs || r.label })}</span>
      <button type="button" className="gs-btn gs-btn--sm" disabled={busy === r.id} onClick={use}>{tr("Use this folder")}</button>
      <button type="button" className="gs-btn gs-btn--sm" disabled={busy === r.id} onClick={locate}>{tr("Locate folder…")}</button>
      {msg && <span>{msg}</span>}
    </div>
  );
}

export default function CorePhotoViewer({ holeId, initial = null, onClose, onAdd = null }) {
  const { project, setProjectCorePhotos } = useStore();
  const cp = project?.corePhotos || { roots: [], items: [] };
  const state = useRootAccess();
  const holes = useMemo(() => [...new Set(cp.items.map((i) => i.hole_id))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true })), [cp.items]);
  const [hole, setHole] = useState(holeId || holes[0] || "");
  useEffect(() => { if (!hole && holes.length) setHole(holes[0]); }, [holes]);  
  const holeList = hole && !holes.includes(hole) ? [hole, ...holes] : holes;
  const [label, setLabel] = useState("");
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [pic, setPic] = useState(null); // { url } | { error } | null while loading
  const [depth, setDepth] = useState(""); // #5297 — the depth the alpha / beta entry uses: a click on the picture sets it, typing wins
  const [hover, setHover] = useState(null); // { x (px in the frame), depth } while the pointer is over the picture
  const imgRef = React.useRef(null), frameRef = React.useRef(null);
  const all = useMemo(() => photosOfHole(cp.items, hole), [cp.items, hole]);
  const labels = useMemo(() => [...new Set(all.map((i) => i.label || "").filter(Boolean))], [all]);
  const list = useMemo(() => all.filter((i) => !label || (i.label || "") === label), [all, label]);
  const cur = list[Math.min(at, Math.max(0, list.length - 1))] || null;
  const root = cur ? cp.roots.find((r) => r.id === cur.root) : null;
  const rotate = root?.rotate || 0, rows = rowsOf(root?.rows), rowsSet = Number.isFinite(root?.rows); // #5297 — rows of core in the photo (a setting of the folder, beside Rotate)
  const open = !!cur && !!root && state(root.id) === "ok";
  const hasSpectra = !!cur && !!nearestReading(project?.spectra, hole, cur.from, cur.from, cur.to); // #5634 — a reading inside this photo
  useEscapeKey(onClose);
  useFocusTrap();
  useEffect(() => { // start at the photo asked for, or the first
    if (!initial) return; const i = list.findIndex((p) => p.root === initial.root && p.rel === initial.rel); if (i >= 0) setAt(i);
  }, []);  
  const started = React.useRef(false);
  useEffect(() => { setDepth(""); setHover(null); }, [cur?.root, cur?.rel]);
  useEffect(() => { if (!started.current) { started.current = true; return; } setAt(0); }, [hole, label]); // not on the first run: the photo clicked in the strip log stays
  useEffect(() => {
    if (!open) { setPic(null); return undefined; }
    let live = true; const seen = peekThumb(cur, "view", rotate); setPic(seen); setZoom(false);
    loadThumb(cur, "view", rotate).then((v) => { if (live) setPic(v); });
    for (const n of [list[at + 1], list[at - 1]]) if (n && cp.roots.find((r) => r.id === n.root) && state(n.root) === "ok") loadThumb(n, "view", rotate); // the neighbours, ready
    return () => { live = false; };
  }, [open, cur?.root, cur?.rel, rotate]);  
  const step = (d) => setAt((i) => Math.max(0, Math.min(list.length - 1, i + d)));
  const setRows = (v) => { if (!root) return; setProjectCorePhotos((c) => ({ ...c, roots: c.roots.map((r) => (r.id === root.id ? { ...r, rows: rowsOf(v) } : r)) })); };
  const turn = () => { if (!root) return; setProjectCorePhotos((c) => ({ ...c, roots: c.roots.map((r) => (r.id === root.id ? { ...r, rotate: ((r.rotate || 0) + 90) % 360 } : r)) })); };
  const original = async () => { const r = await photoOpenOriginal({ id: cur.root, rel: cur.rel }); if (!r?.ok) setPic({ error: r?.error || tr("Not opened") }); };
  const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "3px 6px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };
  const name = cur ? cur.rel.split("/").pop() : "";
  // #5297 — depth runs left to right along the picture (turn it with Rotate 90° until it does): linear from the photo's top depth to its bottom depth
  const frac = (e) => { const r = imgRef.current?.getBoundingClientRect(); return r && r.width > 0 ? { f: (e.clientX - r.left) / r.width, r } : null; };
  const move = (e) => { const g = frac(e), fr = frameRef.current?.getBoundingClientRect(); if (!g || !fr || g.f < 0 || g.f > 1) { setHover(null); return; } const yf = (e.clientY - g.r.top) / g.r.height; if (yf < 0 || yf > 1) { setHover(null); return; } setHover({ x: e.clientX - fr.left, depth: depthAt(g.f, cur, rows, yf), row: rowAt(yf, rows) }); };
  const pickDepth = (e) => { const g = frac(e); if (g && g.f >= 0 && g.f <= 1) setDepth(String(depthAt(g.f, cur, rows, (e.clientY - g.r.top) / g.r.height))); };
  const title = tr("Core photos"), addWord = tr("Add photos…"), marks = useMarksPref();
  return (
    <div style={{ ...overlay, zIndex: 70 }} onKeyDown={(e) => { if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return; if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); } }}>
      <div role="dialog" aria-modal="true" aria-label={title} data-core-photo-viewer="" style={{ width: "min(1100px, 96vw)", height: "min(760px, 92vh)", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: "1px solid var(--color-border)", flexWrap: "wrap" }}>
          <div style={{ fontSize: "var(--font-size-lg)", color: "var(--color-accent-dark)", fontWeight: 600 }}>{title}</div>
          {holeList.length > 0 && <select aria-label={tr("Hole")} value={hole} onChange={(e) => setHole(e.target.value)} style={sel}>{holeList.map((h) => <option key={h} value={h}>{h}</option>)}</select>}
          {labels.length > 0 && <select aria-label={tr("Label")} value={label} onChange={(e) => setLabel(e.target.value)} style={sel}><option value="">{tr("All labels")}</option>{labels.map((l) => <option key={l} value={l}>{l}</option>)}</select>}
          <span style={{ flex: 1 }} />
          <label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)" }}><input type="checkbox" checked={marks} onChange={(e) => setMarksOn(e.target.checked)} />{tr("Marks in 3D")}</label>
          {onAdd && <button type="button" className="gs-btn gs-btn--sm" onClick={onAdd}>{addWord}</button>}
          <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
        </div>
        <PhotoAccessBar roots={cp.roots.filter((r) => all.some((i) => i.root === r.id))} />
        {!cur ? (
          <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
            <div>{tr("No photos yet")}</div>
            {onAdd && <button type="button" className="gs-btn gs-btn--primary" onClick={onAdd}>{addWord}</button>}
          </div>
        ) : (
          <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
            <div role="listbox" aria-label={title} style={{ width: 170, overflow: "auto", borderInlineEnd: "1px solid var(--color-border)", padding: 6, display: "flex", flexDirection: "column", gap: 2 }}>
              {list.map((p, i) => (
                <button key={`${p.root}/${p.rel}`} type="button" role="option" aria-selected={i === at} className="gs-btn gs-btn--sm" onClick={() => setAt(i)}
                  style={{ textAlign: "start", background: i === at ? "var(--color-bg-subtle)" : "transparent", borderColor: i === at ? "var(--btn-primary-border)" : "transparent" }}>
                  {num(p.from)}–{num(p.to)} m{p.label ? ` · ${p.label}` : ""}
                </button>
              ))}
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", padding: "6px 10px", flexWrap: "wrap", fontSize: "var(--font-size-base)" }}>
                <button type="button" className="gs-btn gs-btn--sm" disabled={at <= 0} onClick={() => step(-1)}>{tr("Previous")}</button>
                <button type="button" className="gs-btn gs-btn--sm" disabled={at >= list.length - 1} onClick={() => step(1)}>{tr("Next")}</button>
                <span data-photo-caption="">{hole} · {num(cur.from)}–{num(cur.to)} m{cur.label ? ` · ${cur.label}` : ""} · {name} · {at + 1}/{list.length}</span>
                <span style={{ flex: 1 }} />
                <label data-photo-rows="" style={{ display: "flex", gap: 4, alignItems: "center" }}>{tr("Rows")}<NumberInput min={1} max={30} step={1} value={rows} onChange={setRows} disabled={!root} style={{ width: 48 }} />{/* TASKS.csv #5398 — it could not be emptied */}</label>
                <button type="button" className="gs-btn gs-btn--sm" onClick={turn} disabled={!root}>{tr("Rotate 90°")}</button>
                <button type="button" className="gs-btn gs-btn--sm" aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>{zoom ? tr("Fit") : tr("Zoom in")}</button>
                <button type="button" className="gs-btn gs-btn--sm" onClick={original} disabled={!open}>{tr("Open original")}</button>
              </div>
              <div style={{ flex: 1, overflow: zoom ? "auto" : "hidden", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg-subtle)", minHeight: 0 }}>
                {!root ? <div style={{ padding: 16 }}>{tr("Folder missing")}</div>
                  : !open ? <div style={{ padding: 16 }}>{tr("Folder closed")}</div>
                  : !pic ? <div style={{ padding: 16 }} role="status">{tr("Loading…")}</div>
                  : pic.error ? <div data-photo-missing="" style={{ padding: 16, maxWidth: 420, textAlign: "center" }} role="alert">{tr("Not shown: {reason}", { reason: pic.error })}<div style={{ marginTop: 6, fontFamily: "monospace", fontSize: "var(--font-size-sm)" }}>{cur.rel}</div></div>
                  : <div ref={frameRef} style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", maxWidth: zoom ? "none" : "100%", maxHeight: "100%" }} onPointerMove={move} onPointerLeave={() => setHover(null)} onClick={pickDepth}>
                    {hover && <div data-photo-cursor="" style={{ position: "absolute", top: `${(hover.row / rows) * 100}%`, height: `${100 / rows}%`, left: hover.x, width: 0, borderInlineStart: "1px solid var(--color-accent)", pointerEvents: "none" }}><span style={{ position: "absolute", top: 2, left: 4, background: "var(--color-bg)", padding: "0 4px", borderRadius: 3, fontSize: "var(--font-size-sm)", whiteSpace: "nowrap" }}>{rowsSet ? "" : "≈ "}{hover.depth} m</span></div>}
                    <img ref={imgRef} src={pic.url} alt={`${hole} ${num(cur.from)}–${num(cur.to)} m`} style={zoom ? { display: "block", maxWidth: "none" } : { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /></div>}
              </div>
            </div>
            <aside data-photo-panel="" aria-label={tr("Alpha / beta")} style={{ width: hasSpectra ? 370 : 210, overflow: "auto", borderInlineStart: "1px solid var(--color-border)" }}>{/* #5297 — the right-hand slot: tools of the photo plug in here */}
              <AlphaBetaPanel photo={cur} depth={depth} setDepth={setDepth} />
              {hasSpectra && <PhotoSpectrum spectra={project.spectra} holeId={hole} photo={cur} depth={depth} />}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
