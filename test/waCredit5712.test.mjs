// TASKS.csv #5712 — the Western Australian samples are CC BY 4.0 and their Layout sheets printed no credit. Each now sets its project's data credit,
// with the report number its own README gives.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadWaSampleExtras, WA_SAMPLES } from "../src/lib/sampleWa.js";
import { loadWaUraniumExtras } from "../src/lib/sampleWaUranium.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const report = (dir) => read(`sample_data/${dir}/README.md`).match(/\bA\d{5,6}\b/)[0];
// only the credit is under test: every file is missing, and each loader still sets it
const noFiles = () => Promise.reject(new Error("no file"));
const credit = async (run) => { let set = null; await run({ setProjectDataCredit: (c) => { set = c; }, setAssays() {}, setAssayElements() {}, setSurfaceSamples() {}, setSurfaceElements() {}, addCustomLayer() {}, addRaster() {}, setTaskProgress() {} }); return set; };
const wording = (n) => `© State of Western Australia (DEMIRS), WAMEX report ${n}, CC BY 4.0`;

test("#5712 the WA samples set their data credit with their own report number", async () => {
  for (const which of ["wa_iron", "wa_lead_zinc", "wa_zinc_copper", "wa_gold"]) {
    assert.ok(WA_SAMPLES[which], which);
    const set = await credit((store) => loadWaSampleExtras(which, noFiles, store));
    if (which === "wa_iron") assert.ok(set.startsWith(wording(report(which)) + "; "), set); // and its magnetics' holder: sampleCredits5712
    else assert.equal(set, wording(report(which)), which);
  }
  assert.equal(await credit((store) => loadWaUraniumExtras(noFiles, store)), wording(report("wa_uranium")));
  // the underground sample keeps its longer credit, and it names its report too
  assert.ok((await credit((store) => loadWaSampleExtras("wa_wallaby", noFiles, store))).includes(report("wa_wallaby")));
});

test("#5712 the uranium sample's loader is given the way to set it", () => {
  const line = read("src/modules/viewer/sampleExtras.js").split(/\r?\n/).find((l) => l.includes("await loadWaUraniumExtras("));
  assert.ok(line.includes("setProjectDataCredit: store.setProjectDataCredit"));
});
