// TASKS.csv #5285 (usability phase 3 sweep, Surface Geology, MapModelPanel) — "N polygon(s) could not be built: Kqm: <reason>" showed the raw thrown message with the
// unit glued in front. Now (describeError, #5214): what happened, the reason it gives as what to do, and each unit with its message behind More; the pane keeps the same under its button.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildIntrusionBodies } from "../src/modules/viewer/intrusionRun.js";
import { detailsText } from "../src/lib/noticeDetails.js";
import { noticeLevel, noticeText } from "../src/lib/notices.js";

const E0 = 500000, N0 = 6000000;
const square = [[E0, N0], [E0 + 400, N0], [E0 + 400, N0 + 400], [E0, N0 + 400], [E0, N0]];
const dot = [[E0, N0], [E0, N0], [E0, N0], [E0, N0]]; // fewer than three distinct points: intrusionBody throws
const terrain = { bbox: [E0 - 100, N0 - 100, E0 + 500, N0 + 500], gridW: 61, gridH: 61, elevations: Float32Array.from({ length: 61 * 61 }, () => 500) };
const run = (features, units) => {
  const notices = [];
  const r = buildIntrusionBodies({ layer: { features, categories: [] }, field: "UNIT", units, depthM: 100, wallDip: 90, flare: "out" }, {
    implicitGroupRef: { current: { add() {}, remove() {}, children: [] } }, implicitMeshesRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } },
    setImplicitSurfaces() {}, setNotices: (f) => notices.push(...f([])), terrain,
  });
  return { r, notices };
};

test("#5285 a polygon that cannot be built: the line says what happened and the reason; the unit and its message are behind More", () => {
  const { r, notices } = run([{ attributes: { UNIT: "Kqm" }, parts: [dot] }, { attributes: { UNIT: "Tgd" }, parts: [square] }], ["Kqm", "Tgd"]);
  const n = notices.find((x) => noticeLevel(x) === "error");
  assert.ok(n, notices.map((x) => noticeText(x)).join(" | "));
  assert.equal(noticeText(n), "1 polygon(s) could not be built. This polygon has fewer than three distinct points.");
  assert.ok(!noticeText(n).includes("Kqm"), "the unit is not glued to the message");
  assert.equal(detailsText(n.more.props.children.props.details), "Message: Kqm: This polygon has fewer than three distinct points.");
  assert.equal(r.added, 1, "the other unit is still built");
  assert.equal(r.failedNote, n, "the pane keeps the same notice under its button");
});

test("#5285 the pane draws that notice and its More, not its own copy of the wording", () => {
  const p = readFileSync(new URL("../src/components/MapModelPanel.jsx", import.meta.url), "utf8");
  assert.ok(p.includes("bodyMsg.failedNote") && !p.includes("polygon(s) could not be built: {list}"));
  assert.ok(!readFileSync(new URL("../src/modules/viewer/intrusionRun.js", import.meta.url), "utf8").includes("polygon(s) could not be built: {list}"));
});
