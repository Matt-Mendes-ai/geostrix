// TASKS.csv #1378 (review #1352, Silvertip) — a generated surface's 'Parameters used' printed its stored keys as labels ('Gempy C O 10',
// 'Engine Dtype float32') and the model box in the solve frame ('Extent [-846,1098,-738,916,-1560,189]': offsets from the scene
// origin, not project coordinates). The rows now carry readable labels, and the extent is given in project coordinates when the run
// stored its origin (extentOrigin, from this change on) and no trend warp applies; otherwise it says which frame it is in.
// -> [{ key, label, text }] in the page's language; a key without a name in paramNames.js is left out (#5893); pure, no React.
import { shownMinute } from "./localDate.js"; // TASKS.csv #5871
import { NAMES, WORDS, TOOLS, CAUTION, GROUND /* #6111 */ } from "./paramNames.js"; // TASKS.csv #5893
import { t as tr, fmtNum } from "./i18n.js";
import { updateVolume, wholeCells } from "./viewer/domainUpdateVolume.js"; // TASKS.csv #5969
import { gradeUnitLabel } from "./geochemColumns.js"; import { isPlainUnit, toDisplay } from "./displayUnits.js"; // TASKS.csv #5779
const PRECISION = { float32: "single (float32)", float64: "double (float64)" };

export function extentText(params) {
  const e = params?.extent, o = params?.extentOrigin;
  if (!Array.isArray(e) || e.length !== 6) return null;
  if (Array.isArray(o) && o.length === 3 && !params.anisotropy) {
    const r = (v) => Math.round(v).toLocaleString("en-US");
    return { label: "Model extent (project coordinates)", text: `E ${r(e[0] + o[0])}–${r(e[1] + o[0])} · N ${r(e[2] + o[1])}–${r(e[3] + o[1])} · Z ${r(e[4] + o[2])}–${r(e[5] + o[2])}` };
  }
  return { label: params.anisotropy ? "Model extent (solve frame: from the scene origin, warped by the trend)" : "Model extent (solve frame: from the scene origin)", text: e.join(", ") };
}

// TASKS.csv #5346 — a geoML model saved before kept that distance as "trainedRangeM", which it is not: named for what it is wherever it is shown or exported
export const rangeNamed = (params) => (params?.trainedRangeM === undefined ? params : Object.fromEntries(Object.entries(params).map(([k, v]) => [k === "trainedRangeM" ? "blocksWithinM" : k, v])));

// the tool a surface was made with, in words
export const toolWord = (v) => { const t = TOOLS.find(([start]) => String(v).startsWith(start)); return t ? tr(t[1]) : v; };
export const storedWord = (v) => (typeof v === "string" && Object.hasOwn(WORDS, v) ? tr(WORDS[v]) : v);

// TASKS.csv #5779 (Matt, 2026-12-27) — a gold shell named 'Au > 1 g/t shell' said 'Cut-off (ppm)': the cut-off is shown in the unit the name has (gradeUnitLabel: a precious
// metal recorded in ppm reads g/t, the same number; any other unit stays as recorded). The record keeps its own unit. "": no unit recorded
const CUTS = new Set(["cutoff", "cutoffGrade"]), GRADES = new Set([...CUTS, "breakEvenGrade", "capValue", "grade", "oreGrade", "meanGrade", "meanGradeInShell", "meanGradeInTightAreas", "indicatorAt", "medianGrade"]);
const unitKey = (p) => ["unit", "gradeUnit"].find((k) => typeof p?.[k] === "string" && p[k]), last = (key) => key.split(".").pop();
export const shownUnit = (p) => { const k = unitKey(p); return k ? gradeUnitLabel(p.element, p[k]) : ""; };
const converted = (p, from, to) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, GRADES.has(k) && Number.isFinite(v) ? +toDisplay(v, from, to).toPrecision(12)
  : v && typeof v === "object" && !Array.isArray(v) && !unitKey(v) /* a by-product has its own */ ? converted(v, from, to) : v]));
// two runs' records with their grades in one unit, for a comparison: g/t when either name says g/t, else the newer run's. -> { a, b, unit: the one unit ("": none, each keeps
// its own: another element, or a unit that does not convert), units: [A's, B's], differ: they were recorded in two }. Pure; the records are not changed
export function inOneUnit(paramsA, paramsB) {
  const units = [shownUnit(paramsA), shownUnit(paramsB)], [ua, ub] = units, differ = ua !== ub, one = !differ ? ua : paramsA?.element === paramsB?.element && units.every(isPlainUnit) ? (ua === "g/t" ? ua : ub) : "";
  const [a, b] = [paramsA, paramsB].map((p, i) => { const k = unitKey(p); return k ? { ...(differ && one ? converted(p, units[i], one) : p), [k]: units[i] } : p; });
  return { a, b, unit: one, units, differ };
}
// the unit beside a grade of the comparison, in its table and in its CSV: with the name, or with each value when the two keep their own
export function besideGrade(key, { unit, units, differ }) {
  const on = CUTS.has(last(key)) || (differ && GRADES.has(last(key)));
  return { name: on && unit ? ` (${unit})` : "", values: units.map((u) => (on && !unit && u ? ` ${u}` : "")) };
}

export function paramRows(params) {
  const p = rangeNamed(params) || {}, out = [], num = (v) => fmtNum(v, { maximumFractionDigits: 3 });
  const plain = (v) => (typeof v === "boolean" ? tr(v ? "yes" : "no") /* "No" is the "No ... found" of the lists */ : typeof v === "number" ? (Number.isFinite(v) ? num(v) : null) : typeof v === "string" ? shownMinute(v) /* #5871: a stored time; other words as they are */ : Array.isArray(v) && v.length && v.every((x) => typeof x === "string") ? v.join(", ") /* #5585 */ : null);
  const list = (v, sep) => (Array.isArray(v) ? (v.length && v.every(Number.isFinite) ? v.map(num).join(sep) : null) : plain(v)), pct = (v) => (Number.isFinite(v) ? `${num(Math.round(v * 1000) / 10)} %` : null), ofAll = (n, m) => (Number.isFinite(n) && Number.isFinite(m) ? tr("{n} of {m}", { n: num(n), m: num(m) }) : null);
  const word = (v) => plain(storedWord(v)), names = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x?.name)).filter(Boolean).join(", ") || null : plain(v));
  const kinds = {
    tool: (v) => plain(toolWord(v)), axes: (v) => (typeof v === "string" ? tr("{v} (longest / middle / shortest axis)", { v: v.replace(/ \(.*$/, "") }) : plain(v)),
    unit: (v) => plain(v && gradeUnitLabel(p.element, v)), word, names, size: (v) => list(v && typeof v === "object" && !Array.isArray(v) ? [v.dx, v.dy, v.dz] : v, " × "), share: (v) => pct(typeof v === "number" ? v : v?.share),
    range: (v) => (Array.isArray(v) ? list(v, "–") : [v?.min, v?.max].every(Number.isFinite) ? `${num(v.min)}–${num(v.max)}` : null),
    area: (v) => { if (v === "whole property") return tr("Whole property"); const m = /\((\d+) of (\d+)\)/.exec(v); return m ? `${tr("Holes list")}: ${ofAll(+m[1], +m[2])}` : plain(v); },
    of: (v) => ofAll(v?.inside ?? v?.left ?? v?.smoothed ?? v?.kept, v?.of ?? v?.above /* a Grade shell's composites: #5779 */), hits: (v) => ofAll(v?.intercepts, v?.ofIntercepts), units: (v) => names(v?.units), margin: (v) => plain(v?.marginM), name: (v) => plain(v?.name),
    flat: (v) => list([v?.acrossM, v?.acrossM, v?.verticalM], " × "), reach: (v) => plain(v?.fromCompositesAtCutoffM), fit: (v) => plain(v?.typicalMissM), bodies: (v) => plain(v?.bodies),
    trend: (v) => { if (typeof v === "string") return v; const dip = v?.dip, az = v?.dipAzimuth ?? v?.azimuth; return [typeof v?.trend === "string" ? v.trend : v?.name, Number.isFinite(dip) && Number.isFinite(az) ? `${num(dip)}° → ${num(az)}°` : null, Array.isArray(v?.ratios) ? list(v.ratios, " : ") : Number.isFinite(v?.ratio) ? `${num(v.ratio)} : 1` : null].filter(Boolean).join(" · ") || null; },
    planes: (v) => (Array.isArray(v) ? [...new Set(v.map((x) => (Number.isFinite(x?.dip) && Number.isFinite(x?.dipAzimuth) ? `${num(x.dip)}° → ${num(x.dipAzimuth)}°` : null)).filter(Boolean))].join(", ") || null : null), // #5779
    dip: (v) => (v && typeof v === "object" ? (Number.isFinite(v.dipDeg) ? `${num(v.dipDeg)}° → ${num(v.dipDirDeg)}°` : null) : plain(v)), floor: (v) => (v?.field ? `${v.field} ≥ ${plain(v.atLeast ?? v.alteredAtLeast) ?? ""}` : null),
    volume: (v) => { const u = updateVolume(v); return u ? `${num(u.m3)}${u.cells ? ` (${wholeCells()})` : ""}` /* #5969 */ : plain(v); }, evidence: (v) => names(v?.items), cutters: (v) => (Array.isArray(v) ? [...new Set(v.map((x) => x?.cutter).filter(Boolean))].join(", ") || null : null),
    cut: (v) => (v && typeof v === "object" ? word(v.terrain) : typeof v === "string" ? word(v.replace(/: \d+ grid node.*$/, "")) : plain(v)), profile: (v) => list([v?.width, v?.height], " × "), metal: (v) => (Number.isFinite(v) ? `${num(v)} ${p.containedMetalUnit || ""}`.trim() : null),
    ground: (v) => { // #6111: collarHandOff.js groundRecord
      const collars = Number.isFinite(v?.of) ? `${tr(GROUND.collars)}: ${ofAll(v.real, v.of)}` : null, parts = { terrain: [v?.name ?? tr(GROUND.terrain), Number.isFinite(v?.noTerrainPct) ? `${tr(GROUND.gap)}: ${num(v.noTerrainPct)} %` : null],
        collars: [collars, v?.typed ? `${tr(GROUND.typed)}: ${num(v.typed)}` : null], none: [tr(GROUND.none), collars ?? (v?.why === "underground" ? tr(GROUND.underground) : null)] }[v?.from];
      return Array.isArray(parts) ? parts.filter(Boolean).join(" · ") : null; },
    precision: (v) => (PRECISION[v] ? tr(PRECISION[v]) : plain(v)), caution: (v) => (/Mineral Re/.test(v) ? tr(CAUTION) : null),
  };
  for (const [k, v] of Object.entries(p)) {
    const n = NAMES.get(k);
    if (!n || v === null || v === undefined || v === "") continue;
    if (k === "extent") { const x = extentText(p); if (x) out.push({ key: k, label: tr(x.label), text: x.text }); continue; }
    const text = n.kind ? kinds[n.kind](v) : GRADES.has(k) && Number.isFinite(v) && v !== 0 && Math.abs(v) < 0.1 ? fmtNum(v, { maximumSignificantDigits: 4 }) /* 0.0004 % read 0 */ : plain(v);
    if (text !== null && text !== undefined && text !== "") out.push({ key: k, label: tr(k === "endedOnFaults" && v.length === 1 ? "Ended on fault" /* #5586 */ : n.name) + (CUTS.has(k) && shownUnit(p) ? ` (${shownUnit(p)})` : ""), text });
  }
  return out;
}

// what differs between two runs, in the same words. diff: surfaceVersions diffParams (its keys go into the CSV as they are). more: the settings that differ and have no
// name, or read the same in words. one: inOneUnit(paramsA, paramsB), and diff made from its a and b
export function comparedRows(one, diff) {
  const a = new Map(paramRows(one.a).map((r) => [r.key, r])), b = new Map(paramRows(one.b).map((r) => [r.key, r]));
  const row = (k) => { const ra = a.get(k), rb = b.get(k), g = besideGrade(k, one); return { key: k, label: GRADES.has(k) ? tr(NAMES.get(k).name) + g.name : (ra || rb).label, a: ra ? ra.text + g.values[0] : null, b: rb ? rb.text + g.values[1] : null }; };
  const roots = (keys) => [...new Set(keys.map((k) => k.split(".")[0]))], order = [...NAMES.keys()], rows = (keys) => keys.filter((k) => (a.has(k) || b.has(k)) && (a.get(k)?.text !== b.get(k)?.text || (GRADES.has(k) && one.differ && !one.unit))).sort((k, l) => order.indexOf(k) - order.indexOf(l)).map(row); // #5779: in the order of the names
  const ofOne = new Set(diff.onlyResults), settings = roots([...diff.changed.map((c) => c.key), ...[...diff.onlyA, ...diff.onlyB].filter((k) => !ofOne.has(k))]), changed = rows(settings), given = roots([...diff.outcomes.map((c) => c.key), ...ofOne]), results = rows(given);
  return { changed, more: settings.length - changed.length, results, moreResults: given.length - results.length }; // #5779: a result only one run has is a result too
}
