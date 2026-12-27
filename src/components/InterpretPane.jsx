// TASKS.csv #1152 — interpretation lines drawn over a geophysics survey in the 3D view, kept as a map layer per survey.
// The pane chooses the layer, the survey and the line's attributes and lists the lines; the 3D view (ViewerModule)
// collects the clicks and passes them here. Lines are written with lib/interpretation.js.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTypedDraft } from "../modules/viewer/interpretLeave.js"; // TASKS.csv #5872
import { TaskPaneHeader } from "./Ribbon.jsx";
import { PenTool, Trash2, Pencil } from "./icons.js";
import { useStore } from "../lib/store.jsx";
import { surveyKey } from "../lib/geophysSurveys.js";
import { attitudeOf, attitudeAttrs, INTERPRETATION_TYPES, CONFIDENCE, NEW_LAYER, chooseLayerId, uniqueLayerName, typeLabel, isInterpretationLayer, interpretationLayer, addInterpretationLine, removeInterpretationLine, restoreInterpretationLine, lineLengthM, moveInterpretationVertex, insertInterpretationVertex, removeInterpretationVertex } from "../lib/interpretation.js";
import { useInterpretVertexEdit } from "./useInterpretVertexEdit.js"; // TASKS.csv #2767
import { setInterpretSnapExtras } from "../lib/viewer/interpretSnap.js"; // TASKS.csv #3044
import { terrainGroundAt } from "../lib/viewer/geomath.js";
import { collarGround } from "../lib/pitShell.js"; // TASKS.csv #2768
import { interpretationOnCollars } from "../lib/viewer/sceneBuilders.js";
import { mapGroundRows } from "../lib/mapGround.js"; // TASKS.csv #4236
import { activateOnKey } from "../lib/a11y.js";
import { smallSel } from "../lib/sidebarStyles.js";
import AdvancedFold from "./AdvancedFold.jsx";
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import { t as tr } from "../lib/i18n.js";
import { planElevation, planElevationText } from "../lib/drapeElevation.js"; // TASKS.csv #2269
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { lineLevel } from "../lib/interpretation.js"; // TASKS.csv #3972
import { piercePoints } from "../lib/levelPlan.js"; // TASKS.csv #3972 — the holes crossing the level

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
const row = { display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between", fontSize: "var(--font-size-sm)" };

// drawing: the 3D view's state { on, points: [{ x, y, z }], finishSeq }; onStart / onUndo / onCancel / onDone drive it.
// presetSurvey: the survey a Geophysics-tab button named (TASKS.csv #1152), or null.
export default function InterpretPane({ drawing, onStart, onUndo, onCancel, onDone, presetSurvey, onClose, onSnap = null, view = null, snapCtx = null, onLevel = null, sliceRL = null, onTyped = null }) { // view / snapCtx: #2767; onLevel / sliceRL: #3972
  const { mapLayers, addMapLayer, updateMapLayer, layers, rasters, terrain, collars, survey: holeSurvey, voxelModels, surfaceSamples, surfaceStructures } = useStore(); // surfaceStructures: #3044 // holeSurvey: the drillhole survey, not the geophysics one picked below
  // TASKS.csv #2269 — no terrain and no grid shown for the clicks to land on: they fall on the scene's origin plane, so the lines go at a
  // stated plan elevation instead (on a shown grid the clicks keep its elevation, as before)
  const plan = useMemo(() => (terrain || (rasters || []).some((r) => r.visible !== false) ? null : planElevation({ collars, survey: holeSurvey, voxelModels, surfaceSamples })), [terrain, rasters, collars, holeSurvey, voxelModels, surfaceSamples]);
  // TASKS.csv #1432 (review #1352) — the surveys that still have points: geophysSurveys keeps a cleared survey's settings (units, method),
  // so listing its keys offered 'synthetic_mag_TEST.csv' after Clear had removed all 441 of its points
  const surveys = useMemo(() => {
    const keys = new Set();
    (layers.geophys_pts || []).forEach((r) => keys.add(surveyKey(r)));
    return [...[...keys].sort(), ...(rasters || []).map((r) => r.name)];
  }, [layers.geophys_pts, rasters]);
  const mine = useMemo(() => mapLayers.filter(isInterpretationLayer), [mapLayers]);
  const [survey, setSurvey] = useState(presetSurvey || "");
  useEffect(() => { if (presetSurvey) setSurvey(presetSurvey); }, [presetSurvey]);
  const [layerPick, setLayerPick] = useState("");
  const layerId = chooseLayerId(layerPick, mine, survey);
  const layer = mine.find((l) => l.id === layerId) || null;
  const [newName, setNewName] = useState("");
  const [type, setType] = useState("fault");
  const [name, setName] = useState("");
  const [confidence, setConfidence] = useState("probable");
  const [noteText, setNoteText] = useState("");
  const [angle, setAngle] = useState(""), [direction, setDirection] = useState(""); // #1239
  const attitude = attitudeOf(type);
  const [msg, setMsg] = useState(null);
  useTypedDraft(name.trim() || noteText.trim() || (attitude && [angle, direction].some((v) => v != null && v !== "")) || (layerId === NEW_LAYER && newName.trim()), onTyped); // TASKS.csv #5872
  const pts = drawing.points, n = pts.length;
  // TASKS.csv #3972 — Draw on: the terrain (as before), a level (an RL typed here) or the 3D slice's plane (its level, followed as it moves). On a
  // level the clicks land on that horizontal plane (shown faintly), each vertex at that RL, and the line is drawn there, not draped.
  const [drawOn, setDrawOn] = useState("terrain");
  const [levelRl, setLevelRl] = useState(() => { const zs = (collars || []).map((c) => Number(c.elevation ?? c.z)).filter(Number.isFinite).sort((a, b) => a - b); return zs.length ? Math.round(zs[zs.length >> 1] / 10) * 10 - 100 : 0; });
  const level = drawOn === "level" && Number.isFinite(levelRl) ? levelRl : drawOn === "slice" && Number.isFinite(sliceRL) ? Math.round(sliceRL * 100) / 100 : null;
  useEffect(() => { onLevel?.(level); }, [level]); // onLevel: a new function each render
  useEffect(() => () => onLevel?.(null), []); // the pane closed: the 3D view draws on the ground again
  const lastSnap = n ? pts[n - 1].snap : null; // TASKS.csv #2630 — what the last click was tied to

  const finish = () => {
    if (n < 2) { setMsg(tr("A line needs at least two points.")); return; }
    const att = attitudeAttrs(type, angle, direction);
    if (att.error) { setMsg(tr("{angle} is 0 to 90 degrees and {direction} is 0 to 360.", { angle: tr(attitude[2]), direction: tr(attitude[3]) })); return; }
    const attrs = { name: name.trim(), type, survey, confidence, note: noteText.trim(), attitude: att };
    let target = layer, id = layerId;
    if (!target) {
      const fresh = interpretationLayer(newName.trim(), survey);
      target = { ...fresh, name: uniqueLayerName(fresh.name, mine) }; // TASKS.csv #1157
      id = addMapLayer(target); setLayerPick(id); setNewName("");
    }
    const next = addInterpretationLine(target, pts, attrs, { ...(plan ? { elevation: elevNow } : {}), ...(level != null ? { level } : {}) }); // elevNow: #2522 — the pane's Elev. box; level: #3972
    updateMapLayer(id, () => ({ ...next, id }));
    setName(""); setNoteText(""); setAngle(""); setDirection(""); setMsg(tr("Added \"{name}\" to \"{layer}\" ({m} m).", { name: next.features[next.features.length - 1].attributes.name, layer: next.name, m: Math.round(lineLengthM(pts)).toLocaleString() }));
    onDone();
  };
  // a double-click in the 3D view ends the line (ViewerModule bumps finishSeq)
  const seen = useRef(drawing.finishSeq);
  useEffect(() => { if (drawing.finishSeq !== seen.current) { seen.current = drawing.finishSeq; if (drawing.on) finish(); } });

  // TASKS.csv #2767 — Edit vertices: the line's index in the current layer while its vertices are being dragged in the 3D view
  const [editIdx, setEditIdx] = useState(null);
  useEffect(() => { setEditIdx(null); }, [layerId, drawing.on]);
  // TASKS.csv #2768 — with no terrain the layer is draped on the collars' ground unless it is set flat; the handles follow the same ground
  const groundRows = mapGroundRows(collars, surfaceSamples, terrain); // TASKS.csv #4236 — the samples' elevations join the collars
  const onCollars = interpretationOnCollars(layer || { interpretation: true }, terrain, groundRows);
  const collarG = useMemo(() => (onCollars ? collarGround(groundRows, holeSurvey) : null), [onCollars, groundRows, holeSurvey]); // survey: #3582
  const groundAt = useMemo(() => (terrain ? (x, y) => terrainGroundAt(terrain, x, y) : collarG), [terrain, collarG]);
  // TASKS.csv #3044 — a click also snaps to a vertex of a shown map layer or an outcrop station (lib/viewer/interpretSnap.js): each on the ground
  // its layer is drawn on (its own z, else the terrain / the collars' ground, else its Elev.)
  const snapExtras = useMemo(() => {
    const points = [], MAX = 200000, zAt = (x, y, z, flat) => { if (Number.isFinite(z)) return z; const g = groundAt ? groundAt(x, y) : NaN; return Number.isFinite(g) ? g : flat; };
    for (const l of mapLayers || []) {
      if (l.visible === false || points.length >= MAX) continue;
      for (const f of l.features || []) for (const part of f.parts || (f.geometry ? [f.geometry] : [])) for (const v of part || []) if (Array.isArray(v) && points.length < MAX) points.push({ x: v[0], y: v[1], z: zAt(v[0], v[1], l.drapeMode === "file" ? v[2] : NaN, l.elevation || 0), label: l.name, kind: "vertex" });
    }
    for (const st of surfaceStructures || []) if (st.visible !== false) for (const r of st.rows || []) if (Number.isFinite(r.x) && Number.isFinite(r.y) && points.length < MAX) points.push({ x: r.x, y: r.y, z: zAt(r.x, r.y, r.z, 0), label: r.station || st.name, kind: "station" });
    // #3972 — on a level: where each hole crosses it (as the Level plan's pierce points), tied to the hole and its depth
    if (level != null) for (const t of snapCtx?.()?.traces || []) {
      const wt = (t.pts || []).map((p, i) => ({ md: p.md, x: t.wx?.[i], y: t.wy?.[i], z: t.wz?.[i] })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z));
      for (const q of piercePoints(wt, level)) if (points.length < MAX) points.push({ x: q.x, y: q.y, z: level, label: `RL ${level}`, kind: "pierce", hole_id: t.hole_id, md: Math.round(q.md * 10) / 10 });
    }
    return { points };
  }, [mapLayers, surfaceStructures, groundAt, level]); // snapCtx reads the traces now
  useEffect(() => { setInterpretSnapExtras(snapExtras); return () => setInterpretSnapExtras(null); }, [snapExtras]);
  useInterpretVertexEdit({ view, layer: editIdx != null ? layer : null, index: editIdx, groundAt, snap: { on: drawing.snap !== false, ctx: snapCtx },
    onMove: (vi, xy, tie) => { if (layer) updateMapLayer(layer.id, (l) => ({ ...moveInterpretationVertex(l, editIdx, vi, xy, tie), id: layer.id })); },
    onInsert: (at, xy, tie) => { if (layer) updateMapLayer(layer.id, (l) => ({ ...insertInterpretationVertex(l, editIdx, at, xy, tie), id: layer.id })); }, // #2784
    onRemove: (vi) => { if (layer) updateMapLayer(layer.id, (l) => ({ ...removeInterpretationVertex(l, editIdx, vi), id: layer.id })); } });
  useEffect(() => { if (editIdx == null) return undefined; const k = (e) => { if (e.key !== "Escape" || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "")) return; e.stopImmediatePropagation(); setEditIdx(null); }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [editIdx]); // capture: Escape ends the edit, not the pane

  // TASKS.csv #2522 (review #2486) — the trash removed a line at one click with nothing to bring it back: the last removed line can be restored
  const [removed, setRemoved] = useState(null); // { layerId, index, feature }
  const remove = (i) => { if (!layer) return; setEditIdx(null); /* #2767 — the indices shift */ setRemoved({ layerId: layer.id, index: i, feature: layer.features[i] }); updateMapLayer(layer.id, () => ({ ...removeInterpretationLine(layer, i), id: layer.id })); };
  const restore = () => { if (!removed) return; const L = mine.find((l) => l.id === removed.layerId); if (L) updateMapLayer(L.id, () => ({ ...restoreInterpretationLine(L, removed.index, removed.feature), id: L.id })); setRemoved(null); };
  // #2522 — with no terrain the lines lie flat at one RL; the text sent the user to a card this tab does not have: the Elev. box is here too
  const [elev, setElev] = useState("");
  const elevNow = elev !== "" && Number.isFinite(Number(elev)) ? Number(elev) : Number.isFinite(layer?.elevation) ? layer.elevation : plan?.z;
  const setLayerElev = (v) => { setElev(v); if (layer && v !== "" && Number.isFinite(Number(v))) updateMapLayer(layer.id, (l) => ({ ...l, elevation: Number(v) })); };

  // TASKS.csv #5779 (Matt, 2026-12-26: "Build as drawn") — one screen: what the next line is, Draw a line (then Finish) as the one gold button, what is seldom
  // set in Fine-tune (what differs from the usual is said on its closed line), the layer's lines always in view
  const wide = { ...smallSel, width: "100%", boxSizing: "border-box", minHeight: 32 };
  const w = { name: tr("Name"), note: tr("Note"), snap: tr("Snap to holes and logged contacts"), on: tr("Draw on"), flat: tr("Flat at one RL instead"), rl: tr("Elev. (m RL)") }; // each name once
  const flatOffered = !!(plan && !terrain && layer && (collars || []).length >= 3);
  const changed = [name.trim() && w.name, noteText.trim() && w.note, onSnap && drawing.snap === false && w.snap, onLevel && drawOn !== "terrain" && w.on, flatOffered && layer.drapeMode === "flat" && w.flat].filter(Boolean);
  const angleBox = (label, value, max, set) => (
    <Field label={`${label} (°)`}>
      {/* TASKS.csv #4255 — the comma-aware box: '45,5' reads as 45.5 (they were plain text boxes, and Finish answered a range sentence that named neither) */}
      <NumberInput allowEmpty min={0} max={max} value={value !== "" && Number.isFinite(Number(value)) ? Number(value) : null} onChange={(v) => set(v == null ? "" : String(v))} aria-label={label} title={tr("{v} (optional)", { v: label })} wrapStyle={{ minWidth: 0 }} style={{ ...wide, minWidth: 0 }} />
    </Field>
  );
  const editing = editIdx != null ? layer?.features?.[editIdx] : null;
  const drawn = layer?.features || [];
  return (
    <>
      <TaskPaneHeader title={tr("Interpretation lines")} helpId="interpretation-lines" icon={PenTool} tone="analyse" onClose={onClose} />
      <div className="gs-steps" data-step-pane="interpret" data-column="" style={{ display: "flex", flexDirection: "column", gap: 9, marginBottom: 14 }}>
        {surveys.length > 0 && <Field label={tr("Survey")}>{/* TASKS.csv #2274 — no Survey row when the project has none */}
          <select value={survey} onChange={(e) => { setSurvey(e.target.value); setLayerPick(""); }} style={wide} aria-label={tr("Survey the lines are drawn on")}>
            <option value="">{tr("(none named)")}</option>
            {surveys.map((s) => <option key={s} value={s}>{s}</option>)}
          </select></Field>}
        <div style={pair}>
          <Field label={tr("Layer")}>
            <select value={layerId} onChange={(e) => setLayerPick(e.target.value)} style={wide} aria-label={tr("Interpretation layer")}>
              {mine.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.features.length})</option>)}
              <option value={NEW_LAYER}>{tr("New layer…")}</option>
            </select></Field>
          <Field label={tr("Line type")}>
            <select value={type} onChange={(e) => setType(e.target.value)} style={wide}>
              {INTERPRETATION_TYPES.map((t) => <option key={t.value} value={t.value}>{tr(t.label)}</option>)}
            </select></Field>
        </div>
        {layerId === NEW_LAYER && !drawing.on && <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={survey ? tr("Interpretation — {survey}", { survey }) : tr("Interpretation")} aria-label={tr("New layer name")} style={wide} />}
        <div role="group" aria-label={tr("Confidence")} style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Confidence")}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 3 }}>
            {CONFIDENCE.map((c) => <button key={c} data-btn-own="" type="button" className="gs-chip" aria-pressed={confidence === c} onClick={() => setConfidence(c)}>{tr(c)}</button>)}
          </div>
        </div>
        {attitude && <div style={pair}>{angleBox(tr(attitude[2]), angle, 90, setAngle)}{angleBox(tr(attitude[3]), direction, 360, setDirection)}</div>}
        {drawing.on && (
          <div role="status" style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "var(--font-size-sm)" }}>
            {n ? <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }} title={tr("{n} point(s), {m} m. Click to add; double-click or Finish to end.", { n, m: Math.round(lineLengthM(pts)).toLocaleString() })}>
              <span className="ge-stat">{tr("Points")} <b>{n}</b></span><span className="ge-stat"><b><bdi dir="ltr">{Math.round(lineLengthM(pts)).toLocaleString()} m</bdi></b></span></div>
              : tr("Click the first point of the line.") /* #2274 — the pane is also the mapping tab's */}
            {lastSnap && <div style={{ color: "var(--color-text-muted)" }}>{lastSnap.kind === "collar" ? tr("Snapped to the collar of {hole}.", { hole: lastSnap.hole_id }) : lastSnap.kind === "trace" ? tr("Snapped to {hole} at {md} m.", { hole: lastSnap.hole_id, md: lastSnap.md }) : !lastSnap.hole_id ? tr("Snapped to {label}.", { label: lastSnap.label }) /* TASKS.csv #4314 — a map vertex or a station: no hole, no depth (read "undefined at undefined m") */ : tr("Snapped to {hole} at {md} m ({label}).", { hole: lastSnap.hole_id, md: lastSnap.md, label: lastSnap.label })}</div>}{/* #2630 */}
          </div>
        )}
        {drawing.on && <div style={pair}>
          <button className="gs-btn" type="button" style={{ justifyContent: "center" }} onClick={onUndo} disabled={!n}>{tr("Undo point")}</button>
          <button className="gs-btn" type="button" style={{ justifyContent: "center" }} onClick={onCancel}>{tr("Cancel")}</button>
        </div>}
        {drawing.on
          ? <button type="button" className="gs-btn gs-btn--primary gs-btn--block" style={gold} onClick={finish} disabled={n < 2}>{tr("Finish")}</button>
          : <button type="button" className="gs-btn gs-btn--primary gs-btn--block" style={gold} onClick={onStart} disabled={drawOn === "slice" && level == null}>{tr("Draw a line")}</button> /* gs-primary-alt: Finish while a line is being drawn */}
        {plan && !onCollars && <div role="note" style={{ ...note, color: "var(--color-warn-text)" }}>{planElevationText(plan)}</div>}{/* #2269 */}
        <AdvancedFold data-fine-tune="interpret" style={{ marginBottom: 0 }} changes={changed} summary={changed.length ? tr("Fine-tune…") : tr("Fine-tune… (name, note, snapping, level)")}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Field label={w.name}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("optional")} aria-label={tr("Line name")} style={wide} /></Field>
            <Field label={w.note}><input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={tr("optional")} aria-label={tr("Line note")} style={wide} /></Field>
            {onSnap && <label style={tick} title={tr("A click near a collar, a logged boundary of a shown layer or a hole's trace snaps to it, and the line records the hole. In Top view only collars are taken: every contact of a vertical hole is under its collar.")} /* plan: #2972 */>{/* #2630 */}
              <input type="checkbox" checked={drawing.snap !== false} onChange={(e) => onSnap(e.target.checked)} />{w.snap}</label>}
            {onLevel && <Field label={w.on}>{/* TASKS.csv #3972 */}
              <select value={drawOn} onChange={(e) => setDrawOn(e.target.value)} disabled={drawing.on} style={wide}>
                <option value="terrain">{tr("The terrain")}</option>
                <option value="level">{tr("A level (RL)")}</option>
                <option value="slice">{tr("The 3D slice plane")}</option>
              </select></Field>}
            {onLevel && drawOn === "level" && <Field label={w.rl}><NumberInput value={levelRl} onChange={(v) => setLevelRl(Number.isFinite(v) ? v : levelRl)} disabled={drawing.on} aria-label={w.rl} style={{ width: 90 }} /></Field>}
            {onLevel && drawOn === "slice" && <div role="note" style={note}>{level == null ? tr("Turn on the 3D slice, Horizontal, to draw at its level.") : tr("RL {rl} m", { rl: level.toLocaleString() })}</div>}
            {plan && onCollars && <div role="note" style={note}>{tr("No terrain: the lines are draped on the ground between the collars (a surface through the collar elevations).")}</div>}{/* #2768 */}
            {flatOffered && <label style={tick}><input type="checkbox" checked={layer.drapeMode === "flat"} onChange={(e) => updateMapLayer(layer.id, (l) => ({ ...l, drapeMode: e.target.checked ? "flat" : "terrain" }))} />{w.flat}</label>}
            <div style={note}>{tr("Draw faults, contacts and lineaments over the map or a survey in the 3D view (Top view works best). Each set is a map layer: draped on the terrain, exported as Shapefile, GeoPackage, KML or DXF, and shown in the Layout legend.")}</div>
            {plan && !onCollars && <label style={tick} title={tr("The RL the lines of this layer are drawn at while there is no terrain to drape them on")}>{w.rl}<NumberInput allowEmpty value={elev !== "" ? elev : Number.isFinite(elevNow) ? Math.round(elevNow * 100) / 100 : null} onChange={(v) => setLayerElev(v == null ? "" : String(v))} aria-label={tr("Elevation of the interpretation lines (m RL)")} style={{ ...smallSel, width: 90 }} /></label>}{/* #2522 */}
          </div>
        </AdvancedFold>
        {editing && (
          <div style={{ border: "1px solid var(--color-accent)", borderRadius: 8, padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>{/* #2767 */}
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text)" }}>{tr("Editing \"{name}\": in the 3D view, drag a vertex (orange) to move it, a midpoint (small yellow) to add one, Alt+click a vertex to remove it.", { name: editing.attributes.name })}</div>
            <button className="gs-btn gs-btn--block" style={gold} type="button" onClick={() => setEditIdx(null)}>{tr("Done")}</button>
          </div>
        )}
        {msg && <div role="status" style={note}>{msg}</div>}
        {drawn.length > 0 && (
          <div>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Lines")} <b style={{ color: "var(--color-text)" }}>{drawn.length}</b></div>
            <div style={list}>
              {drawn.map((f, i) => (
                <div key={i} style={{ ...row, padding: "6px 9px", borderTop: i ? "1px solid var(--color-divider)" : undefined }}>
                  <span style={{ display: "inline-block", width: 10, height: 3, background: layer.categories.find((c) => c.value === f.attributes.type)?.color || "#888", flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={`${f.attributes.name} · ${typeLabel(f.attributes.type)} · ${f.attributes.confidence}${f.attributes.survey ? ` · ${f.attributes.survey}` : ""}${f.attributes.note ? `\n${f.attributes.note}` : ""}${f.attributes.ties ? `\n${tr("Tied to: {v}", { v: f.attributes.ties })}` : "" /* #2630 */}`}><bdi>{f.attributes.name}</bdi></span>
                  <span style={{ color: "var(--color-text-muted)", flexShrink: 0 }}><bdi dir="ltr">{f.attributes.length_m.toLocaleString()} m</bdi>{lineLevel(f) != null ? ` · ${tr("RL {rl} m", { rl: lineLevel(f).toLocaleString() })}` : ""}{/* #3972 */}</span>
                  {view && !drawing.on && <Pencil size={13} role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Edit the vertices of \"{name}\"", { name: f.attributes.name })} onClick={() => setEditIdx((v) => (v === i ? null : i))} style={{ cursor: "pointer", color: editIdx === i ? "var(--color-accent)" : "var(--color-text-secondary)", flexShrink: 0 }} />}{/* #2767 */}
                  <Trash2 size={13} role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Remove line \"{name}\"", { name: f.attributes.name })} onClick={() => remove(i)} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} />
                </div>
              ))}
            </div>
          </div>
        )}
        {removed && <button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} type="button" onClick={restore}>{tr("Restore \"{name}\"", { name: removed.feature?.attributes?.name || "" })}</button>}{/* #2522 — outside the list: it stays when the last line went */}
      </div>
    </>
  );
}
const pair = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 9 };
const gold = { justifyContent: "center", marginBottom: 0 };
const tick = { display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)" };
const list = { border: "1px solid var(--color-border)", borderRadius: 8, overflow: "hidden" };
