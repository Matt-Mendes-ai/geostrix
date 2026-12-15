// TASKS.csv #4969 — a damaged dipole is skipped and counted, never turned into a pole
import test from "node:test";
import assert from "node:assert/strict";
import { parseElectrodeArrayText } from "../src/lib/dcipArray.js";
import { parseDcipRows } from "../src/lib/dcip.js";

const cols = ["C1_X", "C1_Y", "C1_Z", "C2_X", "C2_Y", "C2_Z", "P1_X", "P1_Y", "P1_Z", "P2_X", "P2_Y", "P2_Z", "Ra"];
const good = [10, 1, 20, "*", "*", "*", 30, 1, 20, 40, 1, 20, 100];
const array = (...rows) => parseElectrodeArrayText([cols.join(","), ...rows.map((r) => r.join(","))].join("\n"));

test("#4969 array: a partial or unreadable electrode skips the row; full markers are a pole", () => {
  const partial = [...good]; partial.splice(3, 3, 20, 1, "*");
  const junk = [...good]; junk.splice(9, 3, "4O", 1, 20);
  const p = array(good, partial, junk);
  assert.equal(p.n, 1);
  assert.equal(p.damaged, 2);
});
test("#4969 array: C2 or P2 columns missing an axis are refused, none at all is a pole array", () => {
  const no = cols.filter((c) => c !== "C2_Z"), r = good.filter((_, i) => i !== 5);
  assert.equal(parseElectrodeArrayText([no.join(","), r.join(",")].join("\n")).ok, false);
  const keep = (c) => !c.startsWith("C2");
  const pole = parseElectrodeArrayText([cols.filter(keep).join(","), good.filter((_, i) => keep(cols[i])).join(",")].join("\n"));
  assert.equal(pole.n, 1);
});

const map = { a: "a", b: "b", m: "m", n: "n", rho: "rho" };
const line = (a, b, m = 20, n = 30) => ({ a, b, m, n, rho: 100 });
test("#4969 line: an unreadable electrode skips the row; blank and * stay poles, either way round", () => {
  const p = parseDcipRows([line("1O", 10), line(0, "1O"), line(0, 10, "x", 30), line("", 10), line("*", 10), line(10, "")], map);
  assert.equal(p.skipped, 3);
  assert.deepEqual(p.readings, [[10, null, 20, 30], [10, null, 20, 30], [10, null, 20, 30]]);
});
