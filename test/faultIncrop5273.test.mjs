// TASKS.csv #5273 (found in #5268) — GeoStrix's own incrop lines of a modelled fault ('Incrop lines (Fault: FE curved)', its unit field
// naming the fault) were offered as mapped-fault evidence, because a line whose attribute says 'fault' is read as a mapped fault: the
// model's output would feed back into it. Layers GeoStrix made (incrop lines, known by their provenance, not their name) are left out;
// a layer the user brought in that names a fault is still offered. Made-up layers only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mappedFaultFeatures, faultInventory, modelMadeLayer } from "../src/lib/faultInventory.js";
import { incropLayer, INCROP_TOOL } from "../src/lib/incropLines.js";

const line = (x) => [[x, 0, 100], [x, 500, 100]];
const incrops = incropLayer([{ unit: "Fault: FE curved", color: "#c00", lines: [line(100)] }, { unit: "SST", color: "#0a0", lines: [line(300)] }], { name: "Incrop lines (Fault: FE curved, SST)" });
const mapped = { name: "Fault traces 2023", geomType: "polyline", features: [{ geometry: line(200), parts: [line(200)], attributes: { type: "Fault", name: "Fault 7" } }] };
const named = { name: "Incrop lines (Fault 7)", geomType: "polyline", features: [{ geometry: line(250), parts: [line(250)], attributes: { unit: "Fault 7" } }] }; // the user's own, named like ours

test("#5273 the incrop lines GeoStrix made are not mapped faults; the user's fault layers still are, whatever their name", () => {
  const got = mappedFaultFeatures([incrops, mapped, named]);
  assert.deepEqual(got.map((m) => m.layer.name), ["Fault traces 2023", "Incrop lines (Fault 7)"]);
  assert.equal(faultInventory({ mapLayers: [incrops, mapped] }).mapped, 1);
});

test("#5273 a model-made layer is known by its provenance (lib/incropLines.js's tool name)", () => {
  assert.equal(modelMadeLayer(incrops), true);
  assert.equal(modelMadeLayer({ provenance: { tool: INCROP_TOOL } }), true);
  assert.equal(modelMadeLayer(mapped), false);
  assert.equal(modelMadeLayer(named), false);
});

test("#5273 the AI tools' map model never picks a model-made layer for the faults by itself", () => {
  const src = fs.readFileSync(new URL("../src/components/useMcpMapModel.js", import.meta.url), "utf8");
  assert.match(src, /if \(wantF === "auto"\) layerF = \[\.\.\.s\.lines\]\.filter\(\(l\) => !modelMadeLayer\(l\)\)/);
});
