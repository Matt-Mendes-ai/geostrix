// TASKS.csv #5921 — New project on a local mine grid named a terrain file's CRS as the map's and left out what the tie did with it
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groundWhere } from "../src/lib/startChecklist.js";

const d = readFileSync(new URL("../src/components/StartDialogs.jsx", import.meta.url), "utf8");
test("#5921 on a mine grid the tie's note, or that the numbers were kept; elsewhere the CRS in words", () => {
  assert.equal(groundWhere({ epsgTag: 26910, tiedNote: "Through the tie." }, "UTM 10N"), "Through the tie.");
  assert.match(groundWhere({ epsgTag: 26910, tiedNote: null }, "UTM 10N"), /UTM 10N/);
  assert.equal(groundWhere({ epsgTag: null, tiedNote: null }, null), "");
  assert.match(d, /groundWhere\(parsed, /); assert.match(d, /parseDEMFiles\(tifs, [^\n]*untiedGrid: /);
});
