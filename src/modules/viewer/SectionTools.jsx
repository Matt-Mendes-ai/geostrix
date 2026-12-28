// TASKS.csv #5945 — StrixViewer's three section tools as cards, each with a small plan of what it takes: 3D slice (#453), Section by coordinates (#393) and Fence series (#1180). Lazy: loaded when one opens.
import React, { useEffect, useMemo, useState } from "react";
import HolesPlan from "../../components/HolesPlan.jsx";
import MoreFold from "../../components/MoreFold.jsx";
import SlicePlaceRow from "../../components/SlicePlaceRow.jsx";
import StepPane from "../../components/StepPane.jsx";
import { Scissors } from "../../components/icons.js";
import { PictureChoice, StepBox, UnitBox } from "../../components/tileParts.jsx";
import FenceOptions from "./FenceOptions.jsx";
import { acrossLabel } from "../../lib/metreUnits.js";
import { slabAxis } from "../../lib/viewer/slicePlace.js";
import { t as tr } from "../../lib/i18n.js";

const Upright = () => <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true"><path d="M3 6h28v13H3z" fill="none" stroke="currentColor" opacity=".45" /><path d="M14 3h6v16h-6z" fill="var(--color-accent)" opacity=".7" /></svg>;
const Level = () => <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true"><path d="M3 3h28v16H3z" fill="none" stroke="currentColor" opacity=".45" /><path d="M3 9h28v5H3z" fill="var(--color-accent)" opacity=".7" /></svg>;

// the slab over the plan, and whether a hole is in it: the view's own arithmetic (lib/viewer/slicePlace.js), world metres
export function slabOnPlan(slice, ext, origin) {
  if (!ext || !origin) return null;
  const half = slice.thickness > 0 ? slice.thickness / 2 : 0;
  if (slice.mode === "horizontal") { const z = ext.y0 + slice.pos * (ext.y1 - ext.y0) + (origin.z || 0); return { lit: (t) => (t.wz || []).some((v) => (half ? Math.abs(v - z) <= half : v <= z)) }; }
  const { nx, nz, lo, hi } = slabAxis(ext, slice.azimuth), d = lo + slice.pos * (hi - lo), at = (x, y) => (x - origin.x) * nx + (origin.y - y) * nz - d;
  return { lit: (t) => (t.wx || []).some((x, i) => (half ? Math.abs(at(x, t.wy[i])) <= half : at(x, t.wy[i]) <= 0)), at: { x: origin.x + d * nx, y: origin.y - d * nz }, along: { x: nz, y: nx }, half };
}

export function SliceTool({ slice3d, setSlice3d, sliceExtent, sliceReadout, sliceFaceReduce, origin, collars, traces }) {
  const on = !!slice3d.on, set = (patch) => setSlice3d((s) => ({ ...s, ...patch })), slab = useMemo(() => slabOnPlan(slice3d, sliceExtent, origin), [slice3d, sliceExtent, origin]);
  const over = slab?.at ? ({ X, Y, k }) => { const L = 4000 / k, a = slab.along, p = (s) => `${X(slab.at.x + s * L * a.x).toFixed(1)} ${Y(slab.at.y + s * L * a.y).toFixed(1)}`; return <path d={`M${p(-1)}L${p(1)}`} stroke="var(--color-accent)" strokeWidth={Math.max(1.5, 2 * slab.half * k)} opacity=".45" />; } : null;
  return (
    <div className="gs-steps cp" data-tiles="" data-step-pane="slice3d">
      <div className="tl-card">
        <label className="tl-switch"><span>{tr("Slice the view")}</span><input type="checkbox" checked={on} onChange={(e) => set({ on: e.target.checked })} aria-label={tr("3D slice on")} /></label>
        {on && <>
          <PictureChoice label={tr("Slice orientation")} value={slice3d.mode} onChange={(mode) => set({ mode })} options={[["vertical", tr("Vertical slab"), undefined, <Upright key="v" />], ["horizontal", tr("Horizontal (level plan)"), undefined, <Level key="h" />]]} />
          <div className="lr-planned"><HolesPlan traces={traces} lit={slab?.lit} over={over} />
            <div>
              {slice3d.mode === "vertical" && <StepBox label={tr("Azimuth (°)")} name={tr("Slice azimuth")} min={-360} max={360} value={slice3d.azimuth} onChange={(v) => set({ azimuth: ((v % 180) + 180) % 180 })} />}
              <StepBox label={tr("Thickness (m)")} name={tr("Slice thickness")} title={tr("0 = everything beyond the cut")} value={slice3d.thickness} onChange={(v) => set({ thickness: v })} />
            </div></div>
          <span className="tl-slider"><input type="range" min="0" max="1" step="0.002" value={slice3d.pos} style={{ "--at": `${slice3d.pos * 100}%` }} onChange={(e) => set({ pos: Number(e.target.value) })} aria-label={tr("Slice position")} /></span>
          <SlicePlaceRow slice3d={slice3d} setSlice3d={setSlice3d} ext={sliceExtent} origin={origin} collars={collars} />{/* #3431 — by a hole or a coordinate */}
          <small>{sliceReadout}</small>
          {sliceFaceReduce && <small>{sliceFaceReduce === "mean" ? tr("Block models: each point the mean of the cells across the slab, on its far side.") : tr("Block models: the cells at the slab's middle, on its far side.")}</small>}{/* TASKS.csv #4020 */}
        </>}
      </div>
    </div>
  );
}

const blank = (v) => (v === "" || v == null ? null : v), text = (v) => (v == null ? "" : String(v));
export function CoordsTool({ typedSection: at, setTypedSection, openTypedSection, sectionCorridor, traces, viewCentre }) {
  const set = (k) => (v) => setTypedSection((s) => ({ ...s, [k]: text(v) }));
  const [view, setView] = useState(viewCentre);
  const empty = blank(at.e) == null || blank(at.n) == null; // both, or the view's centre: as Open section reads them (#3574)
  useEffect(() => { // the plan follows the view while the centre is left to it
    if (!empty) return undefined;
    const id = setInterval(() => setView((v) => { const c = viewCentre(); return c && v && Math.round(c.e) === Math.round(v.e) && Math.round(c.n) === Math.round(v.n) ? v : c; }), 500);
    return () => clearInterval(id);
  }, [empty]);
  const c = empty ? view : { e: Number(at.e), n: Number(at.n) }, az = ((Number(at.azimuth) || 0) * Math.PI) / 180, half = (Number(at.length) || 500) / 2, side = Number(sectionCorridor) || 0;
  const u = [Math.sin(az), Math.cos(az)], ends = useMemo(() => (c && Number.isFinite(c.e) && Number.isFinite(c.n) ? [[c.e - half * u[0], c.n - half * u[1]], [c.e + half * u[0], c.n + half * u[1]]] : []), [c?.e, c?.n, half, az]);
  const lit = (t) => ends.length > 0 && t.wx.some((x, i) => Math.abs((x - c.e) * u[1] - (t.wy[i] - c.n) * u[0]) <= side && Math.abs((x - c.e) * u[0] + (t.wy[i] - c.n) * u[1]) <= half);
  const over = ({ X, Y, k }) => ends.length > 0 && <g stroke="var(--color-accent)"><path d={`M${ends.map(([x, y]) => `${X(x)} ${Y(y)}`).join("L")}`} strokeWidth={Math.max(2, 2 * side * k)} opacity=".35" /><path d={`M${ends.map(([x, y]) => `${X(x)} ${Y(y)}`).join("L")}`} strokeWidth="1.5" /></g>;
  return (
    <StepPane column id="sectionCoords" label={tr("Section by coordinates")}
      steps={[{ key: "section", label: tr("Section"), body: <>
        <div className="lr-planned"><HolesPlan traces={traces} lit={lit} over={over} extra={ends} />
          <div>
            <StepBox label={tr("Azimuth (°)")} name={tr("Section azimuth")} allowEmpty min={0} max={360} value={blank(at.azimuth)} onChange={set("azimuth")} />
            <StepBox label={tr("Length (m)")} name={tr("Section length")} allowEmpty min={10} value={blank(at.length)} onChange={set("length")} />
          </div></div>
        <div className="lr-place">
          <UnitBox label={tr("Centre E")} aria-label={tr("Section centre easting")} placeholder={tr("view centre") /* #3574 */} value={blank(at.e)} onChange={set("e")} />
          <UnitBox label={tr("Centre N")} aria-label={tr("Section centre northing")} placeholder={tr("view centre")} value={blank(at.n)} onChange={set("n")} />
        </div></> }]}
      action={{ label: tr("Open section"), onClick: openTypedSection, icon: <Scissors size={14} />, title: acrossLabel(tr("Open a vertical section along the azimuth, centred on the point, with the section Buffer ({sectionCorridor} m).", { sectionCorridor })) }}
      fineTune={<MoreFold summary={tr("Fine-tune…")} data-fine-tune="sectionCoords"><small>{acrossLabel(tr("Buffer {sectionCorridor} m (set on the section tool). Scissors in the Holes list: a section through that hole.", { sectionCorridor }))}</small></MoreFold>} />
  );
}

export function FenceTool({ azimuth, setAzimuth, width, setWidth, generate, lineNote, ...options }) {
  return (
    <StepPane column id="fence" label={tr("Fence series (parallel sections)")}
      steps={[{ key: "fence", label: tr("Sections"), body: <FenceOptions {...options} azimuth={azimuth} width={width}>
        <StepBox label={tr("Azimuth (°)")} min={-360} max={720} value={azimuth} onChange={(v) => setAzimuth(((v % 360) + 360) % 360)} />
        {lineNote && <small>{lineNote}</small>}
        <StepBox label={acrossLabel(tr("Width (m)"))} min={1} value={width} onChange={setWidth} />
      </FenceOptions> }]}
      action={{ label: tr("Generate"), onClick: generate, icon: <Scissors size={14} />, title: tr("Generate the slice series") }}
      fineTune={<MoreFold summary={tr("Fine-tune…")} data-fine-tune="fence"><small>{tr("Cut the drilling into equal-width parallel sections at a fixed azimuth, each added to the list below (the visible block models too when \"Also cover the visible block models\" is ticked, or when there are no drillholes).")}</small></MoreFold>} />
  );
}
