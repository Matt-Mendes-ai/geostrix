// Synthetic grade fixtures for the guided Grade model tests of Codex audit 37 (TASKS.csv #5068-#5072): four vertical 200 m holes 100 m apart, forty
// one-metre Au assays, a low background and a higher group. Made-up ids and numbers.
export const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
export const collarsOf = (ids = HOLES, x0 = 0) => ids.map((hole_id, i) => ({ hole_id, x: x0 + (i % 2) * 100, y: Math.floor(i / 2) * 100, z: 500, azimuth: 0, dip: -90, length: 200 }));
export function baseAssays(ids = HOLES) {
  const out = [];
  ids.forEach((hole_id, h) => { for (let k = 0; k < 10; k++) out.push({ hole_id, from: 20 + k, to: 21 + k, values: { Au: k < 6 ? 0.3 + 0.05 * k + 0.01 * h : 4 + 0.5 * (k - 6) + 0.1 * h } }); });
  return out;
}
export const ctxOf = (collars, assays, gradePrep = null) => ({ collars, assays, survey: [], assayElements: [{ symbol: "Au", unit: "ppm" }], hasDensity: false, gradeTrend: false, shownElements: [], gradePrep });
