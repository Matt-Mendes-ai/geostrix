// TASKS.csv #5744 — a .geoh5 lists its objects by id, and the ids were random: holes and assay columns came back in another order each export.
// The ids now count up, so both come back as in the project. Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeGeoh5 } from "../src/lib/geoh5Write.js";
import { projectGeoh5Elements } from "../src/lib/geoh5Export.js";
import { geoh5ToProjectObjects } from "../src/lib/geoh5Import.js";

const holes = Array.from({ length: 12 }, (_, i) => `H${12 - i}`); // not alphabetical
const els = ["Zn", "Au", "Pb", "Cu", "Ag", "As"];
const store = {
  project: {}, layers: {}, customLayers: [],
  collars: holes.map((h, i) => ({ hole_id: h, x: 500000 + i * 10, y: 6000000, z: 100, length: 10, azimuth: 0, dip: 60 })),
  survey: [],
  assays: holes.map((h) => ({ hole_id: h, from: 0, to: 2, values: Object.fromEntries(els.map((e, i) => [e, i + 1])) })),
  assayElements: els.map((symbol) => ({ symbol, unit: "ppm" })),
};

test("#5744 holes and element columns come back in the project's order", async () => {
  const { bytes } = await writeGeoh5(projectGeoh5Elements(store).elements);
  const res = await geoh5ToProjectObjects(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const table = (re) => res.drillholeTables.find((f) => re.test(f.name)).text.trim().split("\r\n").map((l) => l.split(","));
  assert.deepEqual(table(/collars/).slice(1).map((r) => r[0]), holes);
  const head = res.drillholeTables.map((f) => f.text.split("\r\n")[0].split(",")).find((h) => h.includes("from"));
  assert.deepEqual(head.slice(3).map((h) => h.replace(/_ppm$/, "")), els);
});
