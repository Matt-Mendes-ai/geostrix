// TASKS.csv #3679 — a block model reported on the whole grid beside its element's grade shell: at Tom West the default estimate put 16.8 Mm³
// at or above 2 % Zn where the 2 % shell encloses 4.6 Mm³, and nothing in the Grade-tonnage table pointed to the shell. The table now says
// how the two compare at the shell's cut-off when the model was not restricted to a solid and none is chosen.
import { gradeShellOf } from "./estimatePlane.js";
import { blockVolume } from "./blockVolume.js"; // TASKS.csv #5767

// model: a block model ({ cells: [{ value, dx, dy, dz }], params: { element, restrictedToVolumeName? } }); solids: the closed generated
// surfaces ({ id, name, vertices, indices, params: { tool, element, cutoff } }). -> null or { id, name, cutoff, shellM3, modelM3, notByDefault?, wallShare? }
export function shellComparison(model, solids) {
  const el = model?.params?.element;
  if (!el || model.params.restrictedToVolumeName || model.params.restrictedToVolume || model.params.heightsFrom /* #5543: the shell was built level, and would cut a body that bends */) return null;
  // TASKS.csv #3790 (Scottie Gold) — the NEWEST shell of the element was 'the' shell: after a forced Envelope of 1,059 m³ the table said 'the grade shell ... encloses 0.00 Mm³' beside a 0.67 Mm³ shell
  // at the same cut-off. The element's LARGEST shell is the comparison (a slim envelope is rarely what a report is read against); ties go to the newest
  // TASKS.csv #5614 — the rule of the estimate (gradeShellOf): a sound shell first, and why the shell is no default (notByDefault: "wall" with wallShare, or "misses")
  const along = (p) => p?.searchAlong?.id ?? null; // #5990: a shell along a surface and a model along none (or another) are not the same body
  const sh = gradeShellOf((solids || []).filter((q) => along(q.params) === along(model.params)).map((q) => ({ ...q, positions: q.vertices })), el);
  if (!sh) return null;
  let modelM3 = 0;
  for (const c of model.cells || []) if (c.value >= sh.cutoff) modelM3 += blockVolume(c) || 0; // #5767: a partial block by its filled share, as the table's
  const { volumeM3: shellM3, ...shell } = sh;
  return shellM3 > 0 ? { ...shell, shellM3, modelM3 } : null;
}
