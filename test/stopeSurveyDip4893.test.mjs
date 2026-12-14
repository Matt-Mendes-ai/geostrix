// TASKS.csv #4893 (Codex audit 26, GS-245) — collars shown as upward only by their survey still gave Stope outlines a ground surface
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stopeGroundSource } from "../src/lib/stopeGround.js";

const collars = ["a", "b", "c"].map((hole_id, i) => ({ hole_id, x: i * 100, y: 0, z: 100 }));
const survey = collars.map((c) => ({ hole_id: c.hole_id, depth: 0, dip: -45, azimuth: 90 }));

test("#4893 survey-only upward holes make an underground project: no ground", () => {
  const s = stopeGroundSource(null, collars, survey);
  assert.equal(s.underground, true);
  assert.equal(s.at, null);
});

test("#4893 a mixed project keeps the ground of its surface collars", () => {
  const surface = Array.from({ length: 6 }, (_, i) => ({ hole_id: `s${i}`, x: i * 100, y: 500, z: 500 }));
  const ug = [{ hole_id: "u", attrs: { "hole type": "UG" }, x: 50, y: 500, z: 100 }];
  const s = stopeGroundSource(null, [...surface, ...ug], [...surface.map((c) => ({ hole_id: c.hole_id, depth: 0, dip: 60 })), { hole_id: "u", depth: 0, dip: -45 }]);
  assert.equal(s.source, "collars");
  assert.ok(Math.abs(s.at(50, 500) - 500) < 1e-6, String(s.at(50, 500)));
});

test("#4893 the pane passes the survey, and follows its changes", () => {
  const p = fs.readFileSync(new URL("../src/components/StopesPane.jsx", import.meta.url), "utf8");
  assert.match(p, /stopeGroundSource\(terrain, collars, survey\), \[terrain, collars, survey\]/);
});
