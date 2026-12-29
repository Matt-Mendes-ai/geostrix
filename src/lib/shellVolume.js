// TASKS.csv #5725 (Matt's yes, 2026-12-25) — the volume of "Shell at this range" (lib/voxelShell.js) is that of its blocks, a partial one by its filled share,
// and not what the surface drawn through the blocks' centres encloses: that one moved with where Min stood between two blocks' values (280,112 / 207,667 /
// 144,221 m³ round 216,000 m³ of blocks), and disagreed with Grade-tonnage at the same range. Every place that shows or writes such a shell's volume asks here.
// In its record: blockVolumeM3 (not rounded), surfaceVolumeM3 (the mesh's), volumeM3 (the figure shown, rounded), savedEarlier (made before this).
import { blockVolume } from "./blockVolume.js";
import { blocksOnce } from "./repeatedBlocks.js";
import { insideOnly } from "./viewer/geomath.js"; // TASKS.csv #5863
import { seenBy } from "./seenBody.js"; // TASKS.csv #5877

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

// the blocks in the shell's range in its model as it is now -> { n, filled, whole: their volume, a partial block whole; listed: the same with a repeated block counted each
// time, as a shell made before TASKS.csv #5761 recorded it } | null (the model is gone)
export const shellModel = (p, models) => (models || []).find((x) => (p.modelId ? x.id === p.modelId : x.name === p.model && (x.property || null) === (p.property ?? null)));
// TASKS.csv #5863 — a shell of measured ground only holds no unmeasured block, however the model is shown since
// #5877 — nor does another body stated since for a magnetic or gravity model change which blocks it was made of
export const shellCells = (p, m) => (insideOnly(p.blocksCounted) ? m.cells.filter((c) => (p.seenBody ? seenBy(c, p.seenBody, p.seenBody.reference) : !c.unmeasured)) : m.cells);
export function blocksNow(p, models) {
  const m = shellModel(p, models);
  if (!m?.cells) return null;
  const lo = p.rangeLow ?? -Infinity, hi = p.rangeHigh ?? Infinity;
  const sum = (cells) => {
    let n = 0, filled = 0, whole = 0;
    for (const c of cells) if (Number.isFinite(c.value) && c.value >= lo && c.value <= hi) { n++; filled += blockVolume(c); whole += c.dx * c.dy * c.dz; }
    return { n, filled, whole };
  };
  const cells = shellCells(p, m), once = blocksOnce(cells), b = sum(once.cells);
  return { ...b, listed: once.same ? sum(cells) : b };
}
// -> blocksNow, or null: the model is gone, or no longer holds what was counted then (a whole block for a partial one until #5667)
function counted(p, models) {
  const b = blocksNow(p, models);
  return b && [b, b.listed].some((q) => q.n === p.cellsInRange && [q.filled, q.whole].some((v) => Math.round(v) === Math.round(p.cellVolumeM3))) ? b : null;
}
export const shellAsMade = (s, models) => !rangeShell(s?.params) || counted(s.params, models) != null;

// a project's shells saved before this, on opening: the figure becomes the blocks', counted in the model while that is as it was, else as the record has it
export function settleShells(list, models) {
  const todo = (p) => rangeShell(p) && p.cellVolumeM3 > 0 && p.blockVolumeM3 == null && !p.largestBodyOnly && !changedSince(p);
  if (!list?.some((s) => rangeShell(s?.params) && s.params.blockVolumeM3 == null)) return list;
  return list.map((s) => {
    const p = s?.params;
    if (!todo(p)) { // #5766: the count of its blocks alone, or it would no longer be known as its model's once the repeats are out
      const b = rangeShell(p) && p.blockVolumeM3 == null ? counted(p, models) : null;
      if (!b || b.n === p.cellsInRange) return s;
      const { cellsKept: _listed, ...rest } = p; // #5801: the kept body's count was taken with the repeats too, and is not counted again here: not shown
      return { ...s, params: { ...rest, cellsInRange: b.n, cellVolumeM3: Math.round(b.filled) } };
    }
    const b = counted(p, models), m3 = b?.filled ?? p.cellVolumeM3, again = b && b.n !== p.cellsInRange; // #5761
    return { ...s, params: { ...p, ...(again ? { cellsInRange: b.n, cellVolumeM3: Math.round(m3) } : {}), volumeM3: Math.round(m3), ...(p.volumeM3 != null ? { surfaceVolumeM3: p.volumeM3 } : {}), blockVolumeM3: m3, savedEarlier: true } };
  });
}
