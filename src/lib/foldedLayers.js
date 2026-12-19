// TASKS.csv #5244 (Matt's decision, 2026-12-18) — folded layers. On a synthetic folded pile (#5239) every notice misread the fold's
// repeats: a unit coming back down the holes was 'interbeds in a flat pile' or 'a steep body' (Closed body / Veins advised), and the stack
// asked whether to run at all. Repeats down the holes WITH bedding that dips both ways (two limbs), or with bedding marked overturned, are
// a fold: the layers are still layers, and one surface per unit (Conformable) models them.

// Bedding dips both ways: the horizontal dip directions of the beds dipping at least `minDip` are split about their main axis (the
// direction-free mean of the dip azimuths); each side needs `minEach` measurements and `minShare` of those that take a side. Beds within
// `sideDeg` of square to the axis take no side. planes: [{ dip, dipDir, overturned? }] (degrees; dipDir clockwise from north).
export function beddingBothWays(planes, { minDip = 15, minEach = 3, minShare = 0.15, sideDeg = 30 } = {}) {
  const az = [];
  let overturned = 0;
  for (const p of planes || []) {
    const dip = Number(p?.dip), dd = Number(p?.dipDir);
    if (p?.overturned) overturned++;
    if (Number.isFinite(dip) && Number.isFinite(dd) && dip >= minDip && dip <= 90) az.push((dd * Math.PI) / 180);
  }
  let s = 0, c = 0;
  for (const a of az) { s += Math.sin(2 * a); c += Math.cos(2 * a); }
  const axis = Math.atan2(s, c) / 2, cut = Math.sin((sideDeg * Math.PI) / 180);
  let a = 0, b = 0;
  for (const t of az) { const k = Math.cos(t - axis); if (k > cut) a++; else if (k < -cut) b++; }
  const both = Math.min(a, b) >= minEach && Math.min(a, b) >= minShare * (a + b);
  return { steep: az.length, a, b, overturned, both };
}

// Structure types that are bedding by their name (BED, BD, S0, Bedding): the geoML panel has no 'types counted as contacts' choice of its own
export const isBeddingType = (v) => /^(bed|bd|s0)$|bedding/i.test(String(v ?? "").trim());
// The project's bedding as planes: logged picks of a bedding type (overturned as the import marks it) and outcrop bedding rows
export function beddingPlanes(structure, outcropRows, isOverturned = () => false) {
  return [
    ...(structure || []).filter((s) => isBeddingType(s.value)).map((s) => ({ dip: s.dip, dipDir: s.azimuth, overturned: s.overturned === true || isOverturned(s.overturned) })),
    ...(outcropRows || []).map((r) => ({ dip: r.dip, dipDir: r.dipDir })),
  ];
}

// repeats: stackRepeats' { holes, repeating } (holes logging 2+ stack units; holes where one comes back after another).
// -> { folded, by: "dips" | "overturned" | null, ...beddingBothWays }
export function foldedLayers(repeats, planes, opts) {
  const bed = beddingBothWays(planes, opts);
  const repeated = (repeats?.repeating || 0) >= 2 && repeats.repeating >= 0.2 * (repeats.holes || 0);
  const by = !repeated ? null : bed.both ? "dips" : bed.overturned >= 2 ? "overturned" : null;
  return { folded: !!by, by, ...bed };
}
