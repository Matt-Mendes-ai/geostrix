// TASKS.csv #5765 — the app's own "all drillhole tables" export could not bring its custom layers back: their rows came in as whatever the guess was
// (lithology). Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildZip } from "../src/lib/shapefile.js";
import { drillholeTableFiles } from "../src/lib/drillholeTables.js";
import { runImport, said } from "./helpers/importPipeline.mjs";

globalThis.window ||= {};
let answer = true; const asked = [];
(globalThis.__geostrixConfirm ||= { waiting: [] }).host = (req) => { asked.push(req.message); req.resolve(answer); };

const collars = [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, azimuth: 90, dip: -60, length: 100 }, { hole_id: "SYN-2", x: 500050, y: 6200000, z: 1000, azimuth: 90, dip: -60, length: 100 }];
// a numeric log with its settings, a coded log with its own field and a code that looks like a number, and depth picks
const LAYERS = [
  { id: "custom_1", name: "Gamma (binned)", unit: "cps", binM: 1, validRange: { min: 0, max: 5000 }, despikeM: 2, defaultRampScale: "log", notes: "averaged to 1 m bins",
    rows: [{ hole_id: "SYN-1", from: 0, to: 1, value: 12.5, min: 10, max: 15 }, { hole_id: "SYN-1", from: 1, to: 2, value: 140, min: 90, max: 200 }, { hole_id: "SYN-2", from: 0, to: 1, value: 7, min: 7, max: 7 }] },
  { id: "custom_2", name: "Plain Layer (2019)", rows: [{ hole_id: "SYN-1", from: 0, to: 10, value: "GRD", logger: "AB" }, { hole_id: "SYN-1", from: 10, to: 20, value: "001", logger: "" }, { hole_id: "SYN-2", from: 0, to: 4.5, value: "AND, faulted", logger: "CD" }] },
  { id: "custom_3", name: "Regolith events", notes: "BOCO = base of complete oxidation", rows: [{ hole_id: "SYN-1", depth: 22, value: "BOCO" }, { hole_id: "SYN-2", depth: 31.25, value: "BOCO" }] },
];
const SETTINGS = ["unit", "binM", "validRange", "despikeM", "defaultRampScale", "notes"];
const made = () => drillholeTableFiles({ collars, layers: {}, customLayers: LAYERS, epsg: 26909 /* the harness project's */, version: "0.0.0" });
const enc = new TextEncoder();
const zipOf = (files) => new File([buildZip(files.map((f) => ({ name: f.name, data: enc.encode(`﻿${f.text}`) })))], "syn_tables.zip");
const loose = (files) => files.map((f) => new File([`﻿${f.text}`], f.name));
const customOnly = (files) => files.filter((f) => /^custom_|^provenance/.test(f.name));

const waitFor = async (ok) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 25)); await new Promise((r) => setTimeout(r, 400)); };
const drop = async (P, S, files, ok) => { await P.handleDrop({ preventDefault() {}, dataTransfer: { files } }); await waitFor(() => ok(S)); };
const plain = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== "" && v != null && !k.startsWith("_"))));
function same(S, settings = true) {
  assert.equal((S.layers.litho || []).length, 0, "nothing guessed into lithology");
  assert.deepEqual(S.customLayers.map((l) => l.name).sort(), LAYERS.map((l) => l.name).sort(), said(S));
  for (const want of LAYERS) {
    const got = S.customLayers.find((l) => l.name === want.name);
    assert.deepEqual(plain(got.rows), plain(want.rows), `${want.name}: every row`);
    if (settings) for (const k of SETTINGS) assert.deepEqual(got[k], want[k], `${want.name}: ${k}`);
  }
}

for (const [how, files] of [["the .zip", () => [zipOf(made())]], ["loose files with provenance.txt", () => loose(customOnly(made()))]]) {
  test(`#5765 ${how} into an empty project, then the same twice`, async () => {
    asked.length = 0;
    await runImport({ collars }, async (P, S) => {
      await drop(P, S, files(), () => S.customLayers.length === 3);
      same(S);
      assert.equal(asked.length, 0, "an empty project: nothing to ask");
      const ids = S.customLayers.map((l) => l.id).sort();
      answer = true; await drop(P, S, files(), () => asked.length === 3);
      assert.equal(asked.length, 3, "each layer already there is asked about");
      assert.match(asked[0], /already there/);
      same(S);
      assert.deepEqual(S.customLayers.map((l) => l.id).sort(), ids, "replaced, not added beside");
      const before = S.customLayers.slice();
      answer = false; await drop(P, S, files(), () => asked.length === 6);
      assert.deepEqual(S.customLayers, before, "Cancel: left as they were");
      assert.match(said(S), /not imported/);
      answer = true;
    });
  });
}

// v0.2.43 wrote the names in provenance.txt, not the settings
test("#5765 an export with no settings line (v0.2.43): names and rows come back", async () => {
  const old = made().map((f) => (f.name === "provenance.txt" ? { ...f, text: f.text.split("\r\n").filter((l) => !l.startsWith("GeoStrix layer ")).join("\r\n") } : f));
  await runImport({ collars }, async (P, S) => {
    await drop(P, S, [zipOf(old)], () => S.customLayers.length === 3);
    same(S, false);
  });
});

test("#5765 a custom_ file alone takes its name from the file; a custom_ file from elsewhere with other columns is guessed as before", async () => {
  const one = made().find((f) => f.name === "custom_plain_layer_2019.csv");
  await runImport({ collars }, async (P, S) => {
    await drop(P, S, loose([one]), () => S.customLayers.length === 1);
    assert.deepEqual([S.customLayers[0]?.name, S.customLayers[0]?.rows.length], ["plain layer 2019", 3], said(S));
  });
  const S = await runImport({ collars }, async (P, St) => {
    await drop(P, St, [new File(["hole_id,from,to,lith\nSYN-1,0,10,GRD\n"], "custom_logging.csv")], () => St.asked.length === 1);
  });
  assert.equal(S.customLayers.length, 0);
  assert.equal(S.asked.length, 1, "the mapping window, as before");
});

// several layers go in one after another with no window between: two within one millisecond had one id, and replacing one wrote over both
test("#5765 layers added within one millisecond each have their own id", async () => {
  const now = Date.now; Date.now = () => 1700000000000;
  try {
    await runImport({ collars }, async (P, S) => {
      await drop(P, S, [zipOf(made())], () => S.customLayers.length === 3);
      assert.equal(new Set(S.customLayers.map((l) => l.id)).size, 3);
    });
  } finally { Date.now = now; }
});

