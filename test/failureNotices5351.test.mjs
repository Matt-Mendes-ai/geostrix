// TASKS.csv #5351 — a failure said in words the severity pattern does not know showed grey, and in the 3D View faded. These are marked
// where they are raised; widening the pattern would have reddened successes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SITES, findSites } from "./failureSites5351.mjs";
import { asFailure, notice, noticeLevel, noticeText } from "../src/lib/notices.js";
import { noCollarsNotice } from "../src/lib/noCollars.js";

test("asFailure keeps the text and makes it an error", () => {
  const n = notice("Enter a numeric cut-off grade.");
  assert.equal(noticeLevel(n), "info"); // the wording alone does not say it failed
  assert.equal(noticeLevel(asFailure(n)), "error");
  assert.equal(noticeText(asFailure(n)), noticeText(n));
});

for (const [file, keys] of Object.entries(SITES)) {
  test(`${file}: its failures are errors`, () => {
    const found = findSites(fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), keys);
    for (const k of keys) assert.ok(found.some((s) => s.key === k), `not found: ${k}`);
    assert.deepEqual(found.filter((s) => !s.marked).map((s) => s.key), []);
  });
}

test("a run refused for want of collars is an error, with and without intervals waiting", () => {
  assert.equal(noticeLevel(noCollarsNotice("the model", {}, [])), "error");
  assert.equal(noticeLevel(noCollarsNotice("the model", { litho: [{ hole_id: "A" }] }, [])), "error");
});

test("a pick that could not be oriented is an error", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(src, /res\.failed\.length \? errorNotice\(line\) : line/);
});

// Left quiet on purpose: nothing was wrong, or GeoStrix made its usual choice
test("a user's own cancel and a usual modelling choice stay quiet", () => {
  const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const quiet = [["modules/viewer/modellingRuns.js", ["Stack run cancelled before solving", "Structure model cancelled before solving", "No terrain is loaded, so no predicted geological map"]],
    ["lib/sculptActions.js", ["Offset is 0", "No vertices within"]], ["modules/viewer/importSolid.js", ["{unit} was left out"]], ["modules/ViewerModule.jsx", ["Theme \"{name}\" refers to"]]];
  for (const [f, keys] of quiet) {
    const found = findSites(read(f), keys);
    for (const k of keys) assert.ok(found.some((s) => s.key === k), `not found: ${k}`);
    assert.deepEqual(found.filter((s) => s.marked).map((s) => s.key), []);
  }
});
