// TASKS.csv #5082 (Codex audit 37, GS-428) — lib/auto/autoCommon.js siteSpacing read a collar with null (or blank) coordinates through Number(), which
// gives 0: a drill site at 0, 0, kilometres from the others, that added a site and stretched the spacing. Missing coordinates are now no site. Synthetic.
import test from "node:test";
import assert from "node:assert/strict";
import { siteSpacing, depthSites } from "../src/lib/auto/autoCommon.js";

const real = [{ hole_id: "DH-23-001", x: 5000, y: 5000 }, { hole_id: "DH-23-002", x: 5100, y: 5000 }, { hole_id: "DH-23-003", x: 5000, y: 5100 }];

test("null or blank coordinates are no drill site", () => {
  const ref = siteSpacing(real);
  assert.equal(ref.sites, 3);
  for (const bad of [{ x: null, y: null }, { x: "", y: "" }, { x: 5050, y: null }, { x: undefined, y: 5050 }]) {
    assert.deepEqual(siteSpacing([...real, { hole_id: "DH-23-004", ...bad }]), ref, JSON.stringify(bad));
  }
  assert.equal(siteSpacing([...real, { hole_id: "DH-23-005", x: 0, y: 0 }]).sites, 4); // a real 0, 0 is still a site
});

test("a collar with no coordinates gets no position at depth either", () => {
  const holes = [...real.map((c) => ({ ...c, length: 200, azimuth: 0, dip: -60 })), { hole_id: "DH-23-004", x: null, y: null, length: 200, azimuth: 90, dip: -60 }];
  const at = depthSites(holes, []);
  assert.equal(at[3].x, null);
  assert.equal(siteSpacing(at).sites, 3);
});
