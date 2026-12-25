// TASKS.csv #5748 — a mineral table with "Depth (ft)" was refused ("No depths in this table"), or, dropped on the window, not known as one. SYNTHETIC table and hole.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { looksLikeMineralLog, readMineralTable } from "../src/lib/mineralLog/table.js";
import { averageReadings } from "../src/lib/mineralLog/average.js";
import { tableFeet } from "../src/lib/depthUnit.js";

const M = ["Kaolinite", "Muscovite", "Chlorite", "Epidote", "Calcite"].map((m) => `${m} (SWIR test Mineral)`), FT = 0.3048;
// a reading every 0.05 ft over 40 ft: kaolinite to 20 ft, muscovite below
const line = (i) => { const d = i / 20; return [d, d < 20 ? 1 : 0, d < 20 ? 0 : 1, 0, 0, 0]; };
const table = (head, row = line, first = null) => [head, ...(first ? [first] : []), ...Array.from({ length: 800 }, (_, i) => row(i))].map((r) => r.join(",")).join("\n");
const objects = (text) => { const [h, ...r] = text.split("\n").map((l) => l.split(",")); return [h, r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]])))]; };
const feetOf = (t) => tableFeet([t.depthName], [t.depthUnit], [0]);
const collars = [{ hole_id: "DH-23-001", length: 12.192 }];
const average = (t, feet) => averageReadings(t, { holeId: "DH-23-001", kept: new Set(["Kaolinite", "Muscovite"]), length: 1, feet, collars });

test("#5748 a depth in feet is found, says so, and the lengths come out in metres", () => {
  for (const head of ["Depth_ft", "Depth (ft)", "Depth feet"]) {
    const text = table([head, ...M]);
    assert.ok(looksLikeMineralLog(...objects(text)), head);
    const t = readMineralTable(text);
    assert.equal(t.refused, undefined, head); assert.equal(feetOf(t), true, head);
    const out = average(t, true);
    assert.equal(out.below, 0); assert.equal(out.rows.at(-1).to, 12.192);
    assert.deepEqual(out.rows.map((r) => r.value).join(), [...Array(6).fill("Kaolinite"), ...Array(7).fill("Muscovite")].join(), "20 ft is 6.096 m");
  }
  const t = readMineralTable(table(["From_ft", "To_ft", ...M], (i) => { const [d, ...v] = line(i); return [d, d + 0.05, ...v]; }));
  assert.equal(feetOf(t), true); assert.ok(Math.abs(t.mid[0] - 0.025) < 1e-9);
});

test("#5748 a row of units under the header", () => {
  const t = readMineralTable(table(["Depth", ...M], line, ["ft", "", "", "", "", ""]));
  assert.equal(feetOf(t), true); assert.equal(t.mid.length, 800);
});

test("#5748 metres and a bare header stay metres; with both, metres are read and the feet column is no mineral", () => {
  for (const head of ["Depth", "Depth (m)"]) assert.equal(feetOf(readMineralTable(table([head, ...M]))), false, head);
  const both = table(["Depth (ft)", "Depth (m)", ...M], (i) => { const [d, ...v] = line(i); return [d, +(d * FT).toFixed(4), ...v]; });
  assert.ok(looksLikeMineralLog(...objects(both)));
  const t = readMineralTable(both);
  assert.equal(t.refused, undefined); assert.equal(feetOf(t), false); assert.equal(t.names.length, 5); assert.equal(t.mid[100], 1.524);
});

test("#5748 the dialog starts with the file's unit", () => {
  const src = fs.readFileSync(new URL("../src/components/MineralLogDialog.jsx", import.meta.url), "utf8");
  assert.match(src, /setFeet\(tableFeet\(/); assert.match(src, /<DepthUnit /);
});
