// TASKS.csv #5003 (audit 33) — the Downhole structure plot's rows and its quality note from ONE calculation: the hole's picks that can be drawn
// (a depth, and an orientation or a measured alpha), of the type shown, kept by the orientation-quality limit. The component memoized this on
// [picks, hole, type] while it also read the limit and its index, so "<= 1" left a quality-4 pick plotted until the type changed. Pure.
import { filterByQuality } from "./oriQuality.js";
import { alphaAngle } from "./stereonet.js";

export const isOriented = (p) => p.dip != null && p.azimuth != null && p.dip !== "" && p.azimuth !== "" && !isNaN(p.dip) && !isNaN(p.azimuth); // #527
// #527 — the MEASURED alpha (p.alpha, logged on the core) wins; it is back-calculated from dip / dip direction and the hole's attitude only when it
// wasn't logged
const measured = (p) => (p.alpha !== null && p.alpha !== "" && Number.isFinite(Number(p.alpha)) ? Number(p.alpha) : null);
export const typeOf = (p) => String(p.value || "").trim() || "(unlabeled)";

// -> { rows: sorted by depth, each { ...pick, oriented, depth, dip, azimuth, alphaMeasured, alpha }, quality: filterByQuality's { kept, dropped, unknown, total } }
export function downholePlotRows(picks, { hole, typeFilter = "all", qualityMax = "", qIndex = null } = {}) {
  const eligible = (picks || [])
    .filter((p) => p.hole_id === hole && p.depth != null && p.depth !== "" && !isNaN(p.depth) && (isOriented(p) || measured(p) != null))
    .filter((p) => typeFilter === "all" || typeOf(p) === typeFilter);
  const quality = filterByQuality(eligible, qualityMax === "" ? NaN : Number(qualityMax), qIndex); // #1545
  const rows = quality.kept.map((p) => {
    const oriented = isOriented(p);
    return {
      ...p,
      oriented,
      depth: Number(p.depth),
      dip: oriented ? Number(p.dip) : null,
      azimuth: oriented ? Number(p.azimuth) : null,
      alphaMeasured: measured(p) != null,
      alpha: measured(p) ?? (oriented && p.holeAz != null && p.holeDip != null && !isNaN(p.holeAz) && !isNaN(p.holeDip)
        ? alphaAngle(Number(p.azimuth), Number(p.dip), Number(p.holeAz), Number(p.holeDip))
        : null),
    };
  });
  rows.sort((a, b) => a.depth - b.depth);
  return { rows, quality };
}

// TASKS.csv #5013 (audit 33) — the hole's structure types (the select's options), and the type the plot shows: the chosen one when this hole has it,
// else "all" (Vein chosen in one hole stayed the filter in a Dyke-only hole, an option the select no longer had, and the plot drew nothing)
export function holeTypes(picks, hole) {
  const set = new Set();
  for (const p of picks || []) if (p.hole_id === hole) set.add(typeOf(p));
  return Array.from(set).sort();
}
export const shownTypeOf = (typeFilter, types) => (typeFilter === "all" || (types || []).includes(typeFilter) ? typeFilter : "all");
