// TASKS.csv #5726 — Grade-tonnage says on its face that a grade shell does not limit the model; a 37.5 m reach limit reads 37.5; long model names give different files.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeFileName } from "../src/lib/desktop.js";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("#5726 Grade-tonnage: 'not limited to the grade shell' is outside every fold", () => {
  const s = src("components/GradeTonnageModal.jsx"), at = s.indexOf("<ShellNotLimiting"), opens = s.slice(0, at).split(/<MoreFold(?=[ >])/).length, shuts = s.slice(0, at).split("</MoreFold>").length;
  assert.ok(at > 0 && opens === shuts, "no fold is open where it is drawn");
  assert.equal(s.split("<ShellNotLimiting").length, 2, "said once");
});

test("#5726 the reach limit is printed to a tenth of a metre", () => {
  for (const f of ["modules/viewer/ClosureNote.jsx", "modules/viewer/guided/guidedTools.js"]) assert.doesNotMatch(src(f), /Math\.round\((params|p)\.reachLimitM\)/, f);
});

test("#5726 models whose names differ only at the end are offered different file names", () => {
  const long = "Zn inverse distance squared inside the grade shell of 1 % capped, 10 m blocks, ", a = safeFileName(`${long}run A`), b = safeFileName(`${long}run B`);
  assert.notEqual(a, b); assert.ok(a.length <= 60 && a.startsWith("Zn_inverse_distance") && a.endsWith("run_A"), a);
  assert.equal(safeFileName("Zn model"), "Zn_model");
});
