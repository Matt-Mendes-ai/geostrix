// TASKS.csv #5457 — the Wallaby underground gold sample (WAMEX report A124711, CC BY 4.0): 98 diamond holes fanned from mine levels about
// 1.2 km below surface, 40 of them drilled upward, with logs, oriented structures and gold assays. The first underground sample.
import { undergroundCollars } from "../src/lib/collarGround.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { detectAzimuthRef } from "../src/lib/azimuthRef.js";
import { runDataQC, collarsOffTerrain } from "../src/lib/dataQC.js";
import { collarGroundMisfit } from "../src/lib/srtmFetch.js";
import { waAssays, loadWaSampleExtras } from "../src/lib/sampleWa.js";
import { WA_UG_CREDIT } from "../src/lib/sampleCreditsQc.js";
import { read, table, folderBytes, fileOf, said, fakeStore, checkOffered } from "./sampleChecks3107.mjs";

const dir = "wa_wallaby";
const collars = () => table(dir, "collars.csv");

test("98 underground diamond holes on their company elevations, far below the surface, and a light folder", () => {
  assert.ok(folderBytes(dir) < 1.4e6, `${folderBytes(dir)} bytes`);
  const c = collars();
  assert.equal(c.length, 98);
  assert.equal(new Set(c.map((r) => r.hole_id)).size, 98);
  assert.ok(c.every((r) => r.epsg === "28351" && r.hole_type === "UG diamond" && +r.x >= 432340 && +r.x <= 432500 && +r.y >= 6807180 && +r.y <= 6807320 && +r.z >= -820 && +r.z <= -720 && +r.length > 0));
});

test("surveys keep the company's true-north azimuths in a column GeoStrix converts, and upholes keep positive dips", () => {
  const s = table(dir, "survey.csv"), c = new Map(collars().map((r) => [r.hole_id, +r.length]));
  assert.equal(s.length, 2713);
  const ref = detectAzimuthRef(["hole_id", "depth", "azimuth_true", "dip"], s);
  assert.equal(ref.ref, "true");
  assert.equal(ref.azimuthCol, "azimuth_true");
  assert.ok(s.every((r) => c.has(r.hole_id) && +r.depth >= 0 && +r.depth <= c.get(r.hole_id) + 1 && +r.dip >= -90 && +r.dip <= 90 && +r.azimuth_true >= 0 && +r.azimuth_true < 360));
  const first = new Map();
  for (const r of s) if (!first.has(r.hole_id) || +r.depth < +first.get(r.hole_id).depth) first.set(r.hole_id, r);
  assert.equal(first.size, 98);
  assert.equal([...first.values()].filter((r) => +r.dip > 0).length, 40);
});

test("the interval tables stay inside their holes without overlaps; the pre-collar and lost core are not logged as rock", () => {
  const len = new Map(collars().map((r) => [r.hole_id, +r.length]));
  for (const [f, n] of [["litho.csv", 7929], ["alt.csv", 7571], ["mnlgy.csv", 479], ["geotech.csv", 12895], ["assays.csv", 13098]]) {
    const rows = table(dir, f), by = new Map();
    assert.equal(rows.length, n, f);
    for (const r of rows) {
      assert.ok(len.has(r.hole_id) && +r.to > +r.from && +r.from >= 0 && +r.to <= len.get(r.hole_id) + 0.02, `${f}: ${r.hole_id} ${r.from}-${r.to}`);
      if (!by.has(r.hole_id)) by.set(r.hole_id, []);
      by.get(r.hole_id).push([+r.from, +r.to]);
    }
    for (const [h, iv] of by) { iv.sort((a, b) => a[0] - b[0]); for (let i = 1; i < iv.length; i++) assert.ok(iv[i][0] >= iv[i - 1][1] - 0.005, `${f}: ${h} ${iv[i - 1]} overlaps ${iv[i]}`); }
  }
  const codes = new Set(table(dir, "litho.csv").map((r) => r.lithology));
  assert.ok(codes.has("SMP"));
  for (const code of ["NPRC", "NLST", "NAVI"]) assert.ok(!codes.has(code), code);
});

test("oriented core: one copy of each structure row, beta only where the orientation line was marked", () => {
  const st = table(dir, "structure.csv"), len = new Map(collars().map((r) => [r.hole_id, +r.length]));
  assert.equal(st.length, 1229);
  assert.ok(st.every((r) => len.has(r.hole_id) && +r.depth_m >= 0 && +r.depth_m <= len.get(r.hole_id) + 0.02 && +r.alpha >= 0 && +r.alpha <= 90 && (r.beta === "" || (+r.beta >= 0 && +r.beta <= 360))));
  assert.ok(st.filter((r) => r.beta !== "").length > 650 && st.filter((r) => r.beta === "").length > 450);
});

test("gold on every assayed sample, the laboratory's < and > kept, and no name from the logs", () => {
  const a = waAssays(read(dir, "assays.csv").toString("utf8"));
  assert.equal(a.rows.length, 13098);
  assert.deepEqual(a.elements.map((e) => `${e.symbol} ${e.unit}`), ["Au ppm"]);
  assert.equal(a.rows.filter((r) => r.qualifiers?.Au === "<").length, 490);
  assert.equal(a.rows.filter((r) => r.qualifiers?.Au === ">").length, 5);
  for (const f of ["litho.csv", "structure.csv"]) assert.ok(!/roxys/i.test(read(dir, f).toString("utf8")), f);
});

test("the loader puts the gold in Geochem and keeps the State's credit with the project", async () => {
  const store = fakeStore(), credits = [];
  const notes = await loadWaSampleExtras(dir, fileOf(dir), { ...store, setProjectDataCredit: (c) => credits.push(c) }, { project: { crsSet: true, epsg: 28351 } });
  assert.deepEqual([store.state.assays.length, store.state.elements.length], [13098, 1]);
  assert.match(said(notes), /13,098 samples/);
  assert.deepEqual(credits, [WA_UG_CREDIT]);
  assert.match(WA_UG_CREDIT, /State of Western Australia/);
  assert.match(WA_UG_CREDIT, /A124711/);
  assert.match(WA_UG_CREDIT, /Creative Commons Attribution 4\.0/);
});

test("its loader reads the upholes' dips as stated, and the sample is offered, named and licensed", () => {
  const impl = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(impl, /dir: "wa_wallaby"[\s\S]{0,400}dipsStated: \["survey\.csv"\]/);
  checkOffered(dir, { licence: "CC-BY-4.0", who: /Wallaby underground gold sample .*Western Australia/, name: "Wallaby underground gold (sample)", inFootnote: "WAMEX report A124711" });
});

test("a sample that states its dip signs is not asked whether its upholes are a sign error", () => {
  const impl = fs.readFileSync(new URL("../src/modules/viewer/importPipelineImpl.js", import.meta.url), "utf8");
  assert.match(impl, /const up = STATED_DIPS\.has\(data\.file\) \? \[\] : rows\.filter\(\(r\) => r\.dip < 0\)/);
});

// every collar is on a mine level about 1.2 km down: typed as underground, so none is offered to build the ground from
test("every hole is typed as underground, the downward ones included", () => {
  const rows = table(dir, "collars.csv").map((r) => ({ hole_id: r.hole_id, x: +r.x, y: +r.y, z: +r.z, attrs: { hole_type: r.hole_type } }));
  const survey = table(dir, "survey.csv").map((r) => ({ hole_id: r.hole_id, depth: +r.depth, dip: -r.dip }));
  assert.equal(undergroundCollars(rows, survey).ids.size, 98);
});

// terrain 1.2 km above the collars, as a fetch over this sample brings: flat at 397 m
test("a terrain far above the mine is no misfit: Data QC does not warn, nothing to snap, no wrong-zone check", () => {
  const c = collars().map((r) => ({ hole_id: r.hole_id, x: +r.x, y: +r.y, z: +r.z, length: +r.length }));
  const survey = table(dir, "survey.csv").map((r) => ({ hole_id: r.hole_id, depth: +r.depth, azimuth: +r.azimuth_true, dip: -r.dip })); // stored: degrees below horizontal (#339)
  const terrain = { name: "DEM", bbox: [432000, 6807000, 433000, 6808000], gridW: 2, gridH: 2, elevations: [397, 397, 397, 397] };
  const { issues } = runDataQC({ collars: c, survey, layers: {}, assays: [], terrain });
  const t = issues.filter((i) => i.category === "Collar vs terrain");
  assert.deepEqual(t.filter((i) => i.severity !== "info"), []);
  assert.match(t.map((i) => i.message).join(" "), /98 underground collar/);
  assert.deepEqual(collarsOffTerrain(c, survey, terrain, 15).off, []);
  assert.equal(collarGroundMisfit(c, terrain, survey), null);
});

test("a surface project still has its misfit collar named, and an underground collar above the ground still warns", () => {
  const terrain = { name: "DEM", bbox: [0, 0, 1000, 1000], gridW: 2, gridH: 2, elevations: [400, 400, 400, 400] };
  const at = (id, x, z) => ({ hole_id: id, x, y: 500, z, length: 100 });
  const surface = [at("A", 100, 400), at("B", 300, 401), at("C", 500, 399), at("D", 700, 340)];
  assert.deepEqual(collarsOffTerrain(surface, [], terrain, 15).off.map((o) => o.hole_id), ["D"]);
  assert.ok(collarGroundMisfit(surface, terrain, []));
  const mine = [at("U1", 100, 100), at("U2", 300, 100), at("U3", 500, 100), at("U4", 700, 470)];
  const survey = mine.map((c) => ({ hole_id: c.hole_id, depth: 0, azimuth: 0, dip: -30 }));
  assert.deepEqual(collarsOffTerrain(mine, survey, terrain, 15).off.map((o) => o.hole_id), ["U4"]);
});
