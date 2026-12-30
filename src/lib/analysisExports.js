// TASKS.csv #1083 / #1017 — the rows of the analysis-panel CSVs, moved out of their dialogs so a Node test can check
// them: QAQC (standards, blanks, duplicates), grade statistics, surface-sample thresholds, the correlation matrix, the
// isocon mass balance and the project report. Pure: results in, CSV rows out (toExportCsv in tabular.js writes them).
// The provenance stamps stay with the dialogs, which know the settings.
import { oxideColumn, unitInName } from "./oxideColumn.js"; // TASKS.csv #6037
import { valueIn } from "./geochem.js";
import { robustZ, isLowRule, thresholdVerdict, UNRANKED } from "./thresholds.js"; // isLowRule: TASKS.csv #5137; the verdict: #6018, the anomaly map's
// #5137 (GS-474) — a depletion rule (#3173) flags the low side, as the table and the anomaly map do: at or below its threshold
// #5148 (GS-485) — below detection by the row's own flag (a drill '<' qualifier or a surface bdl list: isBelowDetection, the rule the pane
// counts by), or 'inferred' on the file's censoring floor (floor: half a limit substituted in the file, #1520 — a guess)
const bdlCell = (r, symbol, v, floor) => (isBelowDetection(r, symbol) ? "yes" : floor > 0 && Math.abs(v - floor) <= floor * 1e-9 ? "inferred" : "");
// #6018 — the result as the lab wrote it, where the number beside it stands in for a limit
const statedCell = (r, symbol, v) => ({ "<": `<${reportedLimit(v, 12)}`, ">": `>${+Number(v).toPrecision(12)}` })[qualifierOf(r, symbol)] || "";
import { collarsWithFirstStation, attFromText } from "./collarAttrExport.js"; // TASKS.csv #3623
import { csvNumber } from "./cutoffTable.js"; // TASKS.csv #4928
import { CANT_JUDGE, pairVerdict, pairSide, pairRpd } from "./qaqc.js"; // TASKS.csv #6020
import { isBelowDetection, qualifierOf } from "./assayFlags.js"; // TASKS.csv #5148
import { reportedLimit } from "./detectionLimit.js";
import { ASSAY_READING_RULES } from "./provenance.js"; // TASKS.csv #5155
import { LAYER_META } from "./layers.js";
import { lengthOf } from "./rowTable.js";
import { rowsRefOf } from "./tableFields.js";
import { tieOf } from "./localGridTie.js"; // TASKS.csv #6090
import { collarGridName } from "./gridName.js";

// QAQC — a standard's series, the blanks, the duplicate pairs
export function qaqcStandardRows(points, standardId, symbol) {
  return points.map((p) => ({ standard: standardId, hole_id: p.hole_id, from: p.from, to: p.to, [symbol]: p.value, ...(p.q ? { qualifier: `${p.q}${p.bound}` } : {}), outside_2sd: p.outside2sd, outside_3sd: p.outside3sd, ...(p.unresolved ? { result: CANT_JUDGE } : {}) }));
}
export function qaqcBlankRows(blanks, symbol, limit) {
  // TASKS.csv #2772 — a blank judged against its own method's limit says the method and that limit
  return blanks.map((b) => ({ hole_id: b.hole_id, from: b.from, to: b.to, [symbol]: b.value, ...(b.below ? { qualifier: `<${2 * b.value}` } : b.above ? { qualifier: `>${b.value}` } : {}) /* #4718 */, ...(b.method !== undefined ? { method: b.method ?? "main column" } : {}), threshold: b.limit !== undefined ? b.limit : limit, flagged: b.unresolved ? CANT_JUDGE : b.flagged }));
}
// TASKS.csv #5846 — the oxide totals outside the tolerance (out: outsideTolerance's list), and the head lines that say how they were judged
export function qaqcTotalsRows(out, lo) {
  return out.map(({ a, total }) => ({ hole_id: a.hole_id, from: a.from, to: a.to, sample_id: a.sample_id ?? "", total_pct: csvNumber(total), outside: lo !== "" && total < Number(lo) ? "below" : "above" }));
}
export function qaqcTotalsStamp({ res, majors, out, lo, hi, excluded = 0 }) {
  return [
    `Oxide total: the sum of ${majors.map((m) => m.oxide).join(", ")} in wt% (LOI and minor oxides not in it)`,
    `Samples listed: ${out.length} of ${res.n} sample(s) with every major oxide | tolerance: ${[lo !== "" && `below ${lo} %`, hi !== "" && `above ${hi} %`].filter(Boolean).join(" or ")}`,
    [res.incomplete && `${res.incomplete} sample(s) missing at least one major have no total`, excluded && `${excluded} excluded sample(s) left out`].filter(Boolean).join("; "),
  ];
}
// kindLabels: duplicate type -> its name; limitOf(d): the RPD limit for that pair's type
export function qaqcDuplicateRows(dups, kindLabels, limitOf) {
  return dups.map((d) => { const said = pairVerdict(d, limitOf(d)); return { original_hole: d.original_hole, duplicate_hole: d.duplicate_hole, from: d.from, to: d.to, original_value: pairSide(d, 1), duplicate_value: pairSide(d, 2) /* #5479 */, rpd_pct: pairRpd(d, limitOf(d), 2), duplicate_type: kindLabels[d.kind], rpd_limit_pct: limitOf(d), counted: said === "pass" || said === "fail", within_limit: said === "unresolved" ? CANT_JUDGE /* #6020 */ : said === "pass" }; });
}

// Grade statistics per domain — TASKS.csv #1099: the unit in the column names. label(key): a domain's name.
export function gradeStatsRows(groups, { unit, label = (k) => k, weighted }) {
  const u = unitInName(unit);
  return groups.map((g) => ({
    domain: label(g.key),
    n: g.stats.n, [`mean_${u}`]: csvNumber(g.stats.mean), ...(weighted && g.plainMean != null ? { [`mean_unweighted_${u}`]: csvNumber(g.plainMean) } : {}) /* #3576 */, [`median_${u}`]: csvNumber(g.stats.median),
    [`stdev_${u}`]: csvNumber(g.stats.stdev), cv_pct: g.stats.cv == null ? "" : g.stats.cv.toFixed(1),
    [`min_${u}`]: csvNumber(g.stats.min), [`max_${u}`]: csvNumber(g.stats.max), [`q1_${u}`]: csvNumber(g.stats.q1), [`q3_${u}`]: csvNumber(g.stats.q3),
    basis: weighted ? "length-weighted (assay interval length)" : "unweighted arithmetic",
  }));
}

// TASKS.csv #5155 (Codex audit 40, GS-492) — the source lines of Grade statistics' CSV stamp. A numeric layer (density, a log) is stamped as
// itself, its field, unit, valid range and despike; the assay QA/QC count and the lab reading rules belong to the assay path only (a density
// analysis had been stamped 'drillhole assays' with both). log: { layer, field, validRange, outOfRange, despikeM, pointRows, pointSupport } or
// null; element: the element and its unit as the dialog labels it. -> { element: [the line before the basis], samples: [the lines after it] }
export function gradeStatsSourceLines({ source, element, domains, log = null, includeQAQC = false, qaqcExcluded = 0 }) {
  if (log) {
    const end = (v) => (Number.isFinite(v) ? String(v) : "…");
    const range = log.validRange ? `valid range ${end(log.validRange[0])} to ${end(log.validRange[1])}${log.outOfRange ? `, ${log.outOfRange} readings outside it left out` : ""}` : "no valid range set";
    return {
      element: [`Element: ${element} | source: numeric layer '${log.layer}', field ${log.field} | domains: ${domains}`],
      samples: [
        `Readings: ${range}; ${log.despikeM > 0 ? `despiked over ${log.despikeM} m` : "not despiked"}${log.pointRows ? `; ${log.pointRows} depth-only readings given ${log.pointSupport} m of core each` : ""}`,
        "Samples: the layer's readings as intervals, overlapping or repeated intervals counted once; negative readings kept as values",
      ],
    };
  }
  return {
    element: [`Element: ${element} | source: ${source === "surface" ? "surface samples (one sample = weight 1)" : "drillhole assays"} | domains: ${domains}`],
    samples: source === "surface" ? [] : [
      `QAQC inserts: ${includeQAQC ? "INCLUDED" : `excluded (${qaqcExcluded} rows)`}`,
      "Samples: resolved assay segments as compositing uses them (overlapping or repeated intervals counted once, exact duplicates dropped, negative lab codes not assayed)",
      ASSAY_READING_RULES,
    ],
  };
}

// Surface-sample thresholds: every sample with a positive value, its population, robust z, threshold and verdict.
// pops: populations() output; keyOf(sample): its population key; method / methodLabel: the threshold rule.
export function thresholdRows(samples, { symbol, unit, units, pops, keyOf, method, methodLabel, floor = null }) { // floor: #5148
  const byKey = new Map(pops.map((p) => [p.key, p]));
  return samples.map((s) => {
    const v = valueIn(s, symbol, unit, units);
    if (!(v > 0)) return null;
    const p = byKey.get(keyOf(s));
    const t = p?.cand.values[method] ?? null, z = p ? robustZ(v, p.summary) : null, said = thresholdVerdict(v, isBelowDetection(s, symbol), t, isLowRule(method));
    return { sample_id: s.sample_id, x: s.x, y: s.y, medium: s.medium, population: p ? p.key : "", [oxideColumn(symbol, unit) || `${symbol}_${unit}`]: v, [oxideColumn(symbol, unit, "reported") || `${symbol}_reported`]: statedCell(s, symbol, v), below_detection: bdlCell(s, symbol, v, floor),
      robust_z: z == null || said === UNRANKED ? "" : z.toFixed(2), threshold: t == null ? "" : t, rule: methodLabel, anomalous: said };
  }).filter(Boolean);
}

// TASKS.csv #2196 — the drill-assay version: one row per interval with its length (the weight)
export function drillThresholdRows(assays, { symbol, unit, units, pops, keyOf, method, methodLabel, floor = null }) { // floor: #5148
  const byKey = new Map(pops.map((p) => [p.key, p]));
  return assays.map((a) => {
    const v = valueIn(a, symbol, unit, units);
    if (!(v > 0)) return null;
    const p = byKey.get(keyOf(a));
    const t = p?.cand.values[method] ?? null, z = p ? robustZ(v, p.summary) : null, len = Number(a.to) - Number(a.from), said = thresholdVerdict(v, isBelowDetection(a, symbol), t, isLowRule(method));
    return { hole_id: a.hole_id, from: a.from, to: a.to, length_m: Number.isFinite(len) ? Math.round(len * 1000) / 1000 : "", population: p ? p.key : "", [oxideColumn(symbol, unit) || `${symbol}_${unit}`]: v, [oxideColumn(symbol, unit, "reported") || `${symbol}_reported`]: statedCell(a, symbol, v), below_detection: bdlCell(a, symbol, v, floor),
      robust_z: z == null || said === UNRANKED ? "" : z.toFixed(2), threshold: t == null ? "" : t, rule: methodLabel, weighting: "length", anomalous: said };
  }).filter(Boolean);
}

// Correlation matrix: r to 3 dp (blank where too few pairs), then the pairwise n block
export function correlationRows(symbols, matrix, belowOf = () => 0) { // belowOf(a, b): the pairs of n with a below-detection value (#6021)
  const rows = symbols.map((a) => {
    const row = { element: a };
    symbols.forEach((b) => { row[b] = matrix[a][b].r == null ? "" : matrix[a][b].r.toFixed(3); });
    return row;
  });
  const nRows = symbols.map((a) => { const row = { element: `n: ${a}` }; symbols.forEach((b) => { row[b] = matrix[a][b].n; }); return row; });
  const detectedRows = symbols.map((a) => { const row = { element: `n detected: ${a}` }; symbols.forEach((b) => { row[b] = matrix[a][b].n - belowOf(a, b); }); return row; });
  return { rows, nRows, detectedRows };
}

// Isocon mass balance, one row per element
export function isoconRows(table) {
  return table.map((r) => ({
    element: r.symbol, precursor_ppm: r.precursor.toFixed(3), ...(r.precursorN != null ? { precursor_n: r.precursorN } : {}), altered_ppm: r.altered.toFixed(3), ...(r.alteredN != null ? { altered_n: r.alteredN } : {}), // n: #2348
    ratio_altered_precursor: r.ratio.toFixed(4), mass_change_pct: r.pct.toFixed(1), used_as_immobile: r.isImmobile ? "yes" : "no",
  }));
}

// TASKS.csv #5647 — the metres of a set of intervals counted once, and how many repeat or overlap an earlier one of their hole (nothing is removed)
export function sampleCoverage(rows) {
  const byHole = new Map();
  for (const r of rows || []) {
    const a = Number(r.from), b = Number(r.to);
    if (!Number.isFinite(a) || !Number.isFinite(b) || !(b > a)) continue;
    const k = String(r.hole_id);
    (byHole.get(k) || byHole.set(k, []).get(k)).push([a, b]);
  }
  let covered = 0, overlaps = 0;
  for (const list of byHole.values()) {
    list.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    let end = -Infinity;
    for (const [a, b] of list) {
      if (a < end - 1e-9) overlaps++;
      covered += Math.max(0, b - Math.max(a, end));
      end = Math.max(end, b);
    }
  }
  return { covered: +covered.toFixed(6), overlaps };
}

// TASKS.csv #405/#339 — end of hole: the deeper of the collar length and the last survey station. #5647 — differs: it is not the collar's own length
export function holeDepths(collars, survey) {
  const last = new Map();
  for (const s of survey || []) if (Number.isFinite(s.depth)) { const k = String(s.hole_id); if (!(last.get(k) >= s.depth)) last.set(k, s.depth); }
  return (collars || []).map((c) => {
    const s = last.get(String(c.hole_id)), len = Number.isFinite(c.length) ? c.length : null;
    const used = len == null && s == null ? null : Math.max(len ?? 0, s ?? 0);
    return { used, differs: used != null && used !== len };
  });
}

// The project report: sections of plain rows (arrays), each under a [TITLE] line ("=== TITLE ===" until #1083: a
// leading "=" is a formula to a spreadsheet, so the CSV writer had to escape it as '=== ...). report: { totalMetres, layerCounts, assayStats, surfaceStats,
// mediumCounts, qaqcExcluded }; generated: the timestamp text.
// TASKS.csv #5964 — the layers logged down the holes that hold rows, the project's own (a gamma log, a table loaded as a custom layer) with the built-in ones.
// Surface samples, rasters, maps and survey points are none of them: the report called the number "Layers with data".
export function drillLogLayers(layers, customLayers) {
  return [...Object.keys(LAYER_META).filter((k) => k !== "geophys_pts").map((k) => ({ key: k, label: LAYER_META[k].label, count: lengthOf(layers?.[k]) || 0 })),
    ...(customLayers || []).map((l) => ({ key: l.id, label: l.name, count: lengthOf(rowsRefOf(l)) || 0 }))].filter((l) => l.count > 0);
}
// TASKS.csv #6090 — what the report's coordinates are in. project.epsg is only the placeholder (3156) until somebody chooses a system (crsSet), so it is written
// only then; else the local grid by the name the Layout page prints (#2306), with the system it is tied to on a row of its own. Export text: English.
function coordinateRows(project, collars) {
  if (project.crsSet !== false) return [["EPSG", project.epsg ?? ""]];
  const name = String(project.localGrid?.name || collarGridName(collars) || "").trim(), tie = tieOf(project);
  return [["EPSG", ""], ["Coordinate system", name ? `local grid: ${name}` : project.localGrid ? "local grid" : "not set"], ...(tie ? [["Grid tied to", `EPSG:${tie.epsg}`]] : [])];
}
export function projectReportRows({ project, collars: collarsIn, survey, surfaceSampleCount, report, generated }) {
  const rows = [], collars = collarsWithFirstStation(collarsIn, survey); // #3623 — an azimuth / dip the collar lacks comes from its first survey station
  rows.push(["[PROJECT]"]);
  rows.push(["Name", project.name || "Untitled project"]);
  rows.push(...coordinateRows(project, collars)); // #6090
  rows.push(["Generated", generated]);
  rows.push(["Drillholes", collars.length]);
  rows.push(["Total metres drilled", report.totalMetres.toFixed(1)]);
  rows.push(["Surface samples", surfaceSampleCount]);
  rows.push([]);

  rows.push(["[DRILLHOLES]"]);
  const attFrom = collars.some((c) => c._attFrom);
  const depths = holeDepths(collars, survey), marked = depths.some((d) => d.differs); // #5647 — the depths the total adds, where one is not the length
  rows.push(["hole_id", "x", "y", "z", "azimuth", "dip", "length", ...(marked ? ["depth_used", "depth_note"] : []), ...(attFrom ? ["attitude_from"] : [])]);
  collars.forEach((c, i) => rows.push([c.hole_id, c.x, c.y, c.z, c.azimuth ?? "", Number.isFinite(c.dip) ? -c.dip : "", c.length ?? "", ...(marked ? [depths[i].used ?? "", depths[i].differs ? "not the collar length" : ""] : []), ...(attFrom ? [attFromText(c)] : [])])); // #1033 — dip negative = down, as imported
  rows.push([]);

  if (report.layerCounts.length) {
    rows.push(["[DRILLHOLE LOG LAYERS]"]); // #5964
    rows.push(["Layer", "Rows"]);
    report.layerCounts.forEach((l) => rows.push([l.label, l.count]));
    rows.push([]);
  }

  if (report.assayStats.length) {
    rows.push(["[ASSAY STATISTICS (length-weighted mean; QAQC inserts excluded; all domains combined; not composited or capped)]"]);
    rows.push(["QAQC rows excluded", report.qaqcExcluded]);
    rows.push(["Element", "Unit", "n", "Sum of sample lengths (m)", "Metres covered once", "Repeated or overlapping intervals", "Length-weighted mean", "Min", "Max", "Intervals without a usable length (not in the mean)"]);
    report.assayStats.forEach((s) => rows.push([s.symbol, s.unit, s.n, s.metres, s.covered ?? "", s.overlaps ?? "", s.mean, s.min, s.max, s.noLength]));
    rows.push([]);
  }

  if (Object.keys(report.mediumCounts).length) {
    rows.push(["[SURFACE SAMPLES BY MEDIUM]"]);
    rows.push(["Medium", "Count"]);
    Object.entries(report.mediumCounts).forEach(([m, n]) => rows.push([m, n]));
    rows.push([]);
  }

  if (report.surfaceStats.length) {
    rows.push(["[SURFACE SAMPLE STATISTICS (unweighted mean; all media combined)]"]);
    rows.push(["Element", "Unit", "n", "Mean", "Min", "Max"]);
    report.surfaceStats.forEach((s) => rows.push([s.symbol, s.unit, s.n, s.mean, s.min, s.max]));
  }
  return rows;
}
