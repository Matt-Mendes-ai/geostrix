// TASKS.csv #5901 — New project on a local mine grid: typing a terrain file's EPSG made it the project's CRS, which ends the grid and its tie.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crsPick } from "../src/lib/startChecklist.js";
import { tieFromOrigin } from "../src/lib/localGridTie.js";

const tie = tieFromOrigin({ lx: 0, ly: 0, wx: 620000, wy: 5800000, rotationDeg: 0, scale: 1, epsg: 26910 });
const tied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine", tie } }, untied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine" } };
const d = readFileSync(new URL("../src/components/StartDialogs.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5901 a typed EPSG is never set as the CRS of a mine grid: tied, the file is read again through the tie; untied, its numbers are kept", () => {
  assert.deepEqual([crsPick(tied, 32610), crsPick(tied, 26910), crsPick(untied, 32610)], ["read", "read", "keep"]);
  assert.deepEqual([crsPick({ epsg: 3156, crsSet: false }, 32610), crsPick({ epsg: 32610, crsSet: true }, 32610), crsPick({ epsg: 26910 }, 32610)], ["set", "same", "read"], "any other project: as before");
  const f = d.slice(d.indexOf("const pickCrs = async"), d.indexOf("const strip = "));
  assert.equal((f.match(/setEpsg\(/g) || []).length, 1); assert.match(f, /if \(how === "set"\) setEpsg\(code\);/);
  assert.match(f, /parseDEMFiles\(picker\.files, tie \? null : epsg, String\(code\), \{ tie, /);
});
