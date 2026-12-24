// TASKS.csv #5514 — a terrain's heights in feet, or depths, named only by its vertical system (VerticalCSTypeGeoKey) were read as metres above
// it. Unit and direction now come from the EPSG list; a system the list does not have is asked, never read as metres silently.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDEMFiles } from "../src/lib/raster.js";
import { verticalSystem } from "../src/lib/verticalCrs.js";
import { tiff } from "./helpers/demTiff.mjs";

const FT = 0.3048, US = 1200 / 3937;
const read = async (opts, answer = null) => {
  const asked = [];
  const t = await parseDEMFiles([tiff({ w: 3, h: 2, value: () => 100, ...opts })], 32755, null, { askUnit: async (name) => { asked.push(name); return answer; } });
  return { t, asked };
};
const near = (t, want, label) => { const v = t.elevations[0]; assert.ok(Math.abs(v - want) < 1e-4, `${label}: ${v}, not ${want}`); };

test("#5514 unit and direction from the vertical system, on a metric grid, with no question", async () => {
  for (const [vcs, want] of [[5703, 100], [5714, 100], [8228, 100 * FT], [8050, 100 * FT], [8052, 100 * US], [6360, 100 * US], [5715, -100], [8051, -100 * FT], [8053, -100 * US], [6358, -100 * US]]) {
    const { t, asked } = await read({ vcs });
    assert.deepEqual(asked, [], String(vcs));
    near(t, want, String(vcs));
    assert.equal(t.fromDepth || false, want < 0, String(vcs));
    assert.equal(t.fromFeet, Math.abs(want) !== 100, String(vcs));
  }
});

test("#5514 the file's unit key wins for the unit, not for the direction", async () => {
  near((await read({ vcs: 8228, vunit: 9001 })).t, 100, "metres said");
  near((await read({ vcs: 5715, vunit: 9002 })).t, -100 * FT, "a depth in feet");
  near((await read({ vunit: 9003 })).t, 100 * US, "no system");
});

test("#5514 a system the list does not have is asked; no answer, nothing imported", async () => {
  const ft = await read({ vcs: 29999 }, "ft");
  assert.equal(ft.asked.length, 1);
  near(ft.t, 100 * FT, "asked");
  assert.equal((await read({ vcs: 32767 }, null)).t, null);
  assert.equal((await read({})).asked.length, 0); // no vertical system at all on a metric grid: metres, as before
  near((await read({ vcs: 29999, vunit: 9001 })).t, 100, "the file says the unit");
});

test("#5514 zero, negative values and no data are kept", async () => {
  const { t } = await read({ vcs: 5715, nodata: -9999, value: (c, r) => [0, -20, -9999, 5, 6, 7][r * 3 + c] });
  assert.ok(Object.is(t.elevations[0], 0), "zero stays zero");
  assert.ok(t.noDataMask, "the void is kept");
  assert.ok(t.elevations.some((v) => v > 19), "a negative depth is a height"); // the node grid does not land on the file's own node
});

test("#5514 the table: the codes the app knew, and no unit guessed for a code it does not have", () => {
  assert.deepEqual([5702, 6360, 8228, 5715, 5754].map((c) => [verticalSystem(c).unit, verticalSystem(c).down]), [["usft", false], ["usft", false], ["ft", false], ["m", true], ["ftbr", false]]);
  assert.equal(verticalSystem(29999), null);
  assert.equal(verticalSystem(32767), null);
});
