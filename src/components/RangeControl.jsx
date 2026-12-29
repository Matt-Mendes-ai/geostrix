// TASKS.csv #5946 — a model's Min / Max range: one line in the model's own colours with a handle at each end, grey outside the range, and the two values in boxes under it.
// The two handles are two sliders lying on each other (each with its own name and arrow keys), so nothing a slider does is lost. Used by VoxelRangeRow (Targeting, Geophysics).
import React from "react";
import VoxelRangeNumber from "./VoxelRangeNumber.jsx"; // TASKS.csv #1208
import { colorForVoxelValue, bandOf } from "../lib/layers.js";
import { drawnSeen, stripeCss } from "../lib/stripes.js"; // TASKS.csv #5877
import { modelBins } from "../lib/modelBins.js";
import { t as tr } from "../lib/i18n.js";

const STEPS = 24;
// the colours along the line, as the 3D view draws the values (a log model: along its log steps); a model with classes keeps their hard edges
export function rampOf(model, valueAt) {
  const at = Array.from({ length: STEPS + 1 }, (_, i) => colorForVoxelValue(model, valueAt(i / STEPS)));
  if (model.colorMode === "discrete") return at.slice(0, STEPS).map((c, i) => `${c} ${(100 * i) / STEPS}% ${(100 * (i + 1)) / STEPS}%`).join(", ");
  return at.join(", ");
}

// bins: how many blocks have each value, low to high in equal steps along the line (a log model: equal log steps), drawn over it; none unless given
// sliders: { min, max, step } in the slider's own scale, lo / hi there too; values: the numbers in the boxes; on*: what a handle or a box was moved to
export default function RangeControl({ model, unit = null, bins = null, sliders, lo, hi, values, names, title, valueAt, onLoSlide, onHiSlide, onLo, onHi }) {
  const span = sliders.max - sliders.min || 1, share = (s) => 100 * Math.min(1, Math.max(0, (s - sliders.min) / span)), a = share(lo), b = share(hi);
  const slider = (which, value, onSlide) => <input type="range" data-end={which} min={sliders.min} max={sliders.max} step={sliders.step} value={value} title={title} aria-label={names[which]} aria-valuetext={`${Number(Number(values[which]).toPrecision(4))}${unit ? ` ${unit}` : ""}`} onChange={(e) => onSlide(Number(e.target.value))} />;
  const box = (which, label, onCommit) => <label className="tl-field"><span>{label}</span><div className="tl-box" dir="ltr"><VoxelRangeNumber value={values[which]} label={names[which]} onCommit={onCommit} />{unit && <i>{unit}</i>}</div></label>;
  // TASKS.csv #5877 — a striped model: every cell behind the seen ones (by the root of the count: a few beside thousands still show), and the striped colours under the line
  const band = React.useMemo(() => bandOf(model), [model]), all = React.useMemo(() => (band && bins ? modelBins({ ...model, unmeasured: "colour" }) : null), [band, model.cells, model.min, model.max]), top = Math.max(...(all || bins || [1]));
  const tall = (n) => (n > 0 ? Math.max(3, 100 * (all ? Math.sqrt(n / top) : n / top)) : 0), out = (at) => 100 * at < a || 100 * at > b;
  const unseen = React.useMemo(() => !!band && drawnSeen(model).share < 1, [band, model.cells, model.threshold, model.rangeMax]);
  return (
    <div className="tl-range">
      {bins?.length > 0 && <svg className="tl-range-bins" dir="ltr" aria-hidden="true" viewBox={`0 0 ${bins.length} 100`} preserveAspectRatio="none">{bins.flatMap((n, i) => { const at = (i + 0.5) / bins.length, bar = (k, h, fill) => <rect key={k} x={i} width={0.86} y={100 - h} height={h} style={{ fill }} />; return [all && !out(at) && bar(`${i}b`, tall(all[i]), band(valueAt(at))), bar(i, tall(n), out(at) ? "var(--color-border)" : colorForVoxelValue(model, valueAt(at)))]; })}</svg>}
      <div className="tl-range-line" dir="ltr" data-top={a > 50 ? "lo" : undefined /* both handles at the right end: the lower one is the one that can still move */}>
        <span aria-hidden="true" style={{ background: `linear-gradient(90deg, ${rampOf(model, valueAt)})` }}><i style={{ left: 0, width: `${a}%` }} /><i style={{ right: 0, width: `${100 - b}%` }} /></span>
        {slider("lo", lo, onLoSlide)}{slider("hi", hi, onHiSlide)}
      </div>
      {unseen && <div data-striped-bar="" dir="ltr" className="tl-striped"><i style={{ marginInlineStart: `${a}%`, width: `${b - a}%`, background: stripeCss(Array.from({ length: 13 }, (_, i) => band(valueAt((a + ((b - a) * i) / 12) / 100)))) }} /><span>{tr("Extrapolated")}</span></div>}
      <div className="tl-two" dir="ltr" /* under its handle, in Arabic too */>{box("lo", tr("Min"), onLo)}{box("hi", tr("Max"), onHi)}</div>
    </div>
  );
}
