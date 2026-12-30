// TASKS.csv #5990 (Matt, 2026-12-28: "Test then build the surface") — "Along": what the search of the Grade shell and of Grade estimation follows. It opens on today's choice; a surface
// of the project can be picked, or one made through the ore and used or dropped. Loaded with those tools only. The rules: lib/alongSurface.js, lib/oreSurface.js.
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { t as tr } from "../lib/i18n.js";
import { surfaceOptionLabels } from "../lib/viewer/surfaceLabels.js";
import { alongChecks, alongGeometry, alongRecord, alongSurfaces, madeSurface } from "../lib/alongSurface.js";
import { ACROSS } from "../lib/surfaceFrame.js";
import { alongReachText } from "../lib/alongText.js";
import { ALONG_SEARCH } from "../lib/viewer/alongReach.js";
import { drawnCorners } from "../lib/bodyCorners.js";
import { usePreviewJob } from "../lib/usePreviewJob.js";

const MAKE = "make", TEAL = "#008a7a";
const kept = new Map(); // what each tool follows, per open project, for the session

// tool: "shell" | "estimation"; plain: the values that are not a surface; grade: where the ore starts; samples: async (signal) -> the placed composites (real metres) | null; samplesKey: tells
// other samples from these; el, unit: for the made surface's name; onAdd: adds a surface to the project -> its id; ctx: { structures, codeClasses, group, origin } (group: the 3D View's, for the preview)
export function useAlong({ tool, project, enabled = true, plain = [""], surfaces, grade, samples, samplesKey, searchM, el, unit, onAdd, ctx = {} }) {
  const at = `${project}|${tool}`, [, again] = useState(0), mem = kept.get(at) || { value: plain[0], acrossM: null };
  const put = (o) => { kept.set(at, { ...(kept.get(at) || mem), ...o }); again((n) => n + 1); };
  const list = useMemo(() => alongSurfaces(surfaces), [surfaces]), labels = useMemo(() => surfaceOptionLabels(list), [list]);
  const [made, setMade] = useState(null), [making, setMaking] = useState(false), [busy, setBusy] = useState(false), used = useRef(null); // used: the surface just added, until the project's list has it
  const value = mem.value, id = value.startsWith("surface:") ? value.slice(8) : null, listed = id ? list.find((s) => s.id === id) : null;
  if (listed && used.current?.id === id) used.current = null;
  const surface = listed || (id && used.current?.id === id ? used.current : null), gone = !!id && !surface, name = surface ? labels.get(id) ?? surface.name : null;
  const across = surface && mem.acrossM > 0 && searchM > 0 ? Math.max(1, searchM / mem.acrossM) : ACROSS;
  const geometry = useMemo(() => (surface ? alongGeometry(surface, searchM, mem.acrossM) : null), [surface, across]);
  const madeKey = JSON.stringify([samplesKey, grade]);
  useEffect(() => setMade(null), [madeKey]); // made from other samples, or another grade
  const make = async () => {
    setBusy(true); setMade(null);
    try {
      const pts = await samples(null);
      if (pts) { const { surfaceThroughOre } = await import("../lib/oreSurface.js"); setMade({ key: madeKey, ...surfaceThroughOre(pts, grade) }); }
    } finally { setBusy(false); }
  };
  const shown = made?.key === madeKey ? made : null, preview = shown?.vertices ? shown : null;
  const use = () => {
    const name = `Through the ore, ${el} ≥ ${grade} ${unit}`, vertices = Float64Array.from(preview.vertices), indices = Uint32Array.from(preview.indices); // English: project data
    const params = { tool: "surface through the ore", element: el, cutoff: grade, unit, holesInOre: preview.holes, missM: preview.missM.map((x) => +x.toFixed(2)), runM: +preview.runM.toFixed(2), generatedAt: new Date().toISOString() };
    const newId = onAdd({ name, positions: vertices, indices, params, type: "ore_surface", closure: "open", color: TEAL, opacity: 0.45 });
    used.current = { id: newId, name, vertices, indices, params }; setMade(null); setMaking(false); put({ value: `surface:${newId}` });
  };
  // what the surface is worth here: far ore, a bend the holes cannot show, the measured veins against it
  const job = usePreviewJob(geometry && Number.isFinite(grade) ? JSON.stringify([id, geometry.vertices.length, samplesKey, grade]) : null, null, async (_a, signal) => {
    const pts = await samples(signal); if (!pts || signal.aborted) return null;
    return { id, ...alongChecks({ ...geometry, across: ACROSS } /* never the typed reach: the search it suggests would then follow the search */, pts, grade, ctx) };
  }, { enabled: enabled && !!geometry });
  const checks = job.result?.id === id && geometry ? job.result : null;
  // the made surface and the ore runs it goes through, in the 3D View until it is used or dropped
  useEffect(() => {
    const g = ctx.group?.current; if (!g || !preview || !enabled) return undefined;
    const o = ctx.origin?.current || { x: 0, y: 0, z: 0 }, geo = new THREE.BufferGeometry(), at3 = (p) => new THREE.Vector3(...drawnCorners([p.x, p.y, p.z], o)), up = new THREE.Vector3(0, 1, 0);
    geo.setAttribute("position", new THREE.BufferAttribute(drawnCorners(preview.vertices, o), 3)); geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(preview.indices), 1)); geo.computeVertexNormals();
    geo.computeBoundingSphere(); const thick = geo.boundingSphere.radius / 110, rod = new THREE.CylinderGeometry(1, 1, 1, 10); // the ore runs: wide enough to see from where the whole surface is seen, never shorter than wide
    const mat = new THREE.MeshLambertMaterial({ color: TEAL, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), ink = new THREE.MeshLambertMaterial({ color: "#b4480f" }), runs = new THREE.InstancedMesh(rod, ink, preview.runs.length);
    preview.runs.forEach((r, i) => { const a = at3(r.a), b = at3(r.b), d = b.clone().sub(a), long = d.length(); runs.setMatrixAt(i, new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, long > 0 ? d.divideScalar(long) : up), new THREE.Vector3(thick, Math.max(long, 2 * thick), thick))); });
    const both = new THREE.Group(); both.name = "along-preview"; both.userData = { preview: true }; both.add(new THREE.Mesh(geo, mat), runs);
    both.traverse((c) => { c.raycast = () => {}; }); g.add(both);
    return () => { g.remove(both); geo.dispose(); rod.dispose(); runs.dispose(); mat.dispose(); ink.dispose(); };
  }, [preview, enabled]);
  return {
    value, making, canMake: Number.isFinite(grade), pending: making || !!preview /* a surface is being made: nothing is built until it is used or dropped */, set: (v) => { setMade(null); if (v === MAKE) { setMaking(true); return; } setMaking(false); put({ value: v }); }, geometry, options: list.map((s) => [`surface:${s.id}`, labels.get(s.id) ?? s.name]), surface, gone, name, on: !!surface, busy, make, preview, refused: shown && !shown.vertices ? shown : null, drop: () => { setMade(null); setMaking(false); }, use, checks,
    alongM: searchM, acrossM: searchM / across, typedAcrossM: mem.acrossM, setAcrossM: (v) => put({ acrossM: v > 0 ? v : null }),
    suggestedM: checks?.spacingM > 0 ? Math.round(ALONG_SEARCH * checks.spacingM) : null,
    run: () => (surface ? { surface: geometry, record: alongRecord({ ...surface, name }, searchM, across), made: madeSurface(surface, el, unit) } : null), // what a run takes
  };
}

const small = { fontSize: "var(--font-size-xs)", lineHeight: 1.45 }, muted = { ...small, color: "var(--color-text-muted)" }, amber = { ...small, color: "var(--color-warn-text)" };
const box = { width: "100%", minWidth: 0, boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, color: "var(--color-text)", fontSize: "var(--font-size-base)", minHeight: 34, padding: "6px 8px" };
const Curve = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 17c4-9 8-9 11-4s6 3 9-6" /><circle cx="5" cy="12.4" r="1.3" fill="currentColor" /><circle cx="12" cy="11.6" r="1.3" fill="currentColor" /><circle cx="18" cy="14" r="1.3" fill="currentColor" /></svg>;
const num = (v) => <bdi dir="ltr">{v}</bdi>;

export const warningText = (w) => (w.is === "far" ? tr("{p} % of the ore lies over {m} m from it.", w) : w.is === "second" ? tr("Maybe two lodes: {n} of {total} holes.", w) : w.is === "bends" ? tr("It bends faster than the holes can show.") : tr("Structures differ by over {d}°: {n} of {total}.", w));

// plain: [[value, name]] (the choices that are not a surface); from: what the made surface goes through, said beside its button; ore: the ore box, for a tool with no cut-off of its own; note: under the plain choice
export function AlongField({ along: a, plain, from = null, ore = null, note = null, disabled = false }) {
  const offer = !a.preview && (a.making || (!a.options.length && !a.on && !a.gone)), asks = !!ore && a.making;
  return <div style={{ display: "flex", flexDirection: "column", gap: 6 }} data-along={a.value}>
    <label title={tr("The direction the search follows. A surface bends it with the lode")} style={{ display: "flex", flexDirection: "column", gap: 2, ...muted, minWidth: 0 }}>{tr("Along")}
      <select value={a.pending ? MAKE : a.value} disabled={disabled} onChange={(e) => a.set(e.target.value)} style={box} aria-label={tr("Along")}>
        {plain.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        {a.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        {a.gone && <option value={a.value}>{tr("(removed)")}</option>}
        {(!offer || a.pending) && <option value={MAKE}>{tr("Make a surface…")}</option>}
      </select></label>
    {note}
    {offer && (asks ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 138px) minmax(0, 1fr)", gap: 8, alignItems: "end" }}>{ore}<button type="button" className="gs-btn gs-btn--block" style={{ justifyContent: "center", margin: 0, minHeight: 34 }} disabled={a.busy || disabled || !a.canMake} onClick={a.make}><Curve /> {tr("Make it")}</button></div> : <>
      <button type="button" className="gs-btn gs-btn--block" style={{ justifyContent: "center", margin: 0 }} disabled={a.busy || disabled} onClick={ore ? () => a.set(MAKE) : a.make}><Curve /> {tr("Make a surface")}</button>
      {from && <div style={muted}>{from}</div>}
    </>)}
    {a.refused && <div role="status" style={{ ...amber, display: "flex", gap: 7, border: "1px solid var(--color-border)", borderRadius: 8, padding: "7px 9px" }}><b aria-hidden="true">!</b><span>{a.refused.why === "line" ? tr("These holes lie on one line: they cannot show a surface.") : tr("Needs 5 holes in ore: here {n}. Try a lower cut-off.", { n: a.refused.holes })}</span></div>}
    {a.preview && <div data-along-preview="" style={{ display: "flex", flexDirection: "column", gap: 8, border: "1px solid var(--color-accent)", borderRadius: 10, padding: "9px 10px", background: "var(--color-bg)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: "var(--font-size-base)", fontWeight: 700, color: "var(--color-text)" }}><i aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: TEAL, opacity: 0.6 }} />{tr("Through the ore")}</div>
      <div style={{ display: "grid", gap: 3 }}>{[[tr("Holes in ore"), a.preview.holes.toLocaleString()], [tr("Typical miss"), `${a.preview.missM[0].toFixed(1)} m`, tr("How far each hole's ore lies from what its neighbours say")]].map(([k, v, why]) => <div key={k} title={why} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}><span>{k}</span><b style={{ color: "var(--color-text)" }}>{num(v)}</b></div>)}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button type="button" className="gs-btn gs-btn--block" style={{ justifyContent: "center", margin: 0 }} onClick={a.drop}>{tr("Drop")}</button>
        <button type="button" className="gs-btn gs-btn--primary gs-btn--block" style={{ justifyContent: "center", margin: 0 }} onClick={a.use}>{tr("Use it")}</button>
      </div>
    </div>}
    {a.gone && <div role="status" style={amber}>{tr("That surface is gone. Choose again.")}</div>}
    {a.checks?.warnings.map((w) => <div key={w.is} role="status" data-along-warning={w.is} style={amber}>{warningText(w)}</div>)}
  </div>;
}
export const AlongReachText = ({ along: a }) => (a.on && a.alongM > 0 ? <div style={muted}>{alongReachText(a.alongM, a.acrossM)}</div> : null);
