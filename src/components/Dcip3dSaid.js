// TASKS.csv #5980 — what in a finished 3D DC / IP model needs a look, a line each, in the same words for its two tools (several lines, an electrode array). The same goes into
// the models' records in English (lib/dcip3d.js voxel3dModels).
import { t as tr } from "../lib/i18n.js";

const sig3 = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));

// made: voxel3dModels' -> { notes: [one line each] }
export function doneNotes(made, { phase = false, unit = "mV/V" } = {}) {
  const notes = [];
  for (const { field, away } of made) {
    const dc = field === "resistivity", u = dc ? "ohm·m" : unit;
    for (const a of away) notes.push(tr("{what} {v}: {d} m from a current electrode, outside the receivers. Inside them: {w}.", { // #5980
      what: a.low ? tr("Lowest resistivity") : dc ? tr("Highest resistivity") : phase ? tr("Highest IP phase") : tr("Highest chargeability"), v: `${sig3(a.value)} ${u}`, d: Math.round(a.electrodeM), w: a.inside == null ? "–" : `${sig3(a.inside)} ${u}` }));
  }
  return { notes };
}
