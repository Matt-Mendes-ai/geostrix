// TASKS.csv #5304 (follow-up, 2026-12-27) — on a tied local mine grid, TEM, FDEM, DC / IP and MT files and surface samples with their own CRS kept the file's
// numbers (5,812 km from the holes in the running app), FDEM readings in degrees were averaged into one sounding and MT soundings got no position. They go through
// the tie, as collars do. Synthetic places.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as G from "../src/lib/gridImport.js";
import { tieFromOrigin, localToWorld } from "../src/lib/localGridTie.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { linePlacement, parseStationFile } from "../src/lib/dcipStations.js";

const tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: 620000, wy: 5800000, rotationDeg: 15, scale: 0.9996, epsg: 26910 });
const tied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine", tie } }, untied = { epsg: 3156, crsSet: false, localGrid: { name: "" } };
const at = (x, y, epsg) => { const w = localToWorld(tie, x, y); return epsg === 26910 ? w : reprojectXY(w.x, w.y, 26910, epsg); };
const near = (x, y, X, Y, d = 0.01) => assert.ok(Math.hypot(x - X, y - Y) < d, `${x} ${y}`);

test("stations as two arrays (TEM, FDEM): each keeps its index; one that cannot be placed is NaN and counted", async () => {
  const p = [at(10100, 20050, 4326), at(10200, 20050, 4326)];
  const r = await G.xyOntoGrid(tied, Float64Array.from([p[0].x, NaN, p[1].x]), Float64Array.from([p[0].y, 1, p[1].y]), 4326);
  near(...r.xy[0], 10100, 20050); near(...r.xy[2], 10200, 20050); assert.ok(Number.isNaN(r.xy[1][0]));
  assert.equal(r.placed, true);
  assert.match(r.note, /^ On import: 2 row\(s\) brought into the local grid .* Left out 1 reading\(s\) that could not be placed\.$/);
});

test("with no tie the numbers are kept and it is said; not on a local grid: null, as before", async () => {
  const u = await G.xyOntoGrid(untied, [5, 6], [7, 8], 26910);
  assert.deepEqual([u.xy, u.placed], [[[5, 7], [6, 8]], false]); assert.match(u.note, /its 2 row\(s\) kept their numbers/);
  assert.equal(await G.xyOntoGrid({ epsg: 26910, crsSet: true }, [5], [7], 32610), null);
  assert.equal(await G.xyOntoGrid(tied, [5], [7], null), null, "the file states no CRS: its numbers are the grid's");
});

test("a DC / IP station file: the line is placed on the grid, the same file with no CRS is left as it is", async () => {
  const w = [0, 200, 400].map((s) => ({ s, ...at(10000 + s, 20000, 32610) }));
  const text = "M E WGS 84\n" + w.map((p) => `W 900E ${p.s}N  10U ${p.x} ${p.y} Waypoint I E 500`).join("\n");
  const f = { name: "gps.txt", ...parseStationFile(text, "gps.txt") };
  assert.equal(f.epsg, 32610);
  const { files, note } = await G.stationFilesOntoGrid(tied, [f]);
  assert.equal(files[0].epsg, null); assert.match(note, /3 row\(s\) brought/);
  const l = linePlacement("900E", files, (x, y) => [x, y]);
  near(+l.x0, +l.y0, 10000, 20000, 3); near(+l.x1, +l.y1, 10400, 20000, 3); // 3 m: the datum shift of 32610, and 0.1 m rounding
  assert.equal(f.epsg, 32610, "the file read in is not changed");
  const own = { ...f, epsg: null }, same = await G.stationFilesOntoGrid(tied, [own]);
  assert.equal(same.files[0], own); assert.equal(same.note, "");
  const set = await G.stationFilesOntoGrid({ epsg: 26910, crsSet: true }, [f]); assert.equal(set.files[0], f);
});

test("two station files in one CRS are counted together", async () => {
  const mk = (name) => ({ name, epsg: 26910, lines: { [name]: [{ s: 0, ...at(1, 2, 26910) }, { s: 50, ...at(51, 2, 26910) }] } });
  assert.match((await G.stationFilesOntoGrid(tied, [mk("1"), mk("2")])).note, /^ On import: 4 row\(s\) [^]*$/);
});

test("the panes and the surface samples use it", () => {
  const rd = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  assert.match(rd("components/TemPane.jsx"), /await xyOntoGrid\(project, d\.x, d\.y, d\.epsg\)/);
  const f = rd("components/FdemPane.jsx");
  assert.match(f, /await xyOntoGrid\(project, o\.stations\.x, o\.stations\.y, o\.epsg\)/); assert.match(f, /await xyOntoGrid\(project, r\.lon, r\.lat, 4326\)/);
  assert.match(f, /if \(onto && !onto\.placed\) throw new Error\(untiedPlace\(\)\)/, "degrees are not averaged along the path as if they were metres");
  const d = rd("components/DcipPanel.jsx");
  assert.match(d, /await stationFilesOntoGrid\(project, read\)/); assert.match(d, /await rowsOntoGrid\(project, list, sf\.epsg\)/);
  assert.match(rd("components/MtSoundingsPane.jsx"), /first \? await gridPlacer\(project, 4326\) : null/);
  const g = rd("modules/GeochemModule.jsx");
  assert.match(g, /const onto = fromEpsg \? await gridPlacer\(project, fromEpsg\) : null;/);
  assert.match(g, /const p = onto \? onto\.place\(x, y\) : reprojectXY\(x, y, fromEpsg, toEpsg\);/);
});
