// TASKS.csv #4944 (Codex audit 29, GS-296) — at a geographic pole sin(colatitude) is zero and IGRF's east term (m P / sin) was set to zero instead
// of its limit: at longitude 90, sea level, 2025, moving from latitude -89.999999 to -90 changed the total intensity from 54,368.84 to
// 52,443.36 nT and the east component from -14,341.01 to 0. The order-one terms now take their limit (dP / cos) there, so the field is
// continuous into the pole from every longitude, at both poles.
import test from "node:test";
import assert from "node:assert/strict";
import { igrfField } from "../src/lib/igrf.js";

test("continuous into both poles from several longitudes", () => {
  for (const pole of [90, -90]) for (const lon of [0, 90, -135, 180]) {
    const at = igrfField(lon, pole, 0, 2025), near = igrfField(lon, pole - Math.sign(pole) * 1e-6, 0, 2025);
    assert.ok(Math.abs(at.total - near.total) < 0.05, `${pole} ${lon}: total ${at.total} vs ${near.total}`);
    assert.ok(Math.abs(at.east - near.east) < 0.05, `${pole} ${lon}: east ${at.east} vs ${near.east}`);
    assert.ok(Math.abs(at.north - near.north) < 0.05, `${pole} ${lon}: north ${at.north} vs ${near.north}`);
  }
});

test("the total intensity at a pole does not depend on the longitude it is approached from (the control: away from the poles, unchanged)", () => {
  const t = [0, 90, 180].map((lon) => igrfField(lon, -90, 0, 2025).total);
  assert.ok(Math.max(...t) - Math.min(...t) < 1e-6, t.join(", "));
  const v = igrfField(-130, 56, 0, 2025); // a mid-latitude point: the ordinary path
  assert.ok(v.total > 50000 && v.total < 60000 && Number.isFinite(v.declination));
});
