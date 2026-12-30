// TASKS.csv #6054 (Matt, 2026-12-29: "Build both") — one vein code to the sheets the app builds, out of the vein run (modules/viewer/modellingRuns.js) so
// that it can be tested. Until v0.2.49: folded, one curved sheet; else the flat sheets of lib/veinSheets.js. A hole that cut a sheet twice then pulled it
// both ways: with a thin waste band in every hole the solid was islands round the holes (35 % of the logged vein inside), and two veins folding together
// made one sheet that jumped from one to the other. Now, after the sheets are found:
//   1. sheets split by the rock in the holes are each asked whether they fold (two veins folding gently together were built flat, 36 to 49 % inside);
//   2. a sheet most of whose holes still cut it twice is asked once more with its fold taken out; two veins found there are each a curved sheet;
//   3. two cuts of one hole with only a waste band between them, by veinSheets' own limit, are one cut from the top of the first to the bottom of the
//      last: the solid holds the vein and the waste, and the waste is measured. A band thicker than the vein beside it is not joined.
// A vein set is known by its cuts as logged, before any of this: joining first let sets through. Everything else is built as before, on the same attitude.
// Pure; tested in test/veinTwice6054.test.mjs.
import { foldTest, foldShape, normalOf, attitudeOf, planeFrame } from "./sheetedPlanes.js";
import { veinSheets, holesTwice, WASTE_M, WASTE_SHARE } from "./veinSheets.js";
import { veinVolumeParts } from "./veinExtent.js";

const midOf = (i) => ({ x: (i.hw.x + i.fw.x) / 2, y: (i.hw.y + i.fw.y) / 2, z: (i.hw.z + i.fw.z) / 2 });
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const holesOf = (list) => new Set(list.map((i) => i.holeId)).size;
const offsets = (list, n) => list.map((i) => { const m = midOf(i); return n[0] * m.x + n[1] * m.y + n[2] * m.z; });
const rmsOf = (list, n) => { const d = offsets(list, n), at = mean(d); return Math.sqrt(mean(d.map((x) => (x - at) ** 2))); };

// a code that is a vein set or a stockwork, not one vein (#1414, #2050): its midpoints far off one plane, or many cuts a hole
export const isVeinSet = (model, used) => (model.plane.rmsOffPlane != null && model.plane.rmsOffPlane > 10 * Math.max(model.thickness.trueMean || 0, 0.5)) || used.length / Math.max(1, holesOf(used)) > 2.5;

// the cuts of each hole with only a waste band between them as one: under veinSheets' limit across the vein, and under twice it along the hole (a hole
// running down the vein leaves it and comes back). Never a band thicker than the two cuts beside it put together (Matt, 2026-12-29: the 1 m limit made cuts of
// centimetres a vein of waste): each band against its own two neighbours as logged, in metres along the hole, so neither the end the hole is read from
// nor the other bands of a run change it. -> [{ ...cut, parts: the cuts as logged }] in the order given
export function joinBands(list, normal) {
  const { n } = planeFrame(normal), at = (p) => n[0] * p.x + n[1] * p.y + n[2] * p.z, least = 0.99 * Math.max(WASTE_M, WASTE_SHARE * mean(list.map((i) => Math.abs(at(i.hw) - at(i.fw)))));
  const out = [];
  for (const own of Map.groupBy(list.map((i, k) => ({ i, k })), (q) => q.i.holeId).values()) {
    let last = null, above = null;
    for (const { i, k } of own.sort((a, b) => a.i.from - b.i.from)) {
      if (last && i.from - above.to <= above.to - above.from + i.to - i.from + 1e-6 && Math.abs(at(i.hw) - at(last.cut.fw)) < least && Math.hypot(i.hw.x - last.cut.fw.x, i.hw.y - last.cut.fw.y, i.hw.z - last.cut.fw.z) < 2 * least) {
        const parts = [...(last.cut.parts || [last.cut]), i]; last.cut = { ...last.cut, to: i.to, fw: i.fw, parts };
      } else out.push(last = { cut: i, k });
      above = i;
    }
  }
  return out.sort((a, b) => a.k - b.k).map((o) => o.cut);
}

/**
 * fit: { model, coreWins, fitted0 } — the whole list's own model (its attitude); list: the cuts { holeId, from, to, hw, fw }; build: buildVeinModel;
 * size: the typed { cellSize, searchRadius } (0: automatic); isRock: lib/veinSheets.js rockBetween
 * -> [{ model, used, coreWins, fitted0, folded?, byRock?, twice: [the holes that still cut it twice], set: a vein set, not to be made,
 *       bands?: { holes: [the holes with a band], share: of the solid's volume } }]
 */
export function veinPieces({ model, coreWins, fitted0 }, list, { build, size, isRock }) {
  const setN = normalOf(model.plane.dip, model.plane.dipDir), source = model.plane.attitudeSource, whose = { coreWins, fitted0 };
  const on = (used, { dip, dipDir }, grid, planar, plane) => { const m = build(used, { cellSize: grid.cellSize, searchRadius: grid.searchRadius, dip, dipDir, attitudeSource: source, planar }); if (plane) Object.assign(m.plane, plane); return m; };
  const folds = (used, n) => foldTest(used.map(midOf), n).folded;
  const first = () => {
    if (folds(list, setN)) return [{ model, used: list, ...whose, folded: true, twice: holesTwice(list, setN, isRock) }];
    const own = !coreWins && source === "fitted to intercept midpoints";
    const { sheets, byRock, normal } = veinSheets(list, { normal: setN, thick: model.thickness.trueMean || 0, isRock, refit: own }), at = byRock && own ? attitudeOf(normal) : model.plane;
    if (sheets.length === 1) return [{ model: on(list, model.plane, model.grid, true, { rmsOffPlane: model.plane.rmsOffPlane, planarity: model.plane.planarity }), used: list, ...whose, twice: sheets[0].twice }];
    return sheets.map((s) => {
      const used = s.ids.map((i) => list[i]), folded = byRock && folds(used, normal);
      return { model: on(used, at, byRock ? size /* its own Search: two cuts in one hole stand a few metres apart */ : model.grid, !folded, { rmsOffPlane: s.rms, planarity: null }), used, ...whose, byRock, ...(folded ? { folded } : {}), twice: s.twice };
    });
  };
  // most of its holes cut it twice: two veins that fold together?
  const again = (p) => {
    if (p.set || p.used.length < 7 || p.twice.length <= holesOf(p.used) / 2) return [p];
    const n = normalOf(p.model.plane.dip, p.model.plane.dipDir), shape = foldShape(p.used.map(midOf), n); if (!shape) return [p];
    const off = (q, h) => ({ x: q.x - n[0] * h, y: q.y - n[1] * h, z: q.z - n[2] * h }), level = p.used.map((i) => { const h = shape(midOf(i)); return { ...i, hw: off(i.hw, h), fw: off(i.fw, h) }; });
    const { sheets } = veinSheets(level, { normal: n, thick: model.thickness.trueMean || 0, isRock, rockOnly: true }); if (sheets.length < 2) return [p];
    const parts = sheets.map((s) => { const used = s.ids.map((i) => p.used[i]), folded = folds(used, n), m = on(used, p.model.plane, size, !folded, { rmsOffPlane: rmsOf(used, n), planarity: null }); return { model: m, used, ...whose, byRock: true, ...(folded ? { folded } : {}), twice: s.twice, set: isVeinSet(m, used) }; });
    return parts.some((q) => q.set) ? [p] : parts;
  };
  const joined = (p) => {
    const n = normalOf(p.model.plane.dip, p.model.plane.dipDir), used = p.set ? p.used : joinBands(p.used, n); if (used.length === p.used.length) return p;
    const pl = p.model.plane, was = p.model.grid, held = { rmsOffPlane: pl.rmsOffPlane, planarity: pl.planarity }, holes = used.filter((i) => i.parts).map((i) => String(i.holeId)), at = [...new Set(holes)];
    let m = null, grid = was;
    if (at.length >= 3 && at.length > holesOf(used) / 2) { const own = on(used, pl, size, pl.planar, held); if (own.grid.searchRadius > was.searchRadius) { m = own; grid = own.grid; } } // most holes were counted twice: the spacing read was the two cuts', not the holes'
    m ||= on(used, pl, was, pl.planar, held);
    // the waste: the same solid with each joined cut only as thick as the vein in it
    const vein = used.map((i) => { if (!i.parts) return i; const r = i.parts.reduce((s, q) => s + q.to - q.from, 0) / (i.to - i.from), c = midOf(i), to = (q) => ({ x: c.x + (q.x - c.x) * r, y: c.y + (q.y - c.y) * r, z: c.z + (q.z - c.z) * r }); return { ...i, hw: to(i.hw), fw: to(i.fw) }; });
    const all = veinVolumeParts(m).total, ore = veinVolumeParts(on(vein, pl, grid, pl.planar)).total;
    return { ...p, model: m, used, twice: holesTwice(used, n, isRock), bands: { holes: at, share: all > 0 ? Math.max(0, 1 - ore / all) : 0 } };
  };
  return first().map((p) => ({ ...p, set: isVeinSet(p.model, p.used) })).flatMap(again).map(joined);
}
