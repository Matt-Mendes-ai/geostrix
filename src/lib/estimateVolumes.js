// TASKS.csv #5613 — the grade shell no longer limits a block estimate by default, so every result says both volumes at or above the shell's cut-off,
// and how much of an unlimited one lies farther than one hole spacing from any sample (grade spread over the whole grid has to be seen).

// `blocks`: the estimate's cells ({ x, y, z, dx, dy, dz, value }) or the worker's columns ({ n, dx, dy, dz, x[], y[], z[], value[] })
function eachBlock(blocks, fn) {
  if (Array.isArray(blocks)) { for (const c of blocks) fn(c.x, c.y, c.z, c.dx * c.dy * c.dz, c.value); return; }
  const v = (blocks?.n || 0) && blocks.dx * blocks.dy * blocks.dz;
  for (let i = 0; i < (blocks?.n || 0); i++) fn(blocks.x[i], blocks.y[i], blocks.z[i], v, blocks.value[i]);
}

// m³ of the blocks at or above the cut-off; `keep(x, y, z)` false leaves a block out (the ground, a design string)
export function volumeAbove(blocks, cutoff, keep = null) {
  let m3 = 0;
  eachBlock(blocks, (x, y, z, v, value) => { if (value >= cutoff && (!keep || keep(x, y, z))) m3 += v; });
  return m3;
}

// the share, by volume, of the blocks at or above `cutoff` (all of them without one) whose centre is more than `distance` from every sample;
// null without blocks, samples or a distance. Samples are binned on a grid of that size, so a block looks at its 27 neighbouring bins only.
export function farShare(blocks, samples, distance, cutoff = -Infinity) {
  if (!(distance > 0) || !samples?.length) return null;
  const bins = new Map(), at = (v) => Math.floor(v / distance), key = (i, j, k) => `${i},${j},${k}`, d2 = distance * distance * (1 + 1e-9);
  for (const s of samples) { const k = key(at(s.x), at(s.y), at(s.z)); const b = bins.get(k); if (b) b.push(s); else bins.set(k, [s]); }
  const near = (x, y, z) => {
    const i = at(x), j = at(y), k = at(z);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++)
      for (const s of bins.get(key(a, b, c)) || []) if ((s.x - x) ** 2 + (s.y - y) ** 2 + (s.z - z) ** 2 <= d2) return true;
    return false;
  };
  let all = 0, far = 0;
  eachBlock(blocks, (x, y, z, v, value) => { if (cutoff === -Infinity || value >= cutoff) { all += v; if (!near(x, y, z)) far += v; } });
  return all > 0 ? far / all : null;
}

export const volumeText = (m3) => (m3 >= 1e5 ? `${(m3 / 1e6).toFixed(2)} Mm³` : `${Math.round(m3).toLocaleString()} m³`);
