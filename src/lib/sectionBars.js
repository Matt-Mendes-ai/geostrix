// TASKS.csv #4002 — the bars along the trace (#3943) in the section window: the 3D view's chosen minerals as lanes beside each hole and, when the
// 3D view draws the assays as bars, the section's grade bars (#392) in the same look (each element its own hue, the 3D view's scale: its full bar
// at the project's 98th percentile). Same choices, colours and scale as the 3D view, so a bar reads the same in both; nothing when the 3D view
// draws no bars. Pure: sectionPayload.js calls it, SectionWindow's SectionSVG draws the result and its key lists keyRows.
import { MAX_BARS, mineralBars, assayBarScale, mineralBarColour } from "./traceBarsData.js";
import { holeIvKey } from "./depthKey.js"; // TASKS.csv #5745
import { customBars, customBarColour } from "./customBars.js"; // TASKS.csv #4008

const fmt = (v) => String(+Number(v).toPrecision(3));
const scaleText = (s) => (s.flag ? "▮ = present" : `▮ = ${fmt(s.full)}${s.unit ? ` ${s.unit}` : ""}`); // a 0 / 1 flag lane: present (#4196)

// mnlgy: { rows, chosen, on, shown(row), codeColour(code) } -> the 3D view's Mineralization bars on the holes in holeIds, clipped by clip(hole, from, to)
// to the runs inside the buffer; assay: { on, rows, syms, units, hue(sym), shown(sym) } -> each drawn element's lane, colour and full bar.
// -> { mineralBars: { bars: [{ hole_id, from, to, lane, f, v }], lanes: [{ id, label, colour, full, unit }] } | null, assayLanes: { [sym]: { lane, colour, full, unit } } | null, keyRows }
// custom (#4008): { layers: the numeric custom layers drawn as bars, styles } -> lanes after the minerals, each its own colour and unit (a shared scale where units match)
export function sectionBarSets({ holeIds, clip = null, mnlgy = null, assay = null, custom = null, mineralTitle = "Mineralization" }) {
  const keyRows = [];
  let mineral = null, assayLanes = null;
  const chosen = Array.isArray(mnlgy?.chosen) ? mnlgy.chosen.slice(0, MAX_BARS) : [];
  if (mnlgy?.on && chosen.length) {
    // the scale from every row (as the 3D view's legend), the bars only on this section's holes
    const { bars, scale } = mineralBars(mnlgy.rows, chosen, { shown: (r) => holeIds.has(r?.hole_id) && (!mnlgy.shown || mnlgy.shown(r)) });
    if (scale.length) {
      const lanes = scale.map((s, i) => ({ ...s, colour: mineralBarColour(s.id, i, mnlgy.codeColour) }));
      const kept = clip ? bars.flatMap((b) => clip(b.hole_id, b.from, b.to).map(([from, to]) => ({ ...b, from, to }))) : bars;
      mineral = { bars: kept, lanes };
      for (const l of lanes) keyRows.push([`${mineralTitle} bars: ${l.label} ${scaleText(l)}`, l.colour]);
    }
  }
  if (custom?.layers?.length) {
    const laneStart = mineral ? mineral.lanes.length : 0, { bars, scale } = customBars(custom.layers, { laneStart, shown: (h) => holeIds.has(h) });
    if (scale.length) {
      const lanes = scale.map((s) => ({ id: s.id, label: s.label, full: s.full, unit: s.unit, flag: s.flag, colour: customBarColour(s.layer, s.lane, custom.styles, s.field) })); // #4196: a lane is a layer's field
      const kept = clip ? bars.flatMap((b) => clip(b.hole_id, b.from, b.to).map(([from, to]) => ({ ...b, from, to }))) : bars;
      // the lanes of the layers that drew nothing are left out, so lane numbers stay the position in `lanes`
      const at = new Map(scale.map((s, i) => [s.lane, laneStart + i]));
      const placed = kept.map((b) => ({ ...b, lane: at.get(b.lane) }));
      mineral = { bars: [...(mineral?.bars || []), ...placed], lanes: [...(mineral?.lanes || []), ...lanes] };
      for (const l of lanes) keyRows.push([`Custom layer bars: ${l.label} ${scaleText(l)}`, l.colour]);
    }
  }
  if (assay?.on && assay.syms?.length) {
    const scale = assayBarScale(assay.rows, assay.syms, assay.units || {});
    if (scale.length) {
      assayLanes = Object.fromEntries(scale.map((s, lane) => [s.id, { lane, colour: assay.classed?.(s.id) ? null /* #5719: the point's class colour */ : assay.hue(s.id), full: s.full, unit: s.unit }]));
      // the key in the unit the classes are said in (#5679); the lanes keep the stored scale the bars are drawn from
      for (const s of scale) { const u = assay.shown?.(s.id); keyRows.push([`Assay bars: ${s.label} ${scaleText(u ? { full: u.conv(s.full), unit: u.unit } : s)}`, assayLanes[s.id].colour || "#6b7280"]); }
    }
  }
  return { mineralBars: mineral, assayLanes, keyRows };
}

// TASKS.csv #4008 — the intervals a section draws: the tubes plus the intervals that carry bars and no tube (a Mineralization layer with every
// code off draws bars only). Distinct (hole, from, to), so a tube and its bars count once. -> number
export function drawnIntervalCount(intervals, mineralBars) {
  const seen = new Set((intervals || []).map(holeIvKey));
  let n = (intervals || []).length;
  for (const b of mineralBars?.bars || []) { const k = holeIvKey(b); if (!seen.has(k)) { seen.add(k); n++; } }
  return n;
}

// the section's assay points (buildSectionPayload's { assay: { sym, value, idx } }) drawn as the 3D view's bars: only the elements with a lane,
// in that lane, in its class colour (the element's hue when it has no classes), f = value / full (capped at 1). Other points pass unchanged.
export function withAssayBarLook(points, assayLanes) {
  if (!assayLanes) return points;
  return points.flatMap((p) => {
    if (!p.assay) return [p];
    const L = assayLanes[p.assay.sym];
    if (!L) return [];
    return [{ ...p, color: L.colour || p.color, assay: { ...p.assay, idx: L.lane, f: Math.min(1, Math.max(0, p.assay.value / L.full)) } }];
  });
}
