// TASKS.csv #5865 — the depth a DC / IP reading senses: half of its signal comes from above it in uniform ground (Roy & Apparao 1971; Edwards 1977).
// The 3D inversion's engine judges "Observed" by the same depth (dcip3d.py half_signal_depths, #5864); both are tested against the published values.
// The pseudo-section keeps its own convention, half the dipoles' separation (pseudoPositions, dcip.js).
//
// reading: [A, B, M, N] along the line, null for an electrode far away. The order within a pair, or of the pairs, makes no difference.
// The share from above depth z is a sum over the electrode pairs, 1 / r - 1 / sqrt(r^2 + 4 z^2), of the same sum at every depth (1 / r). For some
// layouts it does not rise steadily (Wenner beta passes 1 and comes back), but of 12,000 random layouts none passed one half more than once.
// -> metres, or null when the signal cancels in uniform ground: no geometric factor, so no apparent resistivity either.
export function halfSignalDepth([a, b, m, n]) {
  const t = [[a, m, 1], [a, n, -1], [b, m, -1], [b, n, 1]].filter(([p, q]) => p != null && q != null).map(([p, q, s]) => [Math.abs(p - q), s]);
  if (!t.length || t.some(([r]) => !(r > 0))) return null;
  const all = t.reduce((v, [r, s]) => v + s / r, 0), size = t.reduce((v, [r]) => v + 1 / r, 0);
  if (!(Math.abs(all) > 1e-9 * size)) return null;
  const above = (z) => t.reduce((v, [r, s]) => v + s * (1 / r - 1 / Math.sqrt(r * r + 4 * z * z)), 0) / all;
  let lo = 0, hi = t.reduce((v, [r]) => Math.max(v, r), 0);
  while (above(hi) < 0.5) hi *= 2;
  for (let i = 0; i < 50; i++) { const z = (lo + hi) / 2; if (above(z) < 0.5) lo = z; else hi = z; }
  return (lo + hi) / 2;
}
