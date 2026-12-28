// TASKS.csv #1460 — Targeting text: 'flat at 170 m below the holes' (170 is an elevation); 'Geophysical voxel ranges' over an estimated
// Zn model, with an empty state naming only the Geophysics import. (The target-band line went through tr() in #1832.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the score sheet's height reads as an elevation", () => {
  const e = read("../src/components/EvidenceOverlayPane.jsx");
  assert.ok(e.includes("flat at elevation {z} m below the deepest hole") && !e.includes("flat at {z} m below the holes"));
});

test("the ranges panel, its button and its names are gone (#5955): the range is on the model's card, and Help's page of it says where", async () => {
  for (const f of ["modules/ViewerModule.jsx", "modules/viewer/ModeRibbons.jsx", "lib/commandList.js", "components/PlannedHoleParts.jsx", "components/UndrilledZonesPane.jsx", "help/pages/targeting.js", "help/pages/geophysics.js"]) assert.doesNotMatch(read("../src/" + f), /[Vv]oxel (value )?ranges|toolPane === "ranges"/, f);
  const { default: pages } = await import("../src/help/pages/targeting.js"); assert.equal(pages.find((p) => p.id === "voxel-ranges").where, "3D Modelling > Block models");
});
