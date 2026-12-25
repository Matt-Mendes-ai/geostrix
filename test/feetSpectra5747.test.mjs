// TASKS.csv #5747 — spectra whose depths are in feet were placed at three times their depth, or left out as past the end of the hole, with nothing said.
// SYNTHETIC holes, depths and curves.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readTable, readReadings, readSampleList } from "../src/lib/spectra/table.js";
import { tableFeet, namesFeet } from "../src/lib/depthUnit.js";

const wl = Array.from({ length: 24 }, (_, i) => 2100 + 10 * i), v = wl.map(() => "0.45"), H = "DH-23-001", holes = [{ hole_id: H, length: 100 }];
const csv = (...rows) => rows.map((r) => r.join(",")).join("\n");
const feetOf = (t) => tableFeet(t.headers, t.rows[0], [t.guess.from >= 0 ? t.guess.from : t.guess.depth]);

test("#5747 a depth column that says feet is found and read in feet", () => {
  for (const head of ["Depth_ft", "Depth (ft)", "DEPTH FEET", "ft_depth"]) {
    const t = readTable(csv(["Hole", head, ...wl], [H, "100", ...v], [H, "300", ...v], [H, "400", ...v]));
    assert.equal(t.guess.depth, 1, head); assert.equal(feetOf(t), true, head);
    const out = readReadings(t, t.guess, holes, { feet: feetOf(t) });
    assert.deepEqual(out.readings.map((r) => r.at), [30.48, 91.44], head); assert.equal(out.left.pastEnd, 1, "400 ft is 121.92 m");
  }
  const t = readTable(csv(["Hole", "From_ft", "To_ft", ...wl], [H, "100", "101", ...v]));
  assert.deepEqual([t.guess.from, t.guess.to], [1, 2]);
  assert.deepEqual(readReadings(t, t.guess, holes, { feet: true }).readings.map((r) => [r.at, r.to]), [[30.48, 30.7848]]);
});

test("#5747 metres, and a header that says nothing, are read as before; metres win when a file gives both", () => {
  for (const head of ["Depth", "Depth_m", "Depth (m)"]) { const t = readTable(csv(["Hole", head, ...wl], [H, "50", ...v])); assert.equal(feetOf(t), false, head); assert.equal(readReadings(t, t.guess, holes).readings[0].at, 50); }
  assert.equal(readTable(csv(["Hole", "Depth_ft", "Depth_m", ...wl], [H, "100", "30.48", ...v])).guess.depth, 2);
  assert.equal(readTable(csv(["Hole", "shaft", "left", ...wl], [H, "1", "2", ...v])).guess.depth, -1);
});

test("#5747 a row of units under the header", () => {
  const t = readTable(csv(["Hole", "Depth", ...wl], ["", "ft", ...wl.map(() => "")], [H, "100", ...v]));
  assert.equal(feetOf(t), true);
  assert.equal(readReadings(t, t.guess, holes, { feet: true }).readings[0].at, 30.48);
});

test("#5747 a reading per column: the sample list says feet, or the names do", () => {
  const names = ["S1_100ft", "S1_200ft"], t = readTable(csv(["nm", ...names], ...wl.map((w) => [w, "0.4", "0.5"])));
  const list = readSampleList(csv(["name", "hole", "depth_ft"], [names[0], H, "100"], [names[1], H, "200"]));
  assert.equal(list.size, 2); assert.equal(list.feet, true);
  assert.deepEqual(readReadings(t, { list }, holes, { feet: true }).readings.map((r) => r.at), [30.48, 60.96]);
  assert.equal(readSampleList(csv(["name", "hole", "depth"], [names[0], H, "100"])).feet, false);
  assert.equal(namesFeet(t.names), true);
  assert.deepEqual(readReadings(t, { fromNames: true, holeId: H }, holes, { feet: true }).readings.map((r) => r.at), [30.48, 60.96]);
  for (const n of [["S1_100m", "S1_200m"], ["S1_100", "S1_200"], ["core 3 aft", "core 4 aft"], []]) assert.equal(namesFeet(n), false, n.join());
  for (const n of ["DH-23-001_100-110ft", "DH-23-001_100-110_FT_wet", "DH-23-001 100' to 110'", "DH-23-001_100ft_110ft"]) assert.equal(namesFeet([n]), true, n);
});

test("#5747 the dialog offers Metres / Feet, set from the file", () => {
  const src = fs.readFileSync(new URL("../src/components/SpectraDialog.jsx", import.meta.url), "utf8");
  assert.match(src, /<DepthUnit /); assert.match(src, /readReadings\([^;]*feet/);
});
