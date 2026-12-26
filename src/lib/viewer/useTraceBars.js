// TASKS.csv #3943 — the 3D view's bars along the trace: the Mineralization layer's chosen minerals (its style's `bars`) and, when the Assays
// section draws as bars (the 'assay' style's `bars`), the shown elements instead of their markers. Each set is one mesh in its own group beside
// the hole groups, made again when its rows, choices or the hole traces change (tracesSeq), shown with its layer. Light drawing draws the first
// LIGHT_MAX_BARS of each set.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { MAX_BARS, LIGHT_MAX_BARS } from "../traceBarsData.js";
import { BAR_PX, BAR_GAP_PX } from "./traceBarsSize.js";
import { isLight } from "./lightDrawing.js";
import { tubeUniformsFor } from "./tubeShader.js";
import { CATEGORICAL_SAFE_COLORS } from "../layers.js";
import { assayHue, assayColorFor } from "../legendGroups.js";

const dispose = (m) => { m?.geometry?.dispose?.(); m?.material?.dispose?.(); };
export const barColour = (lane) => CATEGORICAL_SAFE_COLORS[lane % CATEGORICAL_SAFE_COLORS.length];

// custom: { layers, visible, styles } (#4008) — the numeric custom layers drawn as bars (each layer's style `bar`), in lanes after the minerals
// onBuilt() (#5823) — called when the bars were made or taken away: the highlight dims and copies those there are
// onLegend(groups) (#4196) — the custom layers' bar scale as a legend group ([] when none are drawn)
export function useTraceBars({ groupsRef, tracesRef, tracesSeq, mnlgy, mnlgyStyle, mnlgyOn, mnlgyShown, mnlgyColour, assays, assaySyms, assayStyle, assayClasses, assayOn, assayShown, assayElements, custom, lith, holes, onStripsOver, onLegend, onBuilt, holdRef }) {
  const groupRef = useRef(null);
  const ensure = () => {
    const parent = groupsRef.current?.holes?.parent;
    if (!parent) return null;
    if (!groupRef.current) { groupRef.current = new THREE.Group(); groupRef.current.name = "trace_bars"; }
    if (groupRef.current.parent !== parent) parent.add(groupRef.current);
    if (holdRef) holdRef.current = groupRef.current; // #4298 — the hover tooltip finds the bars here
    return groupRef.current;
  };
  const minChosen = mnlgyStyle?.bars, asOn = !!assayStyle?.bars;
  const customOn = custom ? Object.keys(custom.styles || {}).filter((k) => k.startsWith("custom:") && (custom.styles[k]?.bar || custom.styles[k]?.barFields?.length)).map((k) => k + (custom.styles[k].barFields || []).join(",")).join("|") + "#" + (custom.layers || []).map((l) => l.id + (custom.visible?.[l.id] === false ? "-" : "")).join(",") : "";
  const wantCustom = !!customOn.split("#")[0];
  // #5776 — the custom layers hidden inside the lithology tube: built again when they, the lithology or the shown holes change
  const stripsOn = !!(custom?.layers?.length && lith?.rows?.length && lith.on !== false);
  const stripKey = stripsOn ? custom.layers.map((l) => `${l.id}:${custom.visible?.[l.id] !== false}:${JSON.stringify(custom.styles?.[`custom:${l.id}`] ?? null)}`).join("|") + JSON.stringify(lith.style ?? null) : "";
  const wantMin = !!(minChosen?.length && mnlgyOn), wantAssay = !!(asOn && assayOn && assaySyms?.length);
  const drawn = wantMin || wantAssay || wantCustom || stripsOn;
  useEffect(() => {
    const g = ensure();
    if (!g) return undefined;
    while (g.children.length) dispose(g.children.pop());
    onLegend?.([]);
    onStripsOver?.([]);
    if (!drawn) { onBuilt?.(); return undefined; }
    let gone = false;
    // the bars' code (the mesh, its shader, the bar data) loads with the first bar chosen (startup size)
    Promise.all([import("./traceBars.js"), import("../traceBarsData.js"), wantCustom ? import("../customBars.js") : null, stripsOn ? import("./customStrips.js") : null]).then(([{ traceBarsMesh, shownLooks }, { mineralBars, assayBars, barLegendGroup }, cb, cs]) => {
    if (gone) return;
    const max = isLight() ? LIGHT_MAX_BARS : MAX_BARS;
    const lookOf = shownLooks(tracesRef.current, holes);
    let lanes = wantAssay ? Math.min(assaySyms.length, max) : 0; // the bar lanes in use, on any hole: the strips below stand after them
    const inLanes = (bars) => { for (const b of bars) if (b.lane >= lanes) lanes = b.lane + 1; };
    if (wantMin) {
      const { bars } = mineralBars(mnlgy, minChosen, { shown: mnlgyShown, max }); inLanes(bars);
      const ids = minChosen.slice(0, max), m = traceBarsMesh(bars, lookOf, (lane) => (mnlgyColour ? mnlgyColour(ids[lane], lane) : barColour(lane)));
      if (m) { m.name = "mnlgy_bars"; g.add(m); }
    }
    if (wantCustom && cb) { // #4008 — numeric custom layers: a lane each, after the minerals
      const first = wantMin ? Math.min(minChosen.length, max) : 0, lay = cb.barLanes(custom.layers, custom.visible, custom.styles, Math.max(0, max - first)), { bars, scale } = cb.customBars(lay, { laneStart: first });
      inLanes(bars);
      const colourOf = (lane) => { const s = scale.find((x) => x.lane === lane) || scale[0]; return s ? cb.customBarColour(s.layer, s.lane, custom.styles, s.field) : barColour(lane); };
      const m = traceBarsMesh(bars, lookOf, colourOf); // #4196: a lane is a layer's field
      if (m) { m.name = "custom_bars"; m.userData.barLanes = scale; g.add(m); } // barLanes: what a click on a lane names (#4298)
      if (scale.length) onLegend?.([barLegendGroup("custom_bars", "Custom layer bars", scale, (id) => colourOf(scale.find((x) => x.id === id).lane))]);
    }
    if (cs) { // #5776 — after the bar lanes, outside the lithology tube
      const { bars, over } = cs.customStrips({ customLayers: custom.layers, visible: custom.visible, styles: custom.styles, lith, holes, max: isLight() ? cs.LIGHT_MAX_STRIPS : cs.MAX_STRIPS });
      const m = traceBarsMesh(bars, lookOf, (lane, b) => b.colour, { width: cs.STRIP_PX, gap: cs.STRIP_GAP_PX, base: lanes * (BAR_PX + BAR_GAP_PX), clear: cs.lithRadius(lith), tube: tubeUniformsFor("litho") });
      if (m) { m.name = "custom_strips"; g.add(m); }
      onStripsOver?.(over);
    }
    if (wantAssay) {
      const { bars } = assayBars(assays, assaySyms, { shown: assayShown, max });
      const m = traceBarsMesh(bars, lookOf, (lane, b) => { const s = assaySyms[lane], st = assayClasses?.[s]; return st?.breaks?.length ? assayColorFor(b.v, 0, st) : assayHue(s, assayElements); }); // #5719: the holes' class colours; lane: the element's place among those chosen
      if (m) { m.name = "assay_bars"; g.add(m); }
    }
    onBuilt?.();
    }).catch(() => { /* offline chunk: no bars */ });
    return () => { gone = true; };
  }, [mnlgy, minChosen, mnlgyOn, assays, assaySyms, asOn, assayOn, assayElements, assayClasses, tracesSeq, customOn, custom?.layers, stripKey, stripsOn && lith.rows, drawn && holes]); // the shown / colour callbacks are read when it builds
  useEffect(() => () => { const g = groupRef.current; if (!g) return; while (g.children.length) dispose(g.children.pop()); g.parent?.remove(g); }, []);
}
