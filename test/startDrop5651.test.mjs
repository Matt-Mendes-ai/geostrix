// TASKS.csv #5651 / #5652 (usability review of v0.2.40) — the New Project window checked each file alone: a raster lost its world file, a
// Surpac .dtm its .str, and GPX / GeoJSON / OMF were asked about though the 3D View reads them. It now splits a drop by file SET, from the
// list the 3D View's drop reads (lib/dropFormats.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startDropSplit, whatIsThis } from "../src/lib/startChecklist.js";
import { DROP_KNOWN, DROP_TABLE, DROP_DIRECT, DROP_LONLAT } from "../src/lib/dropFormats.js";

const files = (...names) => names.map((name) => ({ name, size: 1 }));
const names = (list) => list.map((f) => f.name).sort();

test("#5651 files that belong together go in together, in either order, any case", () => {
  for (const set of [["ground.tif", "ground.wld"], ["ground.tif", "ground.tiffw"], ["ground.tif", "ground.tfw"], ["ground.ers", "ground"], ["pit.dtm", "pit.str"],
    ["GROUND.TIF", "Ground.WLD"], ["GEO.ERS", "geo"], ["PIT.DTM", "pit.STR"], ["claims.shp", "claims.dbf", "claims.sbn", "claims.shp.xml"], ["ore.vo", "ore__grade@@"]]) {
    for (const order of [set, [...set].reverse()]) {
      const r = startDropSplit(files(...order));
      assert.deepEqual([names(r.send), r.ask], [[...set].sort(), []], order.join(" + "));
    }
  }
});

test("#5651 a missing companion is named, and the file waits for it", () => {
  for (const [alone, other] of [["pit.dtm", "pit.str"], ["geo.ers", "geo"], ["ground.wld", "ground.tif"]]) {
    const r = startDropSplit(files(alone, "collars.csv"));
    assert.deepEqual(names(r.send), ["collars.csv"], alone);
    assert.equal(r.ask.length, 1);
    assert.equal(r.ask[0].needs, true);
    assert.deepEqual(names(r.ask[0].files), [alone]);
    assert.ok(r.ask[0].text.includes(alone) && r.ask[0].text.includes(other), r.ask[0].text);
    const later = startDropSplit([...r.ask[0].files, ...files(other)]);
    assert.deepEqual([names(later.send), later.ask], [[alone, other].sort(), []], `${alone} then ${other}`);
  }
});

test("#5651 a string file alone and a GeoTIFF alone need nothing", () => {
  assert.deepEqual(startDropSplit(files("pit.str", "ground.tif")).ask, []);
});

test("#5652 what the 3D View reads is not asked about; an unknown file still is", () => {
  for (const n of ["points.geojson", "track.gpx", "site.omf", "pit.dtm", "Points.GeoJSON", "TRACK.GPX", "SITE.OMF", "a.wld", "a.tiffw", "m.res", "m.mesh", "c.ply", "r.inv"]) assert.equal(whatIsThis(n), null, n);
  for (const n of ["notes.txt", "photo.png", "thing.qqq", "data.json"]) assert.ok(whatIsThis(n)?.text, n);
  const r = startDropSplit(files("thing.qqq", "collars.csv"));
  assert.deepEqual([names(r.send), names(r.ask[0].files), !!r.ask[0].needs], [["collars.csv"], ["thing.qqq"], false]);
});

test("#5652 the list covers every extension the 3D View's drop names", () => {
  const u = readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  const from = u.indexOf("const handleDrop = async"), body = u.slice(from, u.indexOf("processImportQueue();", from));
  assert.ok(from > 0 && body.length > 2000);
  const exts = new Set();
  for (const m of (body + [DROP_TABLE, DROP_DIRECT, DROP_LONLAT].map(String).join(" ")).matchAll(/\/\\\.(?:\(([^/]*?)\)|([a-z0-9]+))\$\/i/g)) for (const e of (m[1] || m[2]).split("|")) exts.add(e);
  assert.ok(exts.size > 25, String(exts.size));
  const names_ = (e) => [e.replace("?", ""), e.replace(/.\?/, ""), e.replace("la[sz]", "las"), e.replace("la[sz]", "laz")].filter((x) => !/[[?]/.test(x));
  for (const e of exts) for (const x of names_(e)) assert.ok(DROP_KNOWN.test(`f.${x}`), `handleDrop reads .${x}, the New Project window asks about it`);
});
