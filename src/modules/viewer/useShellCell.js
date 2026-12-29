// TASKS.csv #5932 — the cell an untouched Grade shell would run at, worked out while the pane is open, by the run's own rule (lib/viewer/shellCell.js) on the run's own samples: the
// model area, the QC inserts, the unsampled metres, the composites and the domain, as modellingRuns.js runNumericModel reads them. In slices, 250 ms after the last change
// (lib/previewJob.js); the samples are placed once per element and data settings. Nothing is built or written.
import { useRef, useSyncExternalStore } from "react";
import { usePreviewJob, PREVIEW_SLICE } from "../../lib/usePreviewJob.js";
import { subscribe, getVersion } from "../../lib/unsampledChoices.js";
import { compositeDownholeSliced, samplePointsSliced } from "../../lib/compositeSliced.js";
import { rawSampleIntervals } from "../../lib/geochem.js";
import { desurveyHole } from "../../lib/desurvey.js";
import { excludeQAQC } from "../../lib/qaqc.js";
import { restrictRowsToHoles } from "../../lib/modelArea.js";
import { findNumericSource, sourceAssays } from "../../lib/numericSources.js";
import { resolveUnsampled } from "../../components/UnsampledChoice.jsx";
import { flatSearchTrend } from "../../lib/estimationShape.js";
import { trendBasis, trendScales } from "../../lib/trend.js";
import { anisoWarpPoint } from "../../lib/viewer/geomathModelling.js";
import { pointInDomain } from "../../lib/viewer/faultSide.js";

// the run's placed samples; null: the unsampled metres must be asked about first (anyway: placed without them, not kept: enough for the ore, #5990). placed: { key, points }, kept while o.samplesKey has not changed
export async function shellSamples(o, { signal = null, placed = {}, anyway = false } = {}) {
  if (placed.key === o.samplesKey && placed.points) return placed.points;
  const { layers, customLayers, collars, visibleHoles } = o, src = findNumericSource(o.symbol, { layers, customLayers, logValidRange: o.logValidRange }), read = src ? sourceAssays(src, { layers, customLayers }) : null, sym = src ? src.symbol : o.symbol;
  const units = src ? Object.fromEntries(read.assayElements.map((e) => [e.symbol, e.unit])) : o.elementUnits, unit = units[sym] || "ppm", cap = o.capValue > 0 ? o.capValue : null;
  const inHoles = (rows) => (o.modelArea === "checked" ? restrictRowsToHoles(rows, visibleHoles) : rows), all = inHoles(src ? read.assays : o.assays);
  let rows = o.includeQAQC ? all : excludeQAQC(all), keep = true;
  if (!src) {
    const fill = resolveUnsampled("gradeShell", { assays: rows, collars: inHoles(collars), symbol: sym, unit, elementUnits: units, logCtx: { layers, customLayers, logValidRange: o.logValidRange } });
    if (!fill.ready && !anyway) return null;
    keep = fill.ready; if (keep) rows = fill.apply(rows).assays;
  }
  const slices = { signal, rowsPerSlice: PREVIEW_SLICE };
  const intervals = o.useComposites ? await compositeDownholeSliced(rows, sym, unit, units, { length: o.compositeLength, minCoverage: o.minCoverage, capValue: cap }, slices) : rawSampleIntervals(rows, sym, unit, units, { capValue: cap }).intervals;
  let points = (await samplePointsSliced(intervals, collars, o.survey, desurveyHole, o.desurveyMethod, slices)).points;
  const at = o.originRef?.current || { x: 0, y: 0, z: 0 };
  if (o.domain) points = points.filter((p) => pointInDomain({ x: p.x - at.x, y: p.z - at.z, z: -(p.y - at.y) }, o.domain, o.implicitMeshesRef.current));
  if (keep) { placed.key = o.samplesKey; placed.points = points; }
  return points;
}

// o: the pane's data and settings (symbol: the element or a log's key; trend: the one chosen for grade shells); placed: { key, points }, the last samples placed, kept when o.samplesKey has not changed
// -> null (nothing to run, or the run would ask first) or { cell, height (null: a cube), by: "spacing" | "thin" | "budget" | null, spacingM, thickM, wanted: the cell before the budget, needed: its blocks, budget }
export async function plannedShellCell(o, { signal = null, placed = {} } = {}) {
  const { cutoff, trend } = o, src = findNumericSource(o.symbol, { layers: o.layers, customLayers: o.customLayers, logValidRange: o.logValidRange });
  const points = await shellSamples(o, { signal, placed });
  if (!points) return null;
  if (!points.some((p) => p.value >= cutoff)) return null;
  const { chooseShellCell } = await import("../../lib/viewer/shellCell.js");
  if (signal?.aborted) return null;
  const flat = trend ? null : flatSearchTrend(o.searchRadius, o.flatReach, ""), t = trend || flat, scales = t && trendScales(t), basis = t && trendBasis(t);
  const mean = (k) => points.reduce((s, p) => s + p[k], 0) / points.length, centre = t && { x: mean("x"), y: mean("y"), z: mean("z") };
  const c = chooseShellCell({ points, gridPoints: t ? points.map((p) => anisoWarpPoint(p, centre, basis, scales)) : points, cutoff, height: o.height, searchM: o.searchRadius, padM: o.padding,
    anisotropy: t ? { enabled: true, flat: !!flat, trend: t, scales } : { enabled: false }, envelope: o.shellMode !== "tight" && !t && !src?.logScale, budget: o.budget });
  return { cell: c.cs, height: c.cz, by: c.by, spacingM: c.spacingM, thickM: c.thinCells?.thickM, wanted: c.wantCell, needed: c.neededAtWant, budget: o.budget };
}

// the samples the pane's previews share: { key, placed } for shellSamples (#5990: the surface through the ore is made from them too)
export function useShellSamples(o) {
  const unsampled = useSyncExternalStore(subscribe, getVersion);
  const seen = useRef({ of: [], seq: 0 }), of = [o.assays, o.collars, o.survey, o.layers, o.customLayers, o.visibleHoles, o.domain, o.logValidRange]; // by identity
  if (of.some((x, i) => x !== seen.current.of[i])) seen.current = { of, seq: seen.current.seq + 1 };
  const placed = useRef({});
  const samplesKey = JSON.stringify([o.symbol, seen.current.seq, unsampled, o.modelArea, o.desurveyMethod, !!o.includeQAQC, o.useComposites, o.compositeLength, o.minCoverage, o.capValue > 0 ? o.capValue : null]);
  return { key: samplesKey, placed: placed.current };
}

export function useShellCell({ enabled, samples, ...o }) {
  const samplesKey = samples.key;
  const key = o.symbol && Number.isFinite(o.cutoff) && o.collars?.length ? JSON.stringify([samplesKey, o.cutoff, o.height, o.flatReach, o.searchRadius, o.padding, o.trend, o.shellMode, o.budget]) : null;
  const job = usePreviewJob(key, null, async (_a, signal) => ({ of: samplesKey, plan: await plannedShellCell({ ...o, samplesKey }, { signal, placed: samples.placed }) }), { enabled });
  return job.result?.of === samplesKey && job.state?.status !== "failed" ? job.result.plan : null; // another element's or project's: not this one's
}
