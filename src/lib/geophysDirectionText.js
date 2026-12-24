// TASKS.csv #770, #5496 — plain words for the vector inversion's direction summary: where the strongest cells point, and whether that is far
// enough from today's field for remanence to matter. Thresholds are deliberately coarse: a direction from a potential-field inversion is an
// estimate, not a palaeomagnetic measurement. Each sentence is one tr() text: the verdicts were English fragments set into a translated sentence.
import { trueDeclination } from "./inversion.js";
import { t as tr } from "./i18n.js";

export function remanenceText(direction, convergence) {
  const a = direction?.angleToInducingField;
  if (a == null) return null; // TASKS.csv #5493 — no direction, or the cells cancel out (potential.py MIN_CONSISTENCY); the panel says so
  const said = [tr("The {cells} strongest cells: inclination {inclination}°, declination {dec}° (true north), {a}° from the inducing field.", {
    cells: direction.cells.toLocaleString(), inclination: direction.inclination.toFixed(0), dec: trueDeclination(direction.declinationGrid, convergence).toFixed(0), a: a.toFixed(0),
  })];
  // Found live on the Harry sample (magnetic LOWS from magnetite destruction on a regional gradient, base level removed): the vector inversion
  // fitted the lows with magnetization almost opposite the field. A deficit and a reversed source look the same to it; say so.
  if (a >= 135) said.push(tr("Nearly opposite today's field: reversed remanence, or a magnetic low (magnetite destroyed by alteration, for example). Check the geology and the logs."));
  else if (a >= 30) said.push(tr("Far from today's field: remanence is likely, and a susceptibility inversion would misplace this body."));
  else if (a >= 15) said.push(tr("Somewhat off today's field: some remanence is possible."));
  else said.push(tr("Close to today's field: mostly induced, so the susceptibility inversion is a fair model too."));
  if (direction.consistency < 0.7) said.push(tr("The cells' directions scatter (consistency {c} of 1): a rough direction.", { c: direction.consistency.toFixed(2) }));
  return said.join(" ");
}
