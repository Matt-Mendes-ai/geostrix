// TASKS.csv #1136 — moved out of ViewerModule (loaded on first use, not at startup)
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom"; // #1538
import { X } from "./icons.js";
import { activateOnKey } from "../lib/a11y.js";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #5298 — a plane is saved in the outcrop sets
import { measurePlane, planeStructureRow, planeSetChange } from "../lib/cloudPlane.js"; // TASKS.csv #5298
import { measureTool } from "../lib/viewer/measureSnap.js";
import { cloudPointOf, planeMarkers } from "../lib/viewer/planeTool.js"; // TASKS.csv #5298 — on the 3D view while the card is open
import { mapUnitMetres } from "../lib/metreUnits.js"; // TASKS.csv #5334


// TASKS.csv #121 — measurement tool math. segmentStats mirrors buildSectionPayload's own azimuth
// formula exactly (Math.atan2(dx, dy), dx=east diff/dy=north diff, 0=N/90=E/clockwise) so a bearing
// read off a measurement matches the convention a drawn cross-section already uses elsewhere in this
// same file — one bearing convention across the whole app, not two that could disagree.
function segmentStats(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const horiz = Math.hypot(dx, dy);
  const dist3d = Math.hypot(dx, dy, dz);
  const azimuth = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  return { dist3d, horiz, vert: dz, azimuth };
}
// Plan-view (horizontal, x/y — elevation ignored) polygon area via the shoelace formula. Matches how
// a claim/target-spacing area is actually used in practice (a plan-view footprint), not a literal 3D
// surface area of a possibly-non-planar polygon, which wouldn't have one well-defined value anyway.
function polygonArea(pts) {
  if (pts.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
    a += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(a) / 2;
}
function polylineLength(pts, closeLoop) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (closeLoop && pts.length > 2) total += Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y);
  return total;
}
function fmtLen(m) {
  if (!Number.isFinite(m)) return "—";
  return m >= 1000 ? `${(m / 1000).toFixed(3)} km (${m.toFixed(1)} m)` : `${m.toFixed(2)} m`;
}
function fmtArea(m2) {
  if (!Number.isFinite(m2)) return "—";
  return m2 >= 10000 ? `${(m2 / 10000).toFixed(3)} ha (${m2.toFixed(0)} m²)` : `${m2.toFixed(1)} m²`;
}

// TASKS.csv #121 — live measurement readout, rendered inline in ViewToolbar's subtoolbar row (same
// spot the Buffer(m) control uses for sectionMode) rather than a positioned popover, so it stays
// visible and readable while the user keeps clicking points in the 3D view below — a popover the
// user would have to keep re-hovering the toolbar button to see would defeat the point of a LIVE
// running readout.
// TASKS.csv #121 follow-up — the tool used to be two separate toolbar buttons (Ruler=distance,
// Shapes=area); merged into one "Measure" button per the user's request ("we really only need one"),
// with a small Distance/Area pill pair here in the readout bar taking over the job of picking which
// kind of measurement is being taken. Switching pills clears any in-progress points (via
// onSwitchMode/switchMeasureMode) rather than trying to reinterpret an existing polyline as a polygon
// or vice versa, which would silently give a nonsense reading.
// TASKS.csv #1538 (review #1497, Lawyers) — rendered in the ribbon, the readout squeezed it: labels wrapped word by word and Export ran
// over the Simple / Advanced switch at the default window size. It is a card over the bottom right of the view now, like Identify's.
export default function MeasureResults(props) {
  return typeof document === "undefined" ? <MeasureCard {...props} /> : createPortal(<MeasureCard {...props} />, document.body);
}
function MeasureCard({ mode, pts: raw, onClear, onSwitchMode, onPts }) {
  const k = mapUnitMetres(), pts = k === 1 ? raw : raw.map((p) => ({ ...p, x: p.x * k, y: p.y * k })); // TASKS.csv #5334 — lengths and areas in metres when the map is in feet
  const box = { display: "flex", alignItems: "center", gap: 10, position: "fixed", right: 16, bottom: 40, zIndex: 30, maxWidth: "min(640px, 60vw)", flexWrap: "wrap", boxShadow: "0 4px 14px rgba(0,0,0,0.12)", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "5px 10px" };
  const clearBtn = { display: "flex", alignItems: "center", gap: 3, cursor: "pointer", color: "var(--color-danger-icon)", fontSize: "var(--font-size-sm)", flexShrink: 0 };
  const pillWrap = { display: "flex", alignItems: "center", gap: 2, background: "#e8eaed", borderRadius: 5, padding: 2, flexShrink: 0 };
  const pill = (active) => ({ padding: "2px 8px", borderRadius: 4, cursor: "pointer", fontSize: "var(--font-size-sm)", color: active ? "var(--color-text)" : "var(--color-text-faint)", background: active ? "var(--color-bg)" : "transparent", boxShadow: active ? "0 1px 2px rgba(0,0,0,0.1)" : "none" });

  const modeSwitch = (
    <div style={pillWrap}>
      <span role="button" tabIndex={0} onKeyDown={activateOnKey} style={pill(mode === "distance")} onClick={() => onSwitchMode("distance")}>{tr("Distance")}</span>
      <span role="button" tabIndex={0} onKeyDown={activateOnKey} style={pill(mode === "area")} onClick={() => onSwitchMode("area")}>{tr("Area")}</span>
      <span role="button" tabIndex={0} onKeyDown={activateOnKey} style={pill(mode === "plane")} onClick={() => onSwitchMode("plane")}>{tr("Plane")}</span>
    </div>
  );

  // TASKS.csv #2807 (#2526) — a click with nothing under it lands on the flat reference level (worldPointFromHits' plane: true); its elevation
  // is that level's, so a Δelev of 0 between two such points is not flat ground. Said whenever a point is one.
  const onPlane = pts.filter((p) => p.plane);
  const planeNote = onPlane.length > 0 && (
    <span style={{ color: "var(--color-warn-text)" }} title={tr("Nothing was under the click (no terrain, hole or model), so the point is on the view's flat reference level. Load terrain or click a surface to measure the ground.")}>
      {tr(onPlane.length === 1 ? "{n} point is on the reference level at {z} m (no ground under the click): its elevation is that level's" : "{n} points are on the reference level at {z} m (no ground under the click): their elevations are that level's", { n: onPlane.length, z: onPlane[0].z.toFixed(1) })}
    </span>
  );
  // TASKS.csv #3838 — with no terrain a click on bare ground lands on the surface the map is drawn on (through the collar elevations): its elevation is
  // interpolated from the collars, not measured ground
  const onCollarGround = pts.filter((p) => p.onCollarSurface);
  const collarNote = onCollarGround.length > 0 && <span style={{ color: "var(--color-text-muted)" }}>{tr(onCollarGround.length === 1 ? "{n} point is on the ground between the collars (no terrain): its elevation is interpolated from the collars" : "{n} points are on the ground between the collars (no terrain): their elevations are interpolated from the collars", { n: onCollarGround.length })}</span>;
  // TASKS.csv #3643 — a click on a hole's own drawing (trace, interval tube, assay mark) lands on the hole's axis, not on the tube's surface
  // (a radius off): said with the hole and depth; Shift on the click keeps the surface point
  const onAxis = pts.filter((p) => p.axis), where = onAxis.slice(0, 3).map((p) => `${p.axis.hole} ${p.axis.md.toFixed(1)} m`).join(", ") + (onAxis.length > 3 ? " …" : "");
  const axisNote = onAxis.length > 0 && (
    <span style={{ color: "var(--color-text-muted)" }}>
      {tr(onAxis.length === 1 ? "{n} point is on a hole's axis ({where}); Shift-click keeps the surface point" : "{n} points are on a hole's axis ({where}); Shift-click keeps the surface point", { n: onAxis.length, where })}
    </span>
  );
  if (mode === "plane") return <PlaneCard {...{ box, modeSwitch, clearBtn, pts: raw, onClear, onPts }} />;
  if (mode === "distance") {
    if (pts.length < 2) {
      return (
        <div style={box}>
          {modeSwitch}
          <span>{pts.length === 0 ? tr("Click on the model to start measuring…") : tr("1 point placed — click to add the next.")}</span>
          {planeNote}{collarNote}
          {axisNote}
          {pts.length > 0 && <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onClear} style={clearBtn}><X size={12} />{" "}{tr("Clear")}</span>}
        </div>
      );
    }
    const totalPath = polylineLength(pts, false);
    let total3d = 0; for (let i = 1; i < pts.length; i++) total3d += segmentStats(pts[i - 1], pts[i]).dist3d; // #1399 — both totals, each named
    const straight = segmentStats(pts[0], pts[pts.length - 1]);
    const last = segmentStats(pts[pts.length - 2], pts[pts.length - 1]);
    return (
      <div style={box}>
        {modeSwitch}
        {/* TASKS.csv #1399 — "Total" was the map length beside a 3D last segment, neither named (513 m vs 520 m on Silvertip) */}
        <span><b style={{ color: "var(--color-text)" }}>{tr("Total in plan:")}</b> {fmtLen(totalPath)}</span>
        <span><b style={{ color: "var(--color-text)" }}>{tr("Total in 3D:")}</b> {fmtLen(total3d)}</span>
        {pts.length > 2 && <span><b style={{ color: "var(--color-text)" }}>{tr("Straight-line (3D):")}</b> {fmtLen(straight.dist3d)}</span>}
        <span><b style={{ color: "var(--color-text)" }}>{tr("Last segment (3D):")}</b> {tr("{v} @ {azimuth}° grid, {h} in plan (Δelev {v2}{vert} m)", { v: fmtLen(last.dist3d), azimuth: last.azimuth.toFixed(1), h: fmtLen(last.horiz), v2: last.vert >= 0 ? "+" : "", vert: last.vert.toFixed(1) }) /* #1471 — the bearing is grid north (atan2 of easting / northing), not true */}</span>
        <span style={{ color: "var(--color-text-muted)" }}>{tr("{pts} pt(s)", { pts: pts.length })}</span>
        {planeNote}{collarNote}
        {axisNote}
        <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onClear} style={clearBtn}><X size={12} />{" "}{tr("Clear")}</span>
      </div>
    );
  }

  // area mode
  if (pts.length < 3) {
    return (
      <div style={box}>
        {modeSwitch}
        <span>{tr("{pts} point(s) placed — need at least 3 to compute an area.", { pts: pts.length })}</span>
        {pts.length > 0 && <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onClear} style={clearBtn}><X size={12} />{" "}{tr("Clear")}</span>}
      </div>
    );
  }
  const area = polygonArea(pts);
  const perimeter = polylineLength(pts, true);
  return (
    <div style={box}>
      {modeSwitch}
      <span><b style={{ color: "var(--color-text)" }}>{tr("Area:")}</b> {fmtArea(area)}</span>
      <span><b style={{ color: "var(--color-text)" }}>{tr("Perimeter:")}</b> {fmtLen(perimeter)}</span>
      <span style={{ color: "var(--color-text-muted)" }}>{tr("{pts} pt(s)", { pts: pts.length })}</span>
      {axisNote}
      <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onClear} style={clearBtn}><X size={12} />{" "}{tr("Clear")}</span>
    </div>
  );
}

// TASKS.csv #5298 — Plane: the least-squares plane through the clicked points (on a point cloud each click is a point of it, lib/viewer/measureSnap.js
// cloudPointOf), its dip / dip direction, the points' scatter off it and their count; Save adds it to the cloud's outcrop set (Geological Mapping).
// Backspace takes the last point back.
function PlaneCard({ box, modeSwitch, clearBtn, pts, onClear, onPts }) {
  const { surfaceStructures, addSurfaceStructureSet, updateSurfaceStructureSet, geophysSurveys } = useStore();
  const [saved, setSaved] = useState(0);
  useEffect(() => { // the clicks snap to the cloud's points and the markers are Plane's while the card is open
    Object.assign(measureTool, { snap: cloudPointOf, fix: planeMarkers });
    return () => { delete measureTool.snap; delete measureTool.fix; };
  }, []);
  useEffect(() => {
    const key = (e) => { if (e.key === "Backspace" && !/input|textarea|select/i.test(e.target?.tagName || "") && !e.target?.isContentEditable) { e.preventDefault(); onPts?.((p) => p.slice(0, -1)); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onPts]);
  const m = pts.length >= 3 ? measurePlane(pts) : null;
  const src = pts.find((p) => p.cloud)?.cloud || null, cloud = src ? geophysSurveys?.[src]?.cloud : null;
  const placement = cloud?.placement || "as-is", headingDeg = cloud?.headingDeg || 0;
  const save = () => {
    const row = planeStructureRow(m, { file: src || "", headingDeg, placement });
    const ch = planeSetChange(surfaceStructures, row, { file: src || "", radius: m.radius });
    if (ch.add) addSurfaceStructureSet(ch.add); else updateSurfaceStructureSet(ch.id, ch.patch);
    setSaved((n) => n + 1);
    onPts?.([]);
  };
  const undo = <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onPts?.((p) => p.slice(0, -1))} style={{ ...clearBtn, color: "var(--color-text-secondary)" }}>{tr("Undo")}</span>;
  const clear = <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onClear} style={clearBtn}><X size={12} />{" "}{tr("Clear")}</span>;
  return (
    <div style={box} aria-label={tr("Plane")}>
      {modeSwitch}
      {!m && <span>{saved && !pts.length ? tr("Saved in Geological Mapping.") : tr("Click 3+ points on the face.")}</span>}
      {m && !m.ok && <span style={{ color: "var(--color-warn-text)" }}>{tr("Points in a line.")}</span>}
      {m?.ok && <>
        <span><b style={{ color: "var(--color-text)" }}>{tr("Dip / dip direction:")}</b> {m.dip.toFixed(1)}° / {m.dipDir.toFixed(1)}°</span>
        <span>{tr("RMS {v} m", { v: m.rms < 0.1 ? m.rms.toFixed(3) : m.rms.toFixed(2) })}</span>
        {placement !== "as-is" && !headingDeg && <span style={{ color: "var(--color-warn-text)" }}>{tr("Heading 0: dip direction unverified.")}</span>}
      </>}
      {pts.length > 0 && <span style={{ color: "var(--color-text-muted)" }}>{tr("{pts} pt(s)", { pts: pts.length })}</span>}
      {m?.ok && <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" style={{ marginTop: 0 }} onClick={save}>{tr("Save plane")}</button>}
      {pts.length > 0 && undo}
      {pts.length > 0 && clear}
    </div>
  );
}
