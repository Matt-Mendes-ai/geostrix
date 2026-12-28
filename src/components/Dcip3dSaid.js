// TASKS.csv #5980 — what in a finished 3D DC / IP model needs a look, a line each, in the same words for its two tools (several lines, an electrode array). The same goes into
// the models' records in English (lib/dcip3d.js voxel3dModels).
import { t as tr } from "../lib/i18n.js";

const sig3 = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(3)));

// made: voxel3dModels' -> { notes: [one line each], more: what goes under Details, or "" }
export function doneNotes(made, { phase = false, unit = "mV/V" } = {}) {
  const notes = [];
  let more = "";
  for (const { field, away, range } of made) {
    const dc = field === "resistivity", u = dc ? "ohm·m" : unit;
    for (const a of away) notes.push(tr("{what} {v}: {d} m from a current electrode, outside the receivers. Inside them: {w}.", { // #5980
      what: a.low ? tr("Lowest resistivity") : dc ? tr("Highest resistivity") : phase ? tr("Highest IP phase") : tr("Highest chargeability"), v: `${sig3(a.value)} ${u}`, d: Math.round(a.electrodeM), w: a.inside == null ? "–" : `${sig3(a.inside)} ${u}` }));
    if (range) { // #5981
      notes.push(tr("{k} of {n} resistivity blocks lie far outside the readings ({a}–{b} ohm·m).", { k: (range.below + range.above).toLocaleString(), n: range.n.toLocaleString(), a: sig3(range.dataMin), b: sig3(range.dataMax) }));
      more = tr("Below 1/{f} or above {f}× the readings; the model runs {lo}–{hi}. Check electrode positions, the return electrode and poorly fitted readings.", { f: range.factor, lo: sig3(range.lo), hi: sig3(range.hi) });
    }
  }
  return { notes, more };
}
