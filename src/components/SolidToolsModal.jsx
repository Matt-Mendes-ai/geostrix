// TASKS.csv #1950 / #1951 (Vulcan workflow review) — CLIP a closed solid by a surface (the terrain, a contact, a fault, any
// generated surface) keeping one side, and COMBINE two closed solids (intersection, union, difference). Maths in
// lib/solidBoolean.js; the result is a new generated surface with its volume, its closure stated honestly (open only where the
// cut could not be closed, see the lib's header), never a change to the inputs.
// TASKS.csv #5358 — an open excavation surface MERGED with the ground into one new ground surface (lib/mergeGround.js).
// TASKS.csv #5359 — TRIM a surface or solid at a distance in plan from the holes shown, or from a line (lib/trimByDistance.js).
// TASKS.csv #4073, #5779 — one screen on the shared StepDialog: the tool (the one the data allows chosen), its choices (pre-filled), then what was added, its
// volume and pieces as chips; the window stays ready for the next tool. The explanations are in the Help card.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t as tr, fmtNum } from "../lib/i18n.js";
import { clipSolidBySurface, solidBoolean, terrainPatchMesh, meanNormalZ, meshBounds } from "../lib/solidBoolean.js";
import { isMeshClosed } from "../lib/meshQuery.js";
import { resultClosure, surfaceClosure } from "../lib/solidChoices.js"; // TASKS.csv #5336
import StepDialog, { stepDialogStyles } from "./StepDialog.jsx"; // TASKS.csv #4073
import { Field, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import { fig, mapUnit } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { volumeWithheld, inheritWithheld } from "../lib/paneSteps.js"; // TASKS.csv #5720
import { withoutVolume, savedSolid /* TASKS.csv #5889 */ } from "../lib/solidCrossing.js";
import { typicalSpacing } from "../lib/trimByDistance.js"; // TASKS.csv #5359
import { runSolidToolAsync } from "../lib/solidToolsClient.js"; // TASKS.csv #5358, #5359 — in a worker
import NumberInput from "./NumberInput.jsx";

const { note, warn } = stepDialogStyles;
const big = (v) => Math.round(v).toLocaleString();

// the other solids of Combine, each saying what it is (#5336)
export const OtherSolidOptions = ({ solids, meshOf }) => solids.map((s) => {
  const c = surfaceClosure(s, meshOf);
  return <option key={s.id} value={s.id}>{s.name}{c === "closed" ? "" : c === "artificial" ? ` (${tr("closed artificially")})` : tr(" (not closed)")}</option>;
});

// solid: { id, name }; surfaces: every generated surface; meshOf(id) -> { positions, indices } in world E, N, Z or null;
// groundAt(x, y) -> elevation or NaN (null without a terrain); onAdd(spec) -> id (the same spec addUndrilledSolid takes)
// TASKS.csv #5359 — what a distance can be measured from: the holes shown (their traces), each boundary, each Maps line layer -> [{ id, name, lines() }]
export function trimSources({ traces = [], shown = {}, boundaries = [], mapLayers = [] }) {
  const out = [], holes = traces.filter((t) => shown[t.hole_id] !== false && t.wx?.length);
  if (holes.length) out.push({ id: "holes", name: tr("Holes"), holes: holes.length, lines: () => holes.map((t) => t.wx.map((x, i) => [x, t.wy[i]])) });
  for (const b of boundaries) {
    const lines = () => (b.polylines || []).map((l, i) => { const p = l.map((q) => [q.x, q.y]); return p.length > 2 && (Array.isArray(b.closedFlags) ? !!b.closedFlags[i] : true) ? [...p, p[0]] : p; });
    if (b.polylines?.some((l) => l.length)) out.push({ id: `b:${b.id}`, name: b.name, lines });
  }
  for (const l of mapLayers) if (l.geomType === "polyline" && l.features?.length) out.push({ id: `m:${l.id}`, name: l.name, lines: () => l.features.flatMap((f) => f.parts || []) });
  return out;
}

export default function SolidToolsModal({ solid, surfaces = [], meshOf, groundAt = null, hasTerrain = false, terrain = null, traces = [], shownHoles = {}, boundaries = [], mapLayers = [], onAdd, onHideTerrain, onClose }) {
  const sources = useMemo(() => trimSources({ traces, shown: shownHoles, boundaries, mapLayers }), [traces, shownHoles, boundaries, mapLayers]);
  const [nearId, setNearId] = useState(() => sources[0]?.id || "");
  const [within, setWithin] = useState(true);
  const [distance, setDistance] = useState(() => typicalSpacing(traces.filter((t) => shownHoles[t.hole_id] !== false && t.wx?.length).map((t) => [t.wx[0], t.wy[0]])) || 50);
  const others = useMemo(() => surfaces.filter((s) => s.id !== solid.id), [surfaces, solid.id]);
  const [cutterId, setCutterId] = useState(solid.withId || (hasTerrain ? "terrain" : others[0]?.id || "")); // withId (#5689): the second of two surfaces picked together
  const [keep, setKeep] = useState("positive");
  const [otherId, setOtherId] = useState(() => solid.withId || others.find((s) => surfaceClosure(s, meshOf) !== "open")?.id || "");
  const [op, setOp] = useState("intersection");
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null); // why nothing was added (said under the choices)
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null); // { name, volumeM3, closed, boundaryEdges, components, notes }
  const me = useMemo(() => meshOf(solid.id), [meshOf, solid.id]);
  const meClosed = useMemo(() => (me ? isMeshClosed(me.positions, me.indices) : null), [me]);
  const canCombine = !(meClosed && !meClosed.closed) && others.some((s) => surfaceClosure(s, meshOf) !== "open");
  const [tool, setTool] = useState(() => (hasTerrain || others.length ? "clip" : canCombine ? "combine" : sources.length ? "trim" : "clip")); // #4073 — pre-filled: what the data allows
  const [fill, setFill] = useState(false);
  const [cutToo, setCutToo] = useState(false);
  const canMerge = !!(terrain?.bbox && groundAt && meClosed && !meClosed.closed); // an excavation is an open surface
  const units = others.filter((s) => s.type !== "merged_ground" && surfaceClosure(s, meshOf) !== "open"); // #5358 — what the excavation can take from
  const cutterMesh = useMemo(() => {
    if (cutterId === "terrain") { if (!groundAt || !me) return null; return terrainPatchMesh(groundAt, meshBounds(me.positions, 0.05 * Math.max(1, Math.hypot(meshBounds(me.positions).x1 - meshBounds(me.positions).x0, meshBounds(me.positions).y1 - meshBounds(me.positions).y0)))); }
    return cutterId ? meshOf(cutterId) : null;
  }, [cutterId, groundAt, me, meshOf]);
  const cutterName = cutterId === "terrain" ? tr("the terrain") : others.find((s) => s.id === cutterId)?.name || "";
  const faces = cutterMesh ? meanNormalZ(cutterMesh.positions, cutterMesh.indices) : 0; // +1: its positive side is above
  const sideLabel = (side) => (faces === 0 ? (side === "positive" ? tr("the side the surface faces") : tr("the other side")) : (side === "positive") === (faces > 0) ? tr("above it") : tr("below it"));
  // the same side before the surface's name, in the new solid's name and the messages: "above Fault A", not "above it Fault A"; the select keeps "keep above it" (TASKS.csv #4073, side 2)
  const sideOf = (side) => (faces === 0 ? (side === "positive" ? tr("in front of") : tr("behind")) : (side === "positive") === (faces > 0) ? tr("above") : tr("below"));
  const taken = new Set(surfaces.map((s) => s.name));
  const unique = (base) => { let name = base; for (let k = 2; taken.has(name); k++) name = `${base} (${k})`; return name; };
  // TASKS.csv #5720 — a solid made from one whose volume is withheld gets none either: not on its record, not in Result. from: the solids it is made of
  const add = (from, made) => {
    const no = inheritWithheld(...from), spec = savedSolid(made);
    onAdd(no.volumeWithheld ? { ...spec, volumeM3: null, params: { ...withoutVolume(spec.params), ...no } } : spec);
    return no.volumeWithheld ? { withheld: true } : {};
  };
  const finish = (r, name, notes, no) => { setDone({ name, volumeM3: r.volumeM3, ...no, closed: r.closed, boundaryEdges: r.boundaryEdges, components: r.components, notes: notes.filter(Boolean) }); };
  const runClip = () => {
    if (!me || !cutterMesh) return;
    setBusy("clip"); setMsg(null); setError(null); setDone(null);
    setTimeout(() => {
      try {
        const r = clipSolidBySurface(me, cutterMesh, { keep });
        if (!r.ok) { if (r.reason === "no-overlap") setMsg(tr("\"{s}\" does not reach \"{c}\": nothing to cut.", { s: solid.name, c: cutterName })); else setError(tr("The clip failed: {v}", { v: r.reason })); return; }
        if (r.empty) { setMsg(tr("Nothing of \"{s}\" lies {side} \"{c}\".", { s: solid.name, side: sideOf(keep), c: cutterName })); return; }
        if (r.unchanged) { setMsg(tr("\"{s}\" is all {side} \"{c}\": nothing to cut.", { s: solid.name, side: sideOf(keep), c: cutterName })); return; }
        const name = unique(tr("{s} {side} {c}", { s: solid.name, side: sideOf(keep), c: cutterName }));
        const no = add([solid], { name, positions: r.positions, indices: r.indices, volumeM3: r.volumeM3, type: "clipped_solid", closure: resultClosure(r.closed, solid), color: "#7c4dff", tag: "clipped",
          tip: tr("{s} clipped {side} {c}", { s: solid.name, side: sideOf(keep), c: cutterName }),
          params: { tool: "solid clipped by a surface (exact cut at the crossings; the surface inside the solid is the cap)", source: solid.name, sourceId: solid.id, cutter: cutterName, cutterId, keep: sideLabel(keep), volumeM3: Math.round(r.volumeM3), closed: r.closed, seamOpenEdges: r.boundaryEdges, components: r.components, capTriangles: r.capTriangles, unresolvedEdges: r.unresolvedEdges, generatedAt: new Date().toISOString() } });
        finish(r, name, [r.unresolvedEdges && tr("Approximate cut at {n} edge(s) beyond the surface.", { n: r.unresolvedEdges }),
          cutterId === "terrain" && cutterMesh.missing && tr("No terrain at {n} of {m} points: not cut there.", { n: cutterMesh.missing, m: cutterMesh.sampled })], no);
      } catch (e) { setError(tr("The clip failed: {v}", { v: e.message || e })); }
      finally { setBusy(null); }
    }, 30);
  };
  const nothingLeft = () => tr("Nothing left.");
  const other = others.find((s) => s.id === otherId) || null;
  const runBoolean = () => {
    if (!me || !other) return;
    const om = meshOf(other.id); if (!om) return;
    setBusy("bool"); setMsg(null); setError(null); setDone(null);
    setTimeout(() => {
      try {
        const r = solidBoolean(me, om, op);
        if (!r.ok) { setError(r.reason === "cutter-not-closed" ? tr("Both solids must be closed ({n} open edges). Try Solid blocks from surfaces.", { n: r.closure?.boundaryEdges ?? "?" }) : tr("The operation failed: {v}", { v: r.reason })); return; }
        if (r.empty) { setMsg(op === "difference" ? nothingLeft() /* #5889 */ : tr("\"{a}\" and \"{b}\" share no volume.", { a: solid.name, b: other.name })); return; }
        const opText = { intersection: tr("∩"), union: tr("∪"), difference: tr("−") }[op];
        const name = unique(`${solid.name} ${opText} ${other.name}`);
        const no = add([solid, other], { name, positions: r.positions, indices: r.indices, volumeM3: r.volumeM3, type: "boolean_solid", closure: resultClosure(r.closed, solid, others.find((s) => s.id === otherId)), color: "#00897b", tag: "boolean",
          tip: tr("{op} of {a} and {b}", { op: { intersection: tr("Intersection"), union: tr("Union"), difference: tr("Difference") }[op], a: solid.name, b: other.name }),
          params: { tool: "boolean of two solids (each cut exactly at its crossings with the other)", operation: op, a: solid.name, aId: solid.id, b: other.name, bId: other.id, volumeM3: Math.round(r.volumeM3), closed: r.closed, seamOpenEdges: r.boundaryEdges, components: r.components, reason: r.reason || null, generatedAt: new Date().toISOString() } });
        finish(r, name, [r.reason === "apart" && tr("The two solids do not touch.")], no);
      } catch (e) { setError(tr("The operation failed: {v}", { v: e.message || e })); }
      finally { setBusy(null); }
    }, 30);
  };
  const near = sources.find((s) => s.id === nearId) || sources[0] || null;
  const job = useRef(null); // the running trim or merge
  useEffect(() => () => job.current?.cancel(), []); // closing the dialog stops it
  const nothingCut = () => tr("Nothing cut.");
  const words = { near: tr("Near"), distance: tr("Distance in plan"), keep: tr("Keep"), within: tr("within"), beyond: tr("beyond") };
  const run = async (kind, spec, then) => {
    setBusy(kind); setMsg(null); setError(null); setDone(null);
    try {
      job.current = runSolidToolAsync({ kind, mesh: { positions: me.positions, indices: me.indices }, ...spec });
      const r = await job.current.promise;
      if (!r.cancelled) then(r);
    } catch (e) { setError(tr("The operation failed: {v}", { v: e.message || e })); }
    finally { job.current = null; setBusy(null); }
  };
  const runMerge = () => {
    if (!me || !canMerge) return;
    const meshes = cutToo ? units.map((u) => { const m = meshOf(u.id); return m && { id: u.id, positions: m.positions, indices: m.indices }; }).filter(Boolean) : [];
    run("merge", { terrain, fill, units: meshes }, (r) => {
      if (!r.ok || r.unchanged) { setMsg(nothingCut()); return; }
      const name = unique(tr("Ground with {s}", { s: solid.name }));
      const hide = terrain.visible !== false; // the two grounds drawn together stripe
      onAdd({ name, positions: r.positions, indices: r.indices, volumeM3: null, type: "merged_ground", closure: "open", color: "#8d6e63", tag: "ground", tip: name,
        params: { tool: "ground merge", source: solid.name, sourceId: solid.id, fill, cutM3: Math.round(r.cutM3), fillM3: Math.round(r.fillM3), rimGapM: Math.round(r.gapM), outsideTerrainShare: Math.round(r.offShare * 1000) / 1000, wholeTerrain: r.whole, spacing: r.spacing, ...(hide ? { hidTerrain: true } : {}) } });
      if (hide) onHideTerrain?.();
      // #5358 — a cut copy of each unit the excavation takes from, added in the same step (one undo), with its removed volume
      const removed = (r.units || []).map((u) => {
        const unit = units.find((s) => s.id === u.id);
        if (u.failed) return { label: unit.name, value: tr("failed"), level: "some" };
        if (!u.empty) {
          const cutName = unique(tr("{s} below {c}", { s: unit.name, c: name }));
          add([unit], { name: cutName, positions: u.positions, indices: u.indices, volumeM3: u.volumeM3, type: "clipped_solid", closure: resultClosure(u.closed, unit), color: "#7c4dff", tag: "clipped", tip: cutName,
            params: { tool: "cut by ground merge", source: unit.name, sourceId: unit.id, cutter: name, ...(u.removedM3 == null ? {} : { removedM3: Math.round(u.removedM3) }), volumeM3: Math.round(u.volumeM3), closed: u.closed } });
        }
        return { label: unit.name, value: volumeWithheld(unit) || u.removedM3 == null /* #5889: worked out from an open cut */ ? tr("Withheld") : `−${fig(big(u.removedM3))} m³` };
      });
      // one short line: the gap at the rim, the share off the terrain, the ground kept near the pit only
      const line = [r.gapM >= 1 && tr("Gap {v}", { v: `${Math.round(r.gapM).toLocaleString()} ${mapUnit()}`.trim() + ` (${Math.round((100 * r.gapM) / r.rimM)}%)` }),
        r.offShare >= 0.005 && tr("Off terrain {v}%", { v: Math.round(100 * r.offShare) }), !r.whole && tr("Near pit only"), hide && tr("Old terrain hidden")].filter(Boolean).join(" · ");
      setDone({ name, volumeM3: null, closed: null, cutM3: r.cutM3, fillM3: fill ? r.fillM3 : null, removed, notes: [line].filter(Boolean) });
    });
  };
  const runTrim = () => {
    if (!me || !near || !(distance > 0)) return;
    run("trim", { lines: near.lines(), distance, keep: within ? "within" : "beyond" }, (r) => {
      if (!r.ok) throw new Error(r.reason);
      if (r.empty) { setMsg(nothingLeft()); return; }
      if (r.unchanged) { setMsg(nothingCut()); return; }
      const d = `${distance} ${mapUnit()}`.trim(), c = near.id === "holes" ? tr("holes") : near.name;
      const name = unique(`${solid.name} ${within ? words.within : words.beyond} ${d} · ${c}`);
      const volumeM3 = r.solid ? r.volumeM3 : null;
      const no = add([solid], { name, positions: r.positions, indices: r.indices, volumeM3, type: "trimmed_surface", closure: r.solid ? resultClosure(r.closed, solid) : "open", color: "#7c4dff", tag: "trimmed", tip: name,
        params: { tool: "distance trim", source: solid.name, sourceId: solid.id, sourceType: solid.type /* #5498 */, near: near.id === "holes" ? `${near.holes} holes` : near.name, distance, keep: within ? "within" : "beyond", volumeM3: r.solid ? Math.round(r.volumeM3) : undefined, closed: r.solid ? r.closed : false } });
      setDone({ name, volumeM3, ...no, closed: r.solid ? r.closed : null, notes: [[near.holes && tr("{n} holes", { n: near.holes.toLocaleString() }), r.approximate && tr("Approximate edge")].filter(Boolean).join(" · ")].filter(Boolean) });
    });
  };
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
      <div style={note}><b>{tr("Clip")}</b> {tr("Keep the part of the solid on one side of a surface: a body cut at the ground, or ore trimmed at a fault. The surface inside the solid becomes the cap.")}</div>
      <div style={note}><b>{tr("Combine")}</b> {tr("Intersection (ore inside a stope shape), union (two lenses as one domain) or difference (a vein minus a dyke), each as a new solid with its volume. Both must be closed.")}</div>
      <div style={note}><b>{tr("Trim by distance")}</b> {tr("Within or beyond a plan distance, which on steep bodies is not the true one.")}</div>
      <div style={note}><b>{tr("Merge ground")}</b> {tr("The terrain lowered to the excavation. 'Fill too' raises it. 'Cut units' copies solids below it.")}</div>
      <div style={note}><b>{tr("Closed")}</b> {tr("A result is open only where the cut could not be closed, as when the surface ends inside the solid.")}</div>
      <div style={note}>{tr("The result is a new surface in 3D Modelling › Model; the inputs are not changed. A grade-tonnage inside it (Block models › Grade-tonnage) needs it closed.")}</div>
    </details>
  );
  const clip = tool === "clip", trim = tool === "trim", merge = tool === "merge";
  const edit = (set) => (v) => { set(v); setMsg(null); setError(null); setDone(null); }; // another choice: what the last run said goes
  const box = { boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" }, tick = { display: "flex", gap: 7, alignItems: "center" };
  const setup = clip ? <>
    <Field label={tr("Surface to clip by")}><select value={cutterId} onChange={(e) => edit(setCutterId)(e.target.value)} style={{ ...box, width: 260 }} aria-label={tr("Surface to clip by")}>
      {hasTerrain && <option value="terrain">{tr("the terrain")}</option>}
      {others.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      {!hasTerrain && !others.length && <option value="">{tr("— no other surface —")}</option>}
    </select></Field>
    <Segmented label={tr("Side to keep")} value={keep} onChange={edit(setKeep)} options={["positive", "negative"].map((side) => [side, sideLabel(side)])} />
  </> : trim ? <>
    <Field label={words.near}><select value={near?.id || ""} onChange={(e) => edit(setNearId)(e.target.value)} style={{ ...box, width: 220 }} aria-label={words.near}>
      {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select></Field>
    <Field label={`${words.distance} (${mapUnit()})`}><NumberInput value={distance} min={0} onChange={edit(setDistance)} style={{ ...box, width: 110 }} aria-label={words.distance} /></Field>
    <Segmented label={words.keep} value={within ? "within" : "beyond"} onChange={edit((v) => setWithin(v === "within"))} options={[["within", words.within], ["beyond", words.beyond]]} />
  </> : merge ? <>
    <label style={tick}><input type="checkbox" checked={fill} onChange={(e) => edit(setFill)(e.target.checked)} />{tr("Fill too")}</label>
    {units.length > 0 && <label style={tick}><input type="checkbox" checked={cutToo} onChange={(e) => edit(setCutToo)(e.target.checked)} />{tr("Cut units")}</label>}
  </> : <>
    <Segmented label={tr("Operation")} value={op} onChange={edit(setOp)} options={[["intersection", tr("Intersection"), tr("intersection (common volume)")], ["union", tr("Union")], ["difference", tr("Difference"), tr("difference (this minus the other)")]]} />
    <Field label={tr("The other solid")}><select value={otherId} onChange={(e) => edit(setOtherId)(e.target.value)} style={{ ...box, width: 300, maxWidth: "80vw" }} aria-label={tr("The other solid")}>
      {!others.length && <option value="">{tr("— no other surface —")}</option>}
      <OtherSolidOptions solids={others} meshOf={meshOf} />
    </select></Field>
  </>;
  const stat = (name, value, amber = false) => <span className="ge-stat" style={amber ? { background: "var(--color-warn-bg)", borderColor: "var(--color-warn-border)", color: "var(--color-warn-text)" } : undefined}>{name} <b><bdi>{value}</bdi></b></span>;
  const m3 = (v) => `${fig(big(v))} m³`;
  const result = done && (
    <div data-solid-result="" role="status" style={{ borderTop: "1px solid var(--color-border-subtle)", paddingTop: 11, display: "flex", flexDirection: "column", gap: 9 }}>
      <div style={{ fontWeight: 600 }}>{tr("Added \"{name}\".", { name: done.name })}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 7, fontSize: "var(--font-size-sm)" }}>
        {done.cutM3 != null && stat(tr("Cut volume"), m3(done.cutM3))}{done.fillM3 != null && stat(tr("Fill volume"), m3(done.fillM3))}
        {done.volumeM3 != null && <>
          {stat(tr("Volume"), done.withheld || !done.closed /* Matt, 2026-12-27: an open result shows none, as its record has none (#5889) */ ? tr("Withheld") : m3(done.volumeM3))}
          {done.closed ? stat(tr("Closed"), tr("yes")) : stat(tr("Open edges"), fmtNum(done.boundaryEdges), true)}
        </>}
        {done.components > 1 && stat(tr("Bodies"), fmtNum(done.components))}
        {(done.removed || []).map((r, i) => <React.Fragment key={i}>{stat(r.label, r.value, r.level === "some")}</React.Fragment>)}
      </div>
      {done.notes.map((n) => <div key={n} style={warn}>{n}</div>)}
    </div>
  );
  const ready = merge ? !!me && canMerge : trim ? !!me && !!near && distance > 0 : clip ? !!me && !!cutterMesh : !!me && !!other && !(meClosed && !meClosed.closed);
  const stops = busy === "trim" || busy === "merge", working = busy === "bool" ? tr("Combining…") : tr("Cutting…");
  // TASKS.csv #5779 (group 16, Matt's yes of 2026-12-27) — one screen
  const render = () => (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 11 }}>
      <fieldset disabled={!!busy} style={{ border: "none", padding: 0, margin: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 11 }}>
        <Segmented label={tr("Tool")} value={tool} onChange={edit(setTool)} options={[
          ["clip", tr("Clip"), tr("Keep one side of a surface."), !hasTerrain && !others.length], ["combine", tr("Combine"), tr("Intersection, union or difference."), !canCombine],
          ["trim", tr("Trim"), tr("Trim by distance"), !sources.length], ...(canMerge ? [["merge", tr("Merge ground")]] : [])]} />
        {!me && <div style={warn}>{tr("This surface's mesh is not in the view.")}</div>}
        {meClosed && !meClosed.closed && <div style={warn}>{tr("\"{name}\" is open ({n} edges): clip only, volume unreliable.", { name: solid.name, n: meClosed.boundaryEdges })}</div>}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>{setup}</div>
      </fieldset>
      {clip && cutterId === "terrain" && cutterMesh && <div style={note}>{tr("Terrain sampled on {n} points.", { n: cutterMesh.sampled.toLocaleString() })}</div>}
      {stops && <div role="status" style={note}>{working}</div>}
      {msg && <div role="status" style={warn}>{msg}</div>}
      {result}
    </div>
  );
  const primary = stops ? { label: tr("Cancel"), onClick: () => job.current?.cancel() }
    : { label: busy ? working : merge ? tr("Merge") : trim ? tr("Trim") : clip ? tr("Clip") : tr("Combine"), onClick: merge ? runMerge : trim ? runTrim : clip ? runClip : runBoolean, disabled: !ready || !!busy };
  const heading = tr("Solid tools: {name}", { name: solid.name }); // the dialog's name (a title= attribute would read as a tooltip to scripts/word-count.mjs)
  return <StepDialog title={heading} onClose={onClose} steps={[{ key: "solid", label: heading, bodyStyle: { minHeight: 0 }, primary, render }]} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={help} error={error} width="min(760px, 95vw)" />;
}
