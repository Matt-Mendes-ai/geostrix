// TASKS.csv #2226 — veins logged as lithology codes reach the Vein / dyke tool and the halo; an empty list says why
import test from "node:test";
import assert from "node:assert/strict";
import { veinPickOf } from "../src/lib/viewer/veinIntercepts.js";
import { readFileSync } from "node:fs";
import { veinSourceUnits, setLithologyNoteRoles } from "../src/lib/layers.js";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs"; // TASKS.csv #4070 — the panes in their own files

test("the Veins log first, then the cross-cutting lithology codes as litho:<code>", () => {
  setLithologyNoteRoles(null);
  const layers = { vein: [{ value: "QZ" }, { value: "QZ" }], litho: [{ value: "SMP" }, { value: "Dyke" }, { value: "VQZ" }, { value: "" }] };
  assert.deepEqual(veinSourceUnits(layers), ["QZ", "litho:Dyke"]);
  // a role set in Modelling codes wins: VQZ marked cross-cutting, Dyke marked stratigraphic
  assert.deepEqual(veinSourceUnits(layers, { codes: [{ name: "VQZ", role: "cross-cutting" }, { name: "Dyke", role: "stratigraphic" }] }), ["QZ", "litho:VQZ"]);
  assert.deepEqual(veinSourceUnits({}), []);
});

test("the run reads the chosen layer; the halo offers Lithology; the pane says why the list is empty", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.ok(runs.includes("} = veinPickOf(veinPick, ctx);")); // #6014: moved to lib/viewer/veinIntercepts.js
  const mc = { codes: [{ name: "P1", role: "cross-cutting" }], assign: {}, ties: [] }, c = { modellingCodes: mc, lithoGroups: [{ name: "P1", codes: ["PA", "PB"] }] };
  const of = (pick) => { const p = veinPickOf(pick, c); return [p.layer, p.value, p.ofVein({ value: "QZ" }), p.ofVein({ value: "PA" })]; };
  assert.deepEqual([of("QZ"), of("litho:PA"), of("mcode:P1")], [["vein", "QZ", true, false], ["litho", "PA", false, true], ["litho", "P1", false, true]]); // #2533: modelling codes too
  assert.ok(runs.includes('source?.layer === "litho" ? "litho" : "alt"'));
  const panes = modellingPanesSource();
  assert.ok(panes.includes('layered("litho") && ["litho", tr("Lithology (a code set as an envelope)")]')); // #5779: a list of choices
  assert.ok(panes.includes('{vein_units.length === 0 && <div'));
  assert.ok(readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8").includes("const vein_units = veinSourceUnits(layers, modellingCodes, lithoGroups);"));
});
