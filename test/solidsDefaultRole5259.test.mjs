// TASKS.csv #5259 (study #5256) — the Result block's "Build the blocks" started every surface of the project as a unit top, hidden ones
// included: the hidden imported reference tops and the earlier stack runs (hidden by #5253) went into the block until each was set to
// "Not used". A hidden surface now starts as "Not used", so the build starts from what the last model shows. Synthetic only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultSolidRole, surfaceStart } from "../src/lib/surfaceSolids.js";

test("a hidden surface starts as Not used, whatever it is", () => {
  assert.equal(defaultSolidRole({ type: "stratigraphic_contact", hidden: true }), "none");
  assert.equal(defaultSolidRole({ type: "mesh", closed: true, hidden: true }), "none");
  assert.equal(defaultSolidRole({ type: "stratigraphic_contact", contact: "lower", hidden: true }), "none");
});

test("a shown surface keeps the role it had", () => {
  assert.equal(defaultSolidRole({ type: "stratigraphic_contact" }), "top");
  assert.equal(defaultSolidRole({ type: "mesh", closed: true }), "solid");
  assert.equal(defaultSolidRole({ type: "stratigraphic_contact", contact: "lower" }), "base");
  assert.equal(defaultSolidRole({ type: "stratigraphic_contact", contact: "upper" }), "top");
  assert.equal(defaultSolidRole({ type: "unit_volume", closed: true }), "none");
  assert.equal(defaultSolidRole({ type: "stratigraphic_contact", notATop: true }), "none");
});

test("the panel takes its default from defaultSolidRole, with the surface's visibility", () => {
  const src = readFileSync(new URL("../src/components/SurfaceSolidsPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /surfaceStart\(s, \{ surfaces/); // TASKS.csv #5498: through surfaceStart
  assert.match(src, /defaultRole: start\.role/);
  assert.equal(surfaceStart({ type: "stratigraphic_contact", name: "Top of A", visible: false }).role, "none");
  assert.equal(surfaceStart({ type: "stratigraphic_contact", name: "Top of A" }).role, "top");
});
