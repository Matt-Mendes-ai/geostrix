// TASKS.csv #5969 — the volume of a domain updated with new drilling (modules/viewer/domainUpdateRun.js): one figure for the message, the record and the card.
// It counted whole cells (648,000 m3) while the surface it drew held 273,039 m3 (WA lode gold, 0.303 g/t).
import { t as tr } from "../i18n.js";

// rep: updateReport's counts and .drawn (domainUpdate.js commonVolume of the old and the new surface); old, drawn: computeMeshVolume of each surface
// -> the record's volumeM3 { old, new, added, removed, mesh }: of the surfaces drawn, or of the cells counted when the new surface is not closed (mesh: null).
// added and removed come from the part the two surfaces share, so old + added - removed is new. An old surface not closed by its edges (a DXF of loose
// faces) is measured by the lines through it, as the run itself tells inside from outside
export function updateVolumes(rep, old, drawn) {
  const r = Math.round;
  if (!drawn.watertight || !rep.drawn) return { old: r(rep.oldM3), new: r(rep.newM3), added: r(rep.addedM3), removed: r(rep.removedM3), mesh: null };
  const o = r(old.watertight ? old.volumeM3 : rep.drawn.aM3), n = r(drawn.volumeM3), both = Math.min(o, n, r(rep.drawn.bothM3));
  return { old: o, new: n, added: n - both, removed: o - both, mesh: n };
}

// a saved record's figure -> { m3, cells: true when it counts whole cells }, or null. mesh first: a record saved before #5969 has the cells in `new`
export const updateVolume = (v) => (v && typeof v === "object" && Number.isFinite(v.mesh ?? v.new) ? { m3: v.mesh ?? v.new, cells: v.mesh == null } : null);

export const wholeCells = () => tr("whole cells");
