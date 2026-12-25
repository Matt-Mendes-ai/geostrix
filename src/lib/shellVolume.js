// TASKS.csv #5725 (Matt's yes, 2026-12-25) — the volume of "Shell at this range" (lib/voxelShell.js) is that of its blocks, a partial one by its filled share,
// and not what the surface drawn through the blocks' centres encloses: that one moved with where Min stood between two blocks' values (280,112 / 207,667 /
// 144,221 m³ round 216,000 m³ of blocks), and disagreed with Grade-tonnage at the same range. Every place that shows or writes such a shell's volume asks here.
// In its record: blockVolumeM3 (not rounded), surfaceVolumeM3 (the mesh's), volumeM3 (the figure shown, rounded), savedEarlier (made before this).
import { blockVolume } from "./blockVolume.js";

const rangeShell = (p) => p?.cellsInRange > 0;
export const changedSince = (p) => !!(p?.manuallyEdited || p?.truncatedBy?.length); // sculpted, a piece taken out, or cut: its mesh's volume, in its record too

// -> null (not a range shell), or { m3: its blocks' volume | null (the drawn surface's is all there is), earlier }. A shell sculpted or cut since holds what its mesh
// holds. One saved earlier with "Largest body only" recorded the blocks of every body, not of the one kept: no share of them is guessed
export function shellFigure(s) {
  const p = s?.params;
  if (!rangeShell(p)) return null;
  const m3 = changedSince(p) ? null : p.blockVolumeM3 ?? (p.largestBodyOnly ? null : p.cellVolumeM3 ?? null);
  return { m3, earlier: !!p.savedEarlier || p.blockVolumeM3 == null };
}
// a mesh's own volume (lib/volumetrics.js) as this surface shows it; surfaceM3: what the mesh encloses, where that is another figure
export function withShell(s, vol) {
  const f = shellFigure(s);
  return f && vol?.watertight ? { ...vol, shell: f, ...(f.m3 != null ? { volumeM3: f.m3, surfaceM3: vol.volumeM3 } : {}) } : vol;
}

// the blocks in the shell's range in its model as it is now -> { n, filled, whole: their volume, a partial block whole } | null (the model is gone)
export const shellModel = (p, models) => (models || []).find((x) => (p.modelId ? x.id === p.modelId : x.name === p.model && (x.property || null) === (p.property ?? null)));
export function blocksNow(p, models) {
  const m = shellModel(p, models);
  if (!m?.cells) return null;
  const lo = p.rangeLow ?? -Infinity, hi = p.rangeHigh ?? Infinity;
  let n = 0, filled = 0, whole = 0;
  for (const c of m.cells) if (Number.isFinite(c.value) && c.value >= lo && c.value <= hi) { n++; filled += blockVolume(c); whole += c.dx * c.dy * c.dz; }
  return { n, filled, whole };
}
// -> their volume, or null: the model is gone, or no longer holds what was counted then (a whole block for a partial one until #5667)
function counted(p, models) {
  const b = blocksNow(p, models);
  return b?.n === p.cellsInRange && [b.filled, b.whole].some((v) => Math.round(v) === Math.round(p.cellVolumeM3)) ? b.filled : null;
}
export const shellAsMade = (s, models) => !rangeShell(s?.params) || counted(s.params, models) != null;

// a project's shells saved before this, on opening: the figure becomes the blocks', counted in the model while that is as it was, else as the record has it
export function settleShells(list, models) {
  const todo = (p) => rangeShell(p) && p.cellVolumeM3 > 0 && p.blockVolumeM3 == null && !p.largestBodyOnly && !changedSince(p);
  if (!list?.some((s) => todo(s?.params))) return list;
  return list.map((s) => {
    const p = s?.params;
    if (!todo(p)) return s;
    const m3 = counted(p, models) ?? p.cellVolumeM3;
    return { ...s, params: { ...p, volumeM3: Math.round(m3), ...(p.volumeM3 != null ? { surfaceVolumeM3: p.volumeM3 } : {}), blockVolumeM3: m3, savedEarlier: true } };
  });
}
