// TASKS.csv #3014 part b (design: docs/ideas/multi-element-estimation.md) — Grade-tonnage across a set of same-lattice models (params.set, part a):
// limits on the set's other elements (Fe >= cut-off with SiO2 < 4 % and Al2O3 < 2.5 %), and each member's mean over the blocks counted. The
// members are joined by lattice index, as the density model is (#3012). Pure; loaded with the Grade-tonnage dialog only.
import { blockVolume, metalOf, metalColumns, forEachBench, surrounded } from "./gradeTonnage.js"; // metalOf / metalColumns: #3274; forEachBench: #3171; surrounded: #4628
import { latticeKeyer } from "./densityFromModel.js"; // TASKS.csv #4863 — the packed key overflowed: neighbours swapped member values

// the lattice index of a block centre ({ dx, dy, dz, ox, oy, oz } from blockModelLattice), as a key no two blocks share (#4863)
const keyer = latticeKeyer;

// members: [{ element, unit, name, cells }] on `lattice` -> { members: [{ element, unit, name }], valueAt(cell, m) -> number | undefined }
export function setJoin(lattice, members) {
  const key = keyer(lattice);
  const maps = (members || []).map((m) => { const by = new Map(); for (const c of m.cells || []) if (Number.isFinite(c.value)) by.set(key(c), c.value); return by; });
  return { members: (members || []).map(({ element, unit, name }) => ({ element, unit, name })), valueAt: (c, m) => maps[m]?.get(key(c)) };
}

// limits: [{ op: "max" | "min", value }] by member index (a limit with no number is off). A block counts when every member with a limit has
// a value at it and meets it: SiO2 <= 4 (max), or >= (min). A block with no value of a limited member is left out: its grade there is not known.
// -> { cells, failed (blocks with a value past a limit), missing: [blocks with no value, per member], active: [indices] }; a block may be in both counts (#5552)
export function applyLimits(cells, join, limits) {
  const active = (limits || []).map((l, m) => (l && Number.isFinite(Number(l.value)) && l.value !== "" ? m : -1)).filter((m) => m >= 0);
  if (!active.length) return { cells, failed: 0, missing: [], active };
  const missing = new Array(join.members.length).fill(0);
  let failed = 0;
  const kept = [];
  for (const c of cells) {
    let bad = false, gap = false;
    for (const m of active) { // TASKS.csv #5552 — every limit is looked at: it stopped at the first not met, so the counts changed with the order of the limits
      const v = join.valueAt(c, m), lim = Number(limits[m].value);
      if (v === undefined) { missing[m]++; gap = true; } else if (limits[m].op === "min" ? v < lim : v > lim) bad = true;
    }
    if (bad) failed++; else if (!gap) kept.push(c);
  }
  return { cells: kept, failed, missing, active };
}

// each member's mean over the blocks at or above each cutoff (the primary's value), weighted as the table weights its mean grade: by tonnes
// with a density per block, else by volume. `covered`: the share of that volume with a value of the member (a member's own search may leave
// a block of the primary un-estimated). -> [{ cutoff, means: [{ mean, covered }] }]
export function memberMeans(cells, join, { cutoffs, interpolatedOnly = false, densityOf = null } = {}) {
  const blocks = cells.filter((c) => Number.isFinite(c.value) && c.dx > 0 && c.dy > 0 && c.dz > 0 && (!interpolatedOnly || surrounded(c)))
    .map((c) => { const vol = blockVolume(c), rho = densityOf ? densityOf(c) : null; return { v: c.value, vol, w: densityOf ? (rho > 0 ? vol * rho : 0) : vol, at: join.members.map((_, m) => join.valueAt(c, m)) }; });
  return [...cutoffs].sort((a, b) => a - b).map((cutoff) => {
    const means = join.members.map((_, m) => {
      let wsum = 0, gsum = 0, vAll = 0, vHas = 0, volW = 0, volG = 0, wAll = 0, vAllW = 0, vHasW = 0;
      for (const b of blocks) {
        if (b.v < cutoff) continue;
        vAll += b.vol; wAll += b.w; if (b.w > 0) vAllW += b.vol;
        const x = b.at[m];
        if (x === undefined) continue;
        vHas += b.vol; wsum += b.w; gsum += b.w * x; volW += b.vol; volG += b.vol * x; if (b.w > 0) vHasW += b.vol;
      }
      // TASKS.csv #3270 — with tonnes, the row counts only the blocks with a density, so the covered share is of their volume
      const tons = densityOf && wAll > 0;
      // TASKS.csv #4866 (audit 24, GS-219) — the row decides the weighting: with tonnes, only blocks with a density count (none with the member:
      // no mean; it fell back to volume and took the mean from blocks the row leaves out); a row with no tonnes at all: by volume, as the table does
      const mean = tons || (!densityOf && wsum > 0) ? (wsum > 0 ? gsum / wsum : null) : volW > 0 ? volG / volW : null;
      // TASKS.csv #3274 — wx / w: the weighted sum and weight (t x grade with a density per block, m3 x grade without), for the contained metal
      return { mean, covered: tons ? (vAllW > 0 ? vHasW / vAllW : null) : vAll > 0 ? vHas / vAll : null, wx: gsum, w: wsum };
    });
    return { cutoff, means };
  });
}

// TASKS.csv #3171 (split from #3014 part b) — the by-bench table gave the primary's mean only. Each member's mean bench by bench, over the blocks
// the bench row counts (at or above the one cutoff, split by vertical overlap as gradeTonnageByBench does) and weighted as its mean grade is
// (tonnes with a density per block, else volume). -> [{ floorRL, means: [{ mean, covered, wx, w }] }], highest bench first, as the bench rows.
export function memberMeansByBench(cells, join, { cutoff, benchH, datum = 0, interpolatedOnly = false, densityOf = null } = {}) {
  const h = Number(benchH), M = join.members.length;
  if (!(h > 0)) return [];
  const benches = new Map();
  const acc = () => ({ wsum: 0, gsum: 0, vAll: 0, vHas: 0, volW: 0, volG: 0, wAll: 0, vAllW: 0, vHasW: 0 });
  for (const c of cells || []) {
    if (!Number.isFinite(c.value) || !(c.dx > 0 && c.dy > 0 && c.dz > 0) || c.value < cutoff || (interpolatedOnly && !surrounded(c))) continue;
    const vol = blockVolume(c), rho = densityOf ? densityOf(c) : null, at = join.members.map((_, m) => join.valueAt(c, m));
    forEachBench(c, h, datum, (k, lo, share) => {
      const v = vol * share, w = densityOf ? (rho > 0 ? v * rho : 0) : v;
      let b = benches.get(k); if (!b) benches.set(k, (b = { floorRL: lo, by: Array.from({ length: M }, acc) }));
      for (let m = 0; m < M; m++) {
        const a = b.by[m];
        a.vAll += v; a.wAll += w; if (w > 0) a.vAllW += v;
        const x = at[m];
        if (x === undefined) continue;
        a.vHas += v; a.wsum += w; a.gsum += w * x; a.volW += v; a.volG += v * x; if (w > 0) a.vHasW += v;
      }
    });
  }
  return [...benches.values()].sort((a, b) => b.floorRL - a.floorRL).map((b) => ({
    floorRL: b.floorRL,
    means: b.by.map((a) => {
      const tons = densityOf && a.wAll > 0;
      return { mean: tons || (!densityOf && a.wsum > 0) ? (a.wsum > 0 ? a.gsum / a.wsum : null) : a.volW > 0 ? a.volG / a.volW : null /* #4866 */, covered: tons ? (a.vAllW > 0 ? a.vHasW / a.vAllW : null) : a.vAll > 0 ? a.vHas / a.vAll : null, wx: a.gsum, w: a.wsum };
    }),
  }));
}

// TASKS.csv #3274 (Galore Creek review) — a Cu-Au-Ag set's table gave 'Mean Ag (g/t)' and 'Mean Au (g/t)' beside copper tonnes and no ounces.
// A member's contained metal at a cutoff: its tonnes x grade over the counted blocks that have a value of it (memberMeans' wx: t x grade with a
// density per block; m3 x grade times the one density otherwise), in the primary's metal columns for that element (t / Mlb, kg / troy oz).
// -> [{ key, label, args, value }] (value null without tonnes). No price, recovery or equivalent grade: those are the block calculator's.
export function memberMetal(x, { perBlock = false, rho = null, unit, element }) {
  const m = metalOf(unit);
  if (!m || !x) return [];
  // TASKS.csv #4868 (audit 24, GS-221) — a value only where the member has blocks (w > 0) in either density mode: no Cu on the counted blocks
  // read 0 t with one density. Nothing at the cut-off (covered null: no counted volume) is a known 0.
  const none = x.covered === null, tons = perBlock ? true : Number(rho) > 0;
  const tg = !tons ? null : none ? 0 : x.w > 0 ? (perBlock ? x.wx : x.wx * Number(rho)) : null;
  return metalColumns(m, element).map((c) => ({ key: c.key, label: c.label, args: c.args || null, value: tg == null ? null : tg * m.factor * c.factor }));
}
// the CSV columns of the members' contained metal, one object per cutoff row: <element>_<kg | oz | t | mlb | t_<oxide>>
export function memberMetalColumns(meansRows, members, { perBlock = false, rho = null } = {}) {
  return meansRows.map((r) => {
    const out = {};
    members.forEach((mb, i) => {
      if (mb.skipMetal) return; // TASKS.csv #3825 (#3788) — mostly the detection floor: no contained metal
      for (const c of memberMetal(r.means[i], { perBlock, rho, unit: mb.unit, element: mb.element })) {
        const suffix = c.key.replace(/^metal_/, "").replace(new RegExp(`_${mb.element}$`), "");
        out[`${mb.element}_${suffix}`] = c.value == null ? "" : Number(c.value.toPrecision(6));
      }
    });
    return out;
  });
}

// the CSV columns of the members' means, one object per cutoff row. cols: [{ col, element }] per member: mean_<col> (the member's value column
// name, SiO2_pct), and <element>_covered_pct for a member whose values miss some of the counted volume at any cutoff (the same columns on every row)
export function memberMeanColumns(meansRows, cols) {
  const partial = cols.map((_, m) => meansRows.some((r) => r.means[m].covered != null && r.means[m].covered < 0.9995));
  return meansRows.map((r) => {
    const out = {};
    r.means.forEach((x, m) => {
      out[`mean_${cols[m].col}`] = x.mean == null ? "" : Number(x.mean.toPrecision(5));
      if (partial[m]) out[`${cols[m].element}_covered_pct`] = x.covered == null ? "" : Math.round(x.covered * 1000) / 10;
    });
    return out;
  });
}
