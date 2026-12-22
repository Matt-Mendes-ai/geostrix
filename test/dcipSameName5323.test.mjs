// TASKS.csv #5323 (data-loss review, finding 8) — a second grid with the same line names replaced the first grid's readings, position and inversion in silence
// ("Kept 12 lines"). The same readings are a re-import and replace as before; other readings are kept beside it as "L1000E (2)". Synthetic lines only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lineNameFor } from "../src/lib/dcipLineName.js";

const data = (rho) => ({ readings: rho.map((_, i) => [i * 10, i * 10 + 10, i * 10 + 20, i * 10 + 30]), rho, ip: null });
const north = { id: "a", name: "L1000E", ...data([100, 200]), section: { result: { cells: [1, 2] } } };

test("#5323 the same readings are a re-import: the same line", () => {
  assert.equal(lineNameFor([north], "L1000E", data([100, 200])), "L1000E");
  assert.equal(lineNameFor([], "L1000E", data([1])), "L1000E");
});
test("#5323 other readings under a name in use are kept beside it", () => {
  assert.equal(lineNameFor([north], "L1000E", data([7, 8, 9])), "L1000E (2)");
  const south = { id: "b", name: "L1000E (2)", ...data([7, 8, 9]) };
  assert.equal(lineNameFor([north, south], "L1000E", data([5])), "L1000E (3)");
  assert.equal(lineNameFor([north, south], "L1000E", data([7, 8, 9])), "L1000E (2)", "a re-import of the second grid goes back to its own line");
  assert.equal(lineNameFor([south], "L1000E", data([4])), "L1000E", "the plain name is free again");
});
test("#5323 the same readings with other errors do not throw away an inversion", () => {
  assert.equal(lineNameFor([{ ...north, err: [5, 5] }], "L1000E", { ...data([100, 200]), err: [9, 9] }), "L1000E (2)");
  assert.equal(lineNameFor([{ id: "c", name: "L2", ...data([1]) }], "L2", { ...data([1]), err: [3] }), "L2", "no inversion to lose: a re-import with errors replaces");
});
test("#5323 an imported section (no readings) does not take another line's place", () => {
  const empty = { readings: [], rho: [], ip: null };
  assert.equal(lineNameFor([north], "L1000E", { ...empty, section: { result: { cells: [9] } } }), "L1000E (2)", "it would wipe the readings");
  const ubc = { id: "d", name: "S1", ...empty, section: { result: { cells: [1] } } };
  assert.equal(lineNameFor([ubc], "S1", { ...empty, section: { result: { cells: [1] } } }), "S1");
  assert.equal(lineNameFor([ubc], "S1", { ...empty, section: { result: { cells: [2] } } }), "S1 (2)");
});
test("#5323 all the ways in name the line first: one file, several lines of one file, several files, an imported section, Keep and Invert", () => {
  const src = readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8");
  assert.ok(src.split("lineNameFor(").length - 1 >= 5, "one per way in, and the pane's own save of a file not yet bound to a line");
  assert.match(src, /Kept apart as \{names\}\./);
});
