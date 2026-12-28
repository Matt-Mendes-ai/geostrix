// TASKS.csv #5927 — what the graph of a pixel's spectrum shows: which bands, and where it is grey. Pure.
export const REMOVED_FROM = 2050, REMOVED_TO = 2450; // the shortwave absorptions (Al-OH, Mg-OH, carbonate)
// the bands to draw, in wavelength order; with the continuum removed only those of 2,050-2,450 nm, when the file has at least five there
export function graphBands(wl, removed) {
  const order = Array.from(wl, (_, i) => i).filter((i) => Number.isFinite(wl[i])).sort((a, b) => wl[a] - wl[b]);
  return removed ? order.filter((i) => wl[i] >= REMOVED_FROM && wl[i] <= REMOVED_TO) : order;
}
export const canRemove = (wl) => graphBands(wl, true).length >= 5;
// the stretches of bands with no data, [[from, to] nm], and whether water vapour alone accounts for them
const WATER = [[1290, 1510], [1740, 2060]];
export function graphRuns(wl, empty = []) {
  const no = new Set(empty), order = graphBands(wl, false), runs = [];
  order.forEach((i, k) => {
    if (!no.has(i)) return;
    const half = (j) => (j >= 0 && j < order.length ? Math.abs(wl[order[j]] - wl[i]) / 2 : 0), a = wl[i] - half(k - 1), b = wl[i] + half(k + 1), last = runs[runs.length - 1];
    if (last && a <= last[1] + 1e-6) last[1] = b; else runs.push([a, b]);
  });
  return { runs, water: runs.length > 0 && runs.every(([a, b]) => WATER.some(([p, q]) => a >= p && b <= q)) };
}
