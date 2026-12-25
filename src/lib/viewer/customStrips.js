// TASKS.csv #5776 (Matt, 2026-12-25) — a custom layer of lengths thinner than the lithology tube was inside it and could not be seen. While it is
// hidden so, its lengths are drawn as a narrow strip beside the hole, coded by the layer's colours (the bar drawing, traceBars.js). A layer that
// already shows (a mineral log over the rock, a wider style, bars on) stays as it is; so does everything while Lithology is off or see-through.
// Pure (no three.js).
import { resolveLayerStyle } from "../layerStyle.js";
import { customColour } from "../customColour.js";
import { isMineralLayer, notDrawn, LOG_RADIUS } from "../mineralLog/names.js";
import { rowsOf } from "../rowTable.js";
import { LAYER_META } from "../layers.js";

export const STRIP_PX = 8, STRIP_GAP_PX = 6;
export const MAX_STRIPS = 6, LIGHT_MAX_STRIPS = 3;
const TUBE = 1.6; // drillholeScene.js: a custom interval's radius (m) at size 1

// the lithology tube's radius in metres when it can hide a layer, else 0
export function lithRadius({ rows, on, style }) {
  if (on === false || !rows?.length) return 0;
  const st = resolveLayerStyle(style, "interval");
  return st.opacity < 1 ? 0 : LAYER_META.litho.radius * st.size;
}

// the custom layers inside that tube, in the layer list's order
export function hiddenLayers(customLayers, visible, styles, R) {
  if (!(R > 0)) return [];
  return (customLayers || []).filter((l) => {
    if (visible?.[l.id] === false) return false;
    const st = styles?.[`custom:${l.id}`];
    if (st?.bar || st?.barFields?.length) return false; // already beside the hole, as bars
    if ((isMineralLayer(l) ? LOG_RADIUS : TUBE) * resolveLayerStyle(st, "interval").size > R) return false;
    const rows = rowsOf(l.rows);
    return !!rows?.some((r) => r.to != null && !isNaN(r.to));
  });
}

// -> { bars: [{ hole_id, from, to, lane, f: 1, colour, v, layer }], over: [ids left out: no lane for them] }
export function customStrips({ customLayers, visible, styles, lith, holes, max = MAX_STRIPS }) {
  const all = hiddenLayers(customLayers, visible, styles, lithRadius(lith));
  const bars = [];
  if (all.length) {
    const logged = new Set();
    for (const r of rowsOf(lith.rows) || []) logged.add(r.hole_id); // a hole with no lithology hides nothing
    all.slice(0, max).forEach((layer, lane) => {
      const st = styles?.[`custom:${layer.id}`], color = resolveLayerStyle(st, "interval").color, log = isMineralLayer(layer);
      for (const row of rowsOf(layer.rows)) {
        if (row.to == null || isNaN(row.to) || !logged.has(row.hole_id) || holes?.[row.hole_id] === false) continue;
        if (log && notDrawn(st, row)) continue;
        bars.push({ hole_id: row.hole_id, from: row.from, to: row.to, lane, f: 1, colour: color || row.modelColor || customColour(layer, styles, row), v: row.value, layer });
      }
    });
  }
  return { bars, over: all.slice(max).map((l) => l.id) };
}
