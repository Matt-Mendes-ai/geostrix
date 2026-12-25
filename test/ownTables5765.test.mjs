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
  { id: "custom_1", name: "Gamma (binned)", unit: "cps", binM: 1, validRange: [0, 5000], despikeM: 2, defaultRampScale: "log", notes: "averaged to 1 m bins",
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

// no provenance.txt naming it: the file may be someone else's, or ours changed in a spreadsheet, so the window asks, filled in
test("#5765 a custom_ file with no provenance.txt opens the import window, set to Custom with its name and columns", async () => {
  const one = made().find((f) => f.name === "custom_plain_layer_2019.csv");
  const S = await runImport({ collars }, async (P, St) => { await drop(P, St, loose([one]), () => St.asked.length === 1); });
  assert.equal(S.customLayers.length, 0, said(S));
  const m = S.asked[0];
  assert.deepEqual([m.target, m.customName, m.mapping.value, m.mapping.from, m.mapping.to], ["custom", "plain layer 2019", "value", "from", "to"]);
  assert.deepEqual(m.customFields.map((f) => f.name), ["logger"]);
  // Import pressed: the layer. Pressed for the same file again, its name is asked about: Cancel leaves it, OK writes over it
  asked.length = 0;
  const first = await runImport({ collars, modal: m }, async (P) => { await P.commitImport(); });
  assert.deepEqual([first.customLayers.map((l) => l.name), first.customLayers[0]?.rows.length, asked.length], [["plain layer 2019"], 3, 0], said(first));
  const there = first.customLayers[0];
  answer = false;
  const kept = await runImport({ collars, modal: m, customLayers: [there] }, async (P) => { await P.commitImport(); });
  assert.deepEqual([kept.customLayers, asked.length], [[there], 1]);
  assert.match(said(kept), /not imported/);
  answer = true;
  const over = await runImport({ collars, modal: m, customLayers: [there] }, async (P) => { await P.commitImport(); });
  assert.deepEqual(over.customLayers.map((l) => [l.id, l.rows.length]), [[there.id, 3]], "written over, not added beside");
});

test("#5765 a custom_ file from elsewhere with other columns is guessed as before", async () => {
  const S = await runImport({ collars }, async (P, St) => {
    await drop(P, St, [new File(["hole_id,from,to,lith\nSYN-1,0,10,GRD\n"], "custom_logging.csv")], () => St.asked.length === 1);
  });
  assert.equal(S.customLayers.length, 0);
  assert.equal(S.asked.length, 1, "the mapping window");
  assert.notEqual(S.asked[0].ownTable, true);
});

// provenance.txt is a text file: a setting is taken only with a type and a value the app writes
test("#5765 a setting line changed by hand: what is wrong in it is left out, the rest and the rows come in", async () => {
  const written = (line) => made().map((f) => (f.name === "provenance.txt" ? { ...f, text: f.text.split("\r\n").map((l) => (l.startsWith("GeoStrix layer custom_gamma_binned.csv: ") ? `GeoStrix layer custom_gamma_binned.csv: ${line}` : l)).join("\r\n") } : f));
  const want = LAYERS[0];
  for (const [line, kept] of [
    [JSON.stringify({ name: 7, unit: 3, notes: ["x"], binM: -1, validRange: [null, null], despikeM: "2", defaultRampScale: "rainbow", rows: [], id: "x" }), {}],
    [JSON.stringify({ unit: "cps", binM: "assay", validRange: [0, null], despikeM: 0, notes: "" }), { unit: "cps", binM: "assay", validRange: [0, null] }],
    ["null", {}], ["7", {}], ['{"__proto__": {"unit": "x"}}', {}], ["{not json", {}],
  ]) {
    await runImport({ collars }, async (P, S) => {
      await drop(P, S, [zipOf(written(line))], () => S.customLayers.length === 3);
      const got = S.customLayers.find((l) => l.name === want.name);
      assert.ok(got, `${line}: ${said(S)}`);
      assert.deepEqual(plain(got.rows), plain(want.rows), line);
      assert.deepEqual(Object.fromEntries(SETTINGS.filter((k) => got[k] !== undefined).map((k) => [k, got[k]])), kept, line);
      assert.ok(got.id.startsWith("custom_") && got.rows.length === 3, line);
    });
  }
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

