// TASKS.csv #5753 — in a project in feet the exports that write positions down a hole say they are wrong. Made-up holes only.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { setUnitsProject } from "../src/lib/metreUnits.js";
import { installEpsgRegistry } from "../src/lib/crsDefs.js";
import { feetHolesNote, FEET_HOLES_FILE } from "../src/lib/metresBlock.js";

installEpsgRegistry(JSON.parse(fs.readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
after(() => setUnitsProject(null));
const FEET = { crsSet: true, epsg: 2285 }, METRES = { crsSet: true, epsg: 26910 };
const inclined = [{ hole_id: "SYN-1", dip: 60 }], vertical = [{ hole_id: "SYN-2", dip: 90 }, { hole_id: "SYN-3", dip: -90 }, { hole_id: "SYN-4" }, { hole_id: "SYN-5", dip: "" }];

test("#5753 said in a project in feet with an inclined hole, and only then", () => {
  assert.equal(feetHolesNote(inclined, FEET), FEET_HOLES_FILE, "English: the same words on screen and in a file");
  assert.equal(feetHolesNote([...vertical, { dip: "-55" }], FEET), FEET_HOLES_FILE, "a survey station counts");
  assert.equal(feetHolesNote(vertical, FEET), null, "vertical holes are where they say");
  assert.equal(feetHolesNote([], FEET), null);
  assert.equal(feetHolesNote(inclined, METRES), null);
  setUnitsProject(FEET);
  assert.equal(feetHolesNote(inclined), FEET_HOLES_FILE, "no project given: the open one");
});

// who writes positions down a hole and is not refused in feet (the 3D files and Grade x thickness are refused)
test("#5753 each of those exports carries it", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  for (const f of ["components/CompositingModal.jsx", "components/BestIntercepts.jsx", "components/BoundaryInterceptsModal.jsx", "modules/ViewerModule.jsx"]) {
    assert.match(src(f), /feetHolesNote\(/, f);
    assert.match(src(f), /saveFile\(\{[^\n]*\bnote\b/, `${f}: handed to the save`);
  }
  assert.match(src("lib/desktop.js"), /note\) announce\(\{ ok: true, name: suggestedName, message: note, sticky: true \}\)/, "it stays on screen until dismissed");
});
