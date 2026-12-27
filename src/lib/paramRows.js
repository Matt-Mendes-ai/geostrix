// TASKS.csv #1378 (review #1352, Silvertip) — a generated surface's 'Parameters used' printed its stored keys as labels ('Gempy C O 10',
// 'Engine Dtype float32') and the model box in the solve frame ('Extent [-846,1098,-738,916,-1560,189]': offsets from the scene
// origin, not project coordinates). The rows now carry readable labels, and the extent is given in project coordinates when the run
// stored its origin (extentOrigin, from this change on) and no trend warp applies; otherwise it says which frame it is in.
// -> [{ key, label, text }] in the page's language; a key without a name in paramNames.js is left out (#5893); pure, no React.
import { shownMinute } from "./localDate.js"; // TASKS.csv #5871
import { NAMES, WORDS, TOOLS, CAUTION } from "./paramNames.js"; // TASKS.csv #5893
import { t as tr, fmtNum } from "./i18n.js";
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

export function paramRows(params) {
  const p = rangeNamed(params) || {}, out = [], num = (v) => fmtNum(v, { maximumFractionDigits: 3 });
  const plain = (v) => (typeof v === "boolean" ? tr(v ? "yes" : "no") /* "No" is the "No ... found" of the lists */ : typeof v === "number" ? (Number.isFinite(v) ? num(v) : null) : typeof v === "string" ? shownMinute(v) /* #5871: a stored time; other words as they are */ : Array.isArray(v) && v.length && v.every((x) => typeof x === "string") ? v.join(", ") /* #5585 */ : null);
  const list = (v, sep) => (Array.isArray(v) ? (v.length && v.every(Number.isFinite) ? v.map(num).join(sep) : null) : plain(v)), pct = (v) => (Number.isFinite(v) ? `${num(Math.round(v * 1000) / 10)} %` : null), ofAll = (n, m) => (Number.isFinite(n) && Number.isFinite(m) ? tr("{n} of {m}", { n: num(n), m: num(m) }) : null);
  const word = (v) => plain(storedWord(v)), names = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x?.name)).filter(Boolean).join(", ") || null : plain(v));
  const kinds = {
    tool: (v) => plain(toolWord(v)), axes: (v) => (typeof v === "string" ? tr("{v} (longest / middle / shortest axis)", { v: v.replace(/ \(.*$/, "") }) : plain(v)),
    word, names, size: (v) => list(v && typeof v === "object" && !Array.isArray(v) ? [v.dx, v.dy, v.dz] : v, " × "), share: (v) => pct(typeof v === "number" ? v : v?.share),
    range: (v) => (Array.isArray(v) ? list(v, "–") : [v?.min, v?.max].every(Number.isFinite) ? `${num(v.min)}–${num(v.max)}` : null),
    area: (v) => { if (v === "whole property") return tr("Whole property"); const m = /\((\d+) of (\d+)\)/.exec(v); return m ? `${tr("Holes list")}: ${ofAll(+m[1], +m[2])}` : plain(v); },
    of: (v) => ofAll(v?.inside ?? v?.left ?? v?.smoothed ?? v?.kept, v?.of ?? v?.above /* a Grade shell's composites: #5779 */), hits: (v) => ofAll(v?.intercepts, v?.ofIntercepts), units: (v) => names(v?.units), margin: (v) => plain(v?.marginM), name: (v) => plain(v?.name),
    flat: (v) => list([v?.acrossM, v?.acrossM, v?.verticalM], " × "), reach: (v) => plain(v?.fromCompositesAtCutoffM), fit: (v) => plain(v?.typicalMissM), bodies: (v) => plain(v?.bodies),
    trend: (v) => { if (typeof v === "string") return v; const dip = v?.dip, az = v?.dipAzimuth ?? v?.azimuth; return [typeof v?.trend === "string" ? v.trend : v?.name, Number.isFinite(dip) && Number.isFinite(az) ? `${num(dip)}° → ${num(az)}°` : null, Array.isArray(v?.ratios) ? list(v.ratios, " : ") : Number.isFinite(v?.ratio) ? `${num(v.ratio)} : 1` : null].filter(Boolean).join(" · ") || null; },
    planes: (v) => (Array.isArray(v) ? [...new Set(v.map((x) => (Number.isFinite(x?.dip) && Number.isFinite(x?.dipAzimuth) ? `${num(x.dip)}° → ${num(x.dipAzimuth)}°` : null)).filter(Boolean))].join(", ") || null : null), // #5779
    dip: (v) => (v && typeof v === "object" ? (Number.isFinite(v.dipDeg) ? `${num(v.dipDeg)}° → ${num(v.dipDirDeg)}°` : null) : plain(v)), floor: (v) => (v?.field ? `${v.field} ≥ ${plain(v.atLeast ?? v.alteredAtLeast) ?? ""}` : null),
    volume: (v) => plain(v && typeof v === "object" ? v.new : v), evidence: (v) => names(v?.items), cutters: (v) => (Array.isArray(v) ? [...new Set(v.map((x) => x?.cutter).filter(Boolean))].join(", ") || null : null),
    cut: (v) => (v && typeof v === "object" ? word(v.terrain) : typeof v === "string" ? word(v.replace(/: \d+ grid node.*$/, "")) : plain(v)), profile: (v) => list([v?.width, v?.height], " × "), metal: (v) => (Number.isFinite(v) ? `${num(v)} ${p.containedMetalUnit || ""}`.trim() : null),
    precision: (v) => (PRECISION[v] ? tr(PRECISION[v]) : plain(v)), caution: (v) => (/Mineral Re/.test(v) ? tr(CAUTION) : null),
  };
  for (const [k, v] of Object.entries(p)) {
    const n = NAMES.get(k);
    if (!n || v === null || v === undefined || v === "") continue;
    if (k === "extent") { const x = extentText(p); if (x) out.push({ key: k, label: tr(x.label), text: x.text }); continue; }
    const text = n.kind ? kinds[n.kind](v) : plain(v);
    if (text !== null && text !== undefined && text !== "") out.push({ key: k, label: tr(k === "endedOnFaults" && v.length === 1 ? "Ended on fault" /* #5586 */ : n.name), text });
  }
  return out;
}

// what differs between two runs, in the same words. diff: surfaceVersions diffParams (its keys go into the CSV as they are). more: the settings that differ and have no
// name, or read the same in words
export function comparedRows(paramsA, paramsB, diff) {
  const a = new Map(paramRows(paramsA).map((r) => [r.key, r])), b = new Map(paramRows(paramsB).map((r) => [r.key, r]));
  const unit = paramsA?.unit === paramsB?.unit && typeof paramsA?.unit === "string" ? paramsA.unit : ""; // #5779: the rows stand in the order of the names, the cut-off with its unit
  const roots = (keys) => [...new Set(keys.map((k) => k.split(".")[0]))], order = [...NAMES.keys()], rows = (keys) => keys.filter((k) => (a.has(k) || b.has(k)) && a.get(k)?.text !== b.get(k)?.text).sort((k, l) => order.indexOf(k) - order.indexOf(l)).map((k) => ({ key: k, label: (a.get(k) || b.get(k)).label + (k === "cutoff" && unit ? ` (${unit})` : ""), a: a.get(k)?.text ?? null, b: b.get(k)?.text ?? null }));
  const ofOne = new Set(diff.onlyResults), settings = roots([...diff.changed.map((c) => c.key), ...[...diff.onlyA, ...diff.onlyB].filter((k) => !ofOne.has(k))]), changed = rows(settings), given = roots([...diff.outcomes.map((c) => c.key), ...ofOne]), results = rows(given);
  return { changed, more: settings.length - changed.length, results, moreResults: given.length - results.length }; // #5779: a result only one run has is a result too
}
