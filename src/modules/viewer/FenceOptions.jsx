// TASKS.csv #1180 — what a fence series will cover and how many sections that makes, before any is created. Mounted only while its pane is open.
// TASKS.csv #3971 (Matt: "I want to have the option to draw a box here before generating fence series and that will be my boundary for the
// fence series") — the Area the series covers: all the drilling (as before), a box drawn on the view from above (turned to the series azimuth,
// its corners dragged), or the box round a boundary or claim (#3954's list, lib/fetchAreas.js). The box is drawn on the view while this pane is
// open; the count is the box's. The choice is saved with the project (ViewerModule fenceArea), so a rerun uses the same box.
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { wholeX } from "../../lib/viewCentreShare.js"; // TASKS.csv #5302
import { t as tr } from "../../lib/i18n.js";
import { colors } from "../../lib/theme.js";
import { fenceExtentPoints } from "../../lib/sectionDefs.js";
import { fenceTracesOf } from "../../lib/holeFilter.js"; // TASKS.csv #3561
import { fetchAreaChoices } from "../../lib/fetchAreas.js";
import { fenceLinesInBox, areaBox, boxCorners, boxFromCorners, boxRange, moveCorner, seriesFrame } from "../../lib/fenceBox.js";
import HolesPlan from "../../components/HolesPlan.jsx";
import { RowPick, StepBox } from "../../components/tileParts.jsx";
import { acrossLabel } from "../../lib/metreUnits.js"; // TASKS.csv #5340

// the box on the view (an outline and its four corner handles, over everything), and the pointer: a corner dragged, or a new box drawn
function useBoxOnView(view, box, azimuth, drawing, level, onBox, onCancel) {
  const st = useRef(); st.current = { view, box, azimuth, drawing, level, onBox, onCancel };
  const scene = view?.scene?.current;
  useEffect(() => {
    const v = st.current.view;
    if (!scene || !box) return undefined;
    const o = v.origin.current, z = level - o.z;
    const cs = boxCorners(box, azimuth).map((c) => new THREE.Vector3(c.x - o.x, z, -(c.y - o.y)));
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(cs), new THREE.LineBasicMaterial({ color: colors.primary, depthTest: false, transparent: true }));
    const handles = new THREE.Points(new THREE.BufferGeometry().setFromPoints(cs), new THREE.PointsMaterial({ color: colors.primary, size: 9, sizeAttenuation: false, depthTest: false, transparent: true }));
    for (const m of [line, handles]) { m.renderOrder = 12; m.frustumCulled = false; m.name = "fenceSeriesBox"; }
    scene.add(line, handles); v.activity.current = Date.now();
    return () => { scene.remove(line, handles); line.geometry.dispose(); line.material.dispose(); handles.geometry.dispose(); handles.material.dispose(); v.activity.current = Date.now(); };
  }, [scene, box, azimuth, level]);
  const dom = view?.renderer?.current?.domElement;
  useEffect(() => {
    const v = st.current.view;
    if (!dom || !v?.dragHook) return undefined;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ground = (ev) => { // the plan point under the pointer, on the box's level
      const s = st.current, rect = dom.getBoundingClientRect(), o = s.view.origin.current;
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -(((ev.clientY - rect.top) / rect.height) * 2 - 1));
      ray.setFromCamera(ndc, s.view.camera.current);
      plane.constant = -(s.level - o.z);
      return ray.ray.intersectPlane(plane, hit) ? { x: hit.x + o.x, y: o.y - hit.z } : null;
    };
    const onScreen = (p) => {
      const s = st.current, o = s.view.origin.current, rect = dom.getBoundingClientRect();
      const q = new THREE.Vector3(p.x - o.x, s.level - o.z, -(p.y - o.y)).project(s.view.camera.current);
      return { x: rect.left + ((q.x + 1) / 2) * rect.width, y: rect.top + ((1 - q.y) / 2) * rect.height };
    };
    // TASKS.csv #4040 (Matt, 2026-11-23, WA lode gold from the top: with Area on 'Draw a box...' "it rotates the view instead") - while a box is being
    // drawn the press is OURS whatever else listens: it is taken in the capture phase, before the view's own pointer handlers and the drag-hook chain,
    // so the orbit cannot start; a press the plane under the pointer cannot answer (a ray that misses it) is swallowed, not handed to the orbit; and
    // the moves of the drag are taken before the view's window handler too, so a drag state left over from an earlier gesture cannot turn it. Drawing
    // ends with a box (one drag) or Esc; a plain click draws nothing and leaves it armed (it used to end it, the select snapping back to All).
    let active = null; // the drag in progress, which Esc cancels
    const down = (e, corner) => {
      const s = st.current, from = s.box;
      const start = ground(e);
      if (!start) return corner < 0; // drawing: swallowed, nothing drawn
      const onMove = (ev) => {
        ev.stopImmediatePropagation(); // the view's window pointermove would orbit on a stale drag state
        const p = ground(ev), t = st.current;
        if (!p) return;
        const b = corner >= 0 ? moveCorner(from, t.azimuth, corner, p) : boxFromCorners(start, p, t.azimuth);
        if (b.len > 1 && b.wid > 1) { moved = true; t.onBox(b, false); }
        t.view.activity.current = Date.now();
      };
      let moved = false;
      const end = (ev, cancelled) => { window.removeEventListener("pointermove", onMove, true); window.removeEventListener("pointerup", onUp, true); active = null; if (!cancelled) onMove(ev); return cancelled ? st.current.onBox(null, "cancel") : st.current.onBox(null, corner >= 0 || moved ? true : "click"); };
      const onUp = (ev) => end(ev, false);
      active = (ev) => end(ev, true);
      window.addEventListener("pointermove", onMove, true); window.addEventListener("pointerup", onUp, true);
      return true;
    };
    const cornerAt = (e) => { const s = st.current, left = dom.getBoundingClientRect().left, x = left + wholeX(e.clientX - left); let corner = -1; if (s.box) boxCorners(s.box, s.azimuth).forEach((c, i) => { const p = onScreen(c); if (Math.hypot(p.x - x, p.y - e.clientY) <= 9) corner = i; }); return corner; };
    const prev = v.dragHook.current;
    const hook = (e) => { const corner = cornerAt(e); return corner >= 0 ? down(e, corner) : prev ? prev(e) : false; }; // a corner of the box; anything else is not ours: the view orbits as usual
    v.dragHook.current = hook;
    const onDown = (e) => { if (e.button !== 0 || !st.current.drawing) return; e.stopImmediatePropagation(); e.preventDefault(); down(e, -1); };
    const onEsc = (e) => { if (e.key !== "Escape" || !(active || st.current.drawing)) return; e.stopImmediatePropagation(); if (active) active(e); else st.current.onCancel?.(); };
    dom.addEventListener("pointerdown", onDown, true); window.addEventListener("keydown", onEsc, true);
    const cursor = dom.style.cursor;
    if (drawing) dom.style.cursor = "crosshair";
    return () => { if (v.dragHook.current === hook) v.dragHook.current = prev || null; dom.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onEsc, true); dom.style.cursor = cursor; };
  }, [dom, drawing]);
}

export default function FenceOptions({ voxelModels, tracesRef, tracesSeq, visibleHoles, azimuth, width, cover, setCover, children, area = null, setArea, boundaries = [], topView, view }) {
  // tracesSeq says the ref's traces changed
  const all = tracesRef.current, traces = useMemo(() => fenceTracesOf(all, visibleHoles), [all, tracesSeq, visibleHoles]); // #3561
  const pts = useMemo(() => fenceExtentPoints(voxelModels, traces, cover), [voxelModels, traces, cover]);
  // #3971 — the area: its box (a drag in progress shows its draft until the pointer is let go: one change saved, not one per move)
  const [drawing, setDrawing] = useState(false), [draft, setDraft] = useState(null), draftRef = useRef(null);
  const saved = useMemo(() => areaBox(area, azimuth, boundaries), [area, azimuth, boundaries]);
  const box = draft || saved;
  const r = useMemo(() => fenceLinesInBox(pts, azimuth, width, traces, box), [pts, azimuth, width, traces, box]);
  const n = r.lines.length;
  const outlines = useMemo(() => fetchAreaChoices({ boundaries }, { marginM: 0 }).filter((c) => c.kind === "boundary" || c.kind === "claim"), [boundaries]);
  const level = useMemo(() => { let z = -Infinity; for (const t of traces || []) for (const v of t.wz || []) if (v > z) z = v; return Number.isFinite(z) ? z : view?.origin?.current?.z ?? 0; }, [traces, view]);
  // done: true = a box was drawn (or a corner moved); "click" = a press with no drag, which leaves drawing armed; "cancel" = Esc in the middle of a drag (#4040)
  const stopDrawing = () => { draftRef.current = null; setDraft(null); setDrawing(false); };
  useBoxOnView(view, box, azimuth, drawing, level, (b, done) => {
    if (b) { draftRef.current = b; setDraft(b); }
    if (done === "click") { draftRef.current = null; setDraft(null); return; }
    if (done === "cancel") { stopDrawing(); return; }
    if (done) { if (draftRef.current) setArea?.({ kind: "box", box: draftRef.current }); stopDrawing(); }
  }, stopDrawing);
  const value = drawing ? "draw" : !area || area.kind === "all" ? "all" : area.kind === "box" ? "box" : `b:${area.id}`;
  const choose = (v) => {
    setDrawing(v === "draw");
    if (v === "draw") topView?.();
    else if (v === "all") setArea?.(null);
    else if (v.startsWith("b:")) setArea?.({ kind: "boundary", id: v.slice(2), ...(area?.margin > 0 ? { margin: area.margin } : {}) }); // #4004 — the margin kept from one boundary to the next
  };
  const f = seriesFrame(azimuth), range = box && boxRange(box, azimuth);
  const over = ({ X, Y, k }) => { // the sections it will make, and the area's box
    const at = (q, t) => `${X(q * f.dirX + t * f.perpX).toFixed(1)} ${Y(q * f.dirY + t * f.perpY).toFixed(1)}`, far = 4000 / k, mid = pts.length ? pts[0].x * f.dirX + pts[0].y * f.dirY : 0;
    return <g fill="none" stroke="var(--color-accent)"><path strokeWidth="1.3" d={r.lines.slice(0, 400).map((l) => `M${at(range ? range.s0 : mid - far, l.t)}L${at(range ? range.s1 : mid + far, l.t)}`).join("")} />{box && <path strokeDasharray="3 2" stroke="var(--color-text-secondary)" d={`M${boxCorners(box, azimuth).map((c) => `${X(c.x).toFixed(1)} ${Y(c.y).toFixed(1)}`).join("L")}Z`} />}</g>;
  };
  return (
    <>
      <div className="lr-planned"><HolesPlan traces={traces} over={over} /><div>{children}</div></div>
      <label className="bm-line"><span>{tr("Area")}</span>
        <RowPick value={value} onChange={(e) => choose(e.target.value)} aria-label={tr("Area")}>
          {[["all", tr("All the drilling")], ...(area?.kind === "box" ? [["box", tr("The box drawn")]] : []), ["draw", tr("Draw a box…")], ...outlines.map((c) => [`b:${c.id.replace(/^boundary_/, "")}`, c.label])].map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </RowPick></label>
      {(drawing || area?.kind === "box") && <small>{drawing ? tr("Drawing: drag a box on the view (or on Maps › Fence box), Esc to cancel.") /* #4004; #4040 */ : tr("Drag a corner to change it.")}</small>}
      {area?.kind === "boundary" && <StepBox label={acrossLabel(tr("Margin (m)"))} value={area.margin || 0} onChange={(m) => setArea?.({ ...area, margin: Math.max(0, Number(m) || 0) })} /> /* TASKS.csv #4004 — the box round a boundary or claim, widened by a margin on every side (0 allowed) */}
      <label className="tl-switch"><span>{tr("Also cover the visible block models")}</span><input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} /></label>
      <small data-fence-count={n}>{tr("This makes {n} section(s).", { n })}{traces.length < (all || []).length ? " " + tr("Over the {shown} of {total} holes shown.", { shown: traces.length.toLocaleString(), total: all.length.toLocaleString() }) : ""}{r.empty > 0 ? " " + tr("{e} slab(s) with no hole or model cell are skipped.", { e: r.empty }) : ""}</small>{/* #2040 */}
    </>
  );
}
