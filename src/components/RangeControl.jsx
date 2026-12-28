// TASKS.csv #5946 — a model's Min / Max range: one line in the model's own colours with a handle at each end, grey outside the range, and the two values in boxes under it.
// The two handles are two sliders lying on each other (each with its own name and arrow keys), so nothing a slider does is lost. Used by VoxelRangeRow (Targeting, Geophysics).
import React from "react";
import VoxelRangeNumber from "./VoxelRangeNumber.jsx"; // TASKS.csv #1208
import { colorForVoxelValue } from "../lib/layers.js";
import { t as tr } from "../lib/i18n.js";

const STEPS = 24;
// the colours along the line, as the 3D view draws the values (a log model: along its log steps); a model with classes keeps their hard edges
export function rampOf(model, valueAt) {
  const at = Array.from({ length: STEPS + 1 }, (_, i) => colorForVoxelValue(model, valueAt(i / STEPS)));
  if (model.colorMode === "discrete") return at.slice(0, STEPS).map((c, i) => `${c} ${(100 * i) / STEPS}% ${(100 * (i + 1)) / STEPS}%`).join(", ");
  return at.join(", ");
}

// sliders: { min, max, step } in the slider's own scale, lo / hi there too; values: the numbers in the boxes; on*: what a handle or a box was moved to
export default function RangeControl({ model, unit = null, sliders, lo, hi, values, names, title, valueAt, onLoSlide, onHiSlide, onLo, onHi }) {
  const span = sliders.max - sliders.min || 1, share = (s) => 100 * Math.min(1, Math.max(0, (s - sliders.min) / span)), a = share(lo), b = share(hi);
  const slider = (which, value, onSlide) => <input type="range" data-end={which} min={sliders.min} max={sliders.max} step={sliders.step} value={value} title={title} aria-label={names[which]} aria-valuetext={`${Number(Number(values[which]).toPrecision(4))}${unit ? ` ${unit}` : ""}`} onChange={(e) => onSlide(Number(e.target.value))} />;
  const box = (which, label, onCommit) => <label className="tl-field"><span>{label}</span><div className="tl-box" dir="ltr"><VoxelRangeNumber value={values[which]} label={names[which]} onCommit={onCommit} />{unit && <i>{unit}</i>}</div></label>;
  return (
    <div className="tl-range">
      <div className="tl-range-line" dir="ltr" data-top={a > 50 ? "lo" : undefined /* both handles at the right end: the lower one is the one that can still move */}>
        <span aria-hidden="true" style={{ background: `linear-gradient(90deg, ${rampOf(model, valueAt)})` }}><i style={{ left: 0, width: `${a}%` }} /><i style={{ right: 0, width: `${100 - b}%` }} /></span>
        {slider("lo", lo, onLoSlide)}{slider("hi", hi, onHiSlide)}
      </div>
      <div className="tl-two" dir="ltr" /* under its handle, in Arabic too */>{box("lo", tr("Min"), onLo)}{box("hi", tr("Max"), onHi)}</div>
    </div>
  );
}
