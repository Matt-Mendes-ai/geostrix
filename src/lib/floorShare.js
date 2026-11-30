// TASKS.csv #3748 (Scottie Gold review) — one reading of the half-limit floor for every Geochem tool. Grade statistics, Thresholds and QAQC read it
// (qaqc.js fileCensoring: half-detection-limit values substituted in the file sit on one repeated minimum); Anomaly score, Correlation and Calc. element did
// not: the anomaly score ticked Ag, Bi and Cd (84, 84 and 73 % one value) as if they had few below detection and flagged 28 % of the samples, a correlation
// on Ag / Bi / Sn gave coefficients with no caution, and 8,232 of the 9,777 Ag / Au ratios had the silver floor as numerator. Pure.
import { fileCensoring } from "./qaqc.js";
import { valueIn } from "./geochem.js";

export const FLOOR_MAX_SHARE = 0.25; // an element with more of its results than this on the floor is mostly the detection limit

// the share of the element's results (those not flagged '<', positive) on the file's censoring floor, 0 when the file has none
// -> { share, floor, dl } | null
export function floorOf(rows, symbol, unit = "ppm", units = {}) {
  const f = fileCensoring(rows, symbol, unit, units).floor;
  return f ? { share: f.share, floor: f.floor, dl: f.dl } : null;
}

// the elements of `symbols` with at least `minShare` of their results on the floor: [{ symbol, share, floor, dl }] by share, largest first
export function floorElements(rows, symbols, units = {}, minShare = FLOOR_MAX_SHARE) {
  const out = [];
  for (const s of symbols || []) {
    const f = floorOf(rows, s, units[s] || "ppm", units);
    if (f && f.share >= minShare) { out.push({ symbol: s, ...f, kind: "floor" }); continue; }
    const g = flaggedOf(rows, s, units[s] || "ppm", units); // TASKS.csv #3788 — the lab's own '<' flags: the Macpass silver is mostly below detection, flagged, so no unflagged floor shows
    if (g && g.share >= minShare) out.push({ symbol: s, ...g, kind: "flagged" });
  }
  return out.sort((a, b) => b.share - a.share);
}
// the share of the element's results the file flags below detection ('<' qualifier / bdl): they are stored at half the limit. -> { share, floor (their commonest stored value), dl } | null
export function flaggedOf(rows, symbol, unit = "ppm", units = {}) {
  let n = 0, k = 0; const counts = new Map();
  for (const s of rows || []) {
    const v = valueIn(s, symbol, unit, units);
    if (v == null || !Number.isFinite(v)) continue;
    n++;
    if (isFlaggedBelow(s, symbol)) { k++; counts.set(v, (counts.get(v) || 0) + 1); }
  }
  if (!n || !k) return null;
  let floor = null, best = 0; for (const [v, c] of counts) if (c > best) { best = c; floor = v; }
  return { share: k / n, floor, dl: floor == null ? null : floor * 2 };
}
// TASKS.csv #4208 / #4215 (Kendal review) — an element whose results are mostly below detection (thorium: all of them) has no grade to drive a trend or a
// shell: its 'high' samples are the detection limit. The one reading, from the lab's '<' flags or the file's floor (whichever is larger). -> { share, dl } | null
export const MOSTLY_BELOW = 0.5;
export function belowDetection(rows, symbol, unit = "ppm", units = {}) {
  const found = [flaggedOf(rows, symbol, unit, units), floorOf(rows, symbol, unit, units)].filter(Boolean).sort((a, b) => b.share - a.share)[0];
  return found ? { share: found.share, dl: found.dl == null ? null : +found.dl.toPrecision(4) } : null;
}
// the elements of `symbols` with at least `minShare` of their results below detection -> Map symbol -> { share, dl }
export function mostlyBelowDetection(rows, symbols, units = {}, minShare = MOSTLY_BELOW) {
  const out = new Map();
  for (const s of symbols || []) { const b = belowDetection(rows, s, units[s] || "ppm", units); if (b && b.share >= minShare) out.set(s, b); }
  return out;
}
const isFlaggedBelow = (s, symbol) => !!(s?.bdl?.includes?.(symbol) || s?.qualifiers?.[symbol] === "<");

// a calculated element's inputs on the floor: the rows whose value of any element the expression reads is on that element's floor
// -> { rows, of, inputs: [{ symbol, n }] } | null  (null when no input has a floor or no row uses one)
export function floorInputs(rows, expr, symbols, units = {}) {
  const read = (symbols || []).filter((s) => new RegExp(`(^|[^A-Za-z0-9_])${String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9_]|$)`).test(String(expr || "")));
  const floors = new Map();
  for (const s of read) { const f = floorOf(rows, s, units[s] || "ppm", units); if (f) floors.set(s, f.floor); else if ((rows || []).some((r) => isFlaggedBelow(r, s))) floors.set(s, null); } // #4180 — an element the lab flagged '<': its flagged half limits are the ones on the floor
  if (!floors.size) return null;
  const per = new Map([...floors.keys()].map((s) => [s, 0]));
  let hit = 0, of = 0;
  for (const r of rows || []) {
    let any = false, seen = false;
    for (const [s, fl] of floors) { const v = r?.values?.[s]; if (typeof v === "number") { seen = true; if (fl == null ? isFlaggedBelow(r, s) : Math.abs(v - fl) <= fl * 1e-9) { per.set(s, per.get(s) + 1); any = true; } } }
    if (seen) { of++; if (any) hit++; }
  }
  return hit ? { rows: hit, of, inputs: [...per].filter(([, n]) => n).map(([symbol, n]) => ({ symbol, n })) } : null;
}

// TASKS.csv #3788 (Scottie Gold review) — the half-limit floor modelled as grade: 86 % of the silver values were exactly 1 g/t (half the limit) and the model printed 7.7 Moz of silver, three
// quarters of it the detection floor. What the user may do with such an element's floor values in an estimate: keep them (the default: low grades, as they are), leave them out, or set them
// to a value they state. modes: { [symbol]: { mode: "keep" | "out" | "set", value } }; found: floorElements()'s answer. Returns the same rows when nothing changes.
// -> assay rows (copies only where a value changed)
export function applyFloorModes(rows, found, modes = {}) {
  const todo = (found || []).map((f) => ({ f, m: modes[f.symbol] })).filter(({ m }) => m && (m.mode === "out" || (m.mode === "set" && String(m.value ?? "").trim() !== "" && Number.isFinite(Number(m.value)) && Number(m.value) >= 0)));
  if (!todo.length || !rows?.length) return rows;
  return rows.map((r) => {
    let out = null;
    for (const { f, m } of todo) {
      const v = r?.values?.[f.symbol];
      if (typeof v !== "number") continue;
      if (f.kind === "flagged" ? !isFlaggedBelow(r, f.symbol) : !(Math.abs(v - f.floor) <= f.floor * 1e-9)) continue;
      if (!out) out = { ...r, values: { ...r.values } };
      if (m.mode === "out") delete out.values[f.symbol]; else out.values[f.symbol] = Number(m.value);
    }
    return out || r;
  });
}
