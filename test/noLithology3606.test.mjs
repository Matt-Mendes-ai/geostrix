// TASKS.csv #3606 (Fireweed rehearsal, Macpass: assays only, no logs) — Litho groups, Modelling codes and Correlation opened with live controls and no
// word that the project has no lithology (Implicit surface and Strat. stack said it); the cluster note said 'logged holes' with nothing logged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

test("the three panes lead with the no-lithology line; the cluster note says 'holes' with nothing logged", () => {
  const m = modellingPanesSource().replace(/\r\n/g, "\n");
  const LINE = '{!litho_units.length && emptyPaneHint(tr("No lithology intervals loaded — import them on the StrixViewer tab (Add layer › Lithology), or load the sample project."))}{/* TASKS.csv #3606';
  for (const title of ["Modelling codes", "Lithology groups", "Section correlation"]) {
    const i = m.indexOf(`{paneHeader("${title}",`);
    assert.ok(i > 0, title);
    assert.ok(m.slice(i, i + 400).includes(LINE), `${title}: the line right under its header`);
  }
  // #4122 — the note no longer counts the holes (its line above says the clusters and the gap), so it never says 'logged' with nothing logged
  assert.ok(m.includes('{tr("One model would span the gaps. Model one cluster at a time:")'), "the note's one sentence");
  assert.ok(!/logged holes in the model area/.test(m), "no 'logged holes' wording left");
});
