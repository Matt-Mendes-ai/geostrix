// TASKS.csv #5796 — a sample saved by v0.2.43 or before kept no data credit, so its sheets printed none. Opened now, a project whose every hole is a
// bundled sample's gets the sample's credit, and its pages print it; never over a typed credit, never a file a newer GeoStrix saved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Papa from "papaparse";
import { mount, fake, reset } from "./helpers/saveHarness.mjs";
import { oldSampleCredit, UNCREDITED_SAMPLES } from "../src/lib/oldSampleCredit.js";
import { SAMPLE_CREDITS } from "../src/lib/sampleCreditLines.js";
import { fieldsFromPayload, payloadFromFields, PROJECT_VERSION } from "../src/lib/projectFields.js";
import { pagePrintsCredit } from "../src/lib/creditLine.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "sample_data");
const readText = async (key) => readFileSync(path.join(root, key, "collars.csv"), "utf8");
const holes = (key) => Papa.parse(readFileSync(path.join(root, key, "collars.csv"), "utf8"), { header: true, dynamicTyping: { x: true, y: true }, skipEmptyLines: true }).data
  .map((r) => ({ hole_id: String(r.hole_id), x: r.x, y: r.y, z: Number(r.z), azimuth: 0, dip: 60, length: Number(r.length) }));
const sheet = { id: "p2", name: "Section", elements: [{ id: "title", type: "title", x: 40, y: 30, text: "{project}" }] };
// a file as v0.2.43 wrote a loaded sample: no stamp, no credit, a one-click sheet with no credit line
const oldFile = (key, over = {}) => ({ version: 36, project: { name: "s", epsg: UNCREDITED_SAMPLES[key], ...(UNCREDITED_SAMPLES[key] ? {} : { crsSet: false }) }, collars: holes(key), layoutPages: [sheet], ...over });

test("#5796 every uncredited sample is known by its own holes and gets its own credit", async () => {
  for (const key of Object.keys(UNCREDITED_SAMPLES)) {
    assert.ok(SAMPLE_CREDITS[key], key);
    const out = await oldSampleCredit(oldFile(key), readText);
    assert.equal(out.project.dataCredit, SAMPLE_CREDITS[key], key);
    assert.equal(out.creditAdded, SAMPLE_CREDITS[key], key); // what the open says it did
    assert.ok(out.layoutPages.every((p) => pagePrintsCredit(p.elements)), key);
  }
});

test("#5796 a typed credit, a newer file, other holes or another CRS: left as they are", async () => {
  const same = async (data) => assert.equal(await oldSampleCredit(data, readText), data);
  await same(oldFile("wa_gold", { project: { epsg: 28351, dataCredit: "Mine" } }));
  await same(oldFile("wa_gold", { savedBy: { app: "0.2.44", layers: [] } })); // saved by v0.2.44 or later: a missing credit was taken out by hand
  await same(oldFile("wa_gold", { collars: [...holes("wa_gold"), { hole_id: "OWN-1", x: 1, y: 2 }] }));
  await same(oldFile("wa_gold", { collars: holes("wa_gold").map((c, i) => (i ? c : { ...c, x: c.x + 50 })) }));
  await same(oldFile("wa_gold", { project: { epsg: 32609 } }));
  await same(oldFile("wa_gold", { collars: [] }));
  const none = async () => { throw new Error("no sample folder"); };
  const data = oldFile("wa_gold");
  assert.equal(await oldSampleCredit(data, none), data);
});

test("#5816 what the open said is not saved with the project, so it is said once", async () => {
  const opened = await oldSampleCredit({ ...oldFile("wa_gold"), version: PROJECT_VERSION, ownField: 1 }, readText);
  assert.ok(opened.creditAdded);
  const live = fieldsFromPayload(opened, "s"), saved = payloadFromFields(live);
  assert.equal(saved.ownField, 1); // a field this build does not know is kept (#5327)
  assert.equal("creditAdded" in saved, false);
  assert.equal(saved.project.dataCredit, SAMPLE_CREDITS.wa_gold);
});

test("#5796 opening the file in the store fills the credit on the project and its sheets, with no other dialog", { timeout: 60000 }, async () => {
  reset();
  window.desktop.sampleDataPath = async () => ({ ok: true, path: root });
  window.desktop.fsReadFile = async (p) => ({ ok: true, data: readFileSync(p) });
  const m = await mount();
  try {
    const content = JSON.stringify(oldFile("wa_gold"));
    let r; await m.run(async () => { r = await m.s.openProject({ ok: true, filePath: "C:/p/old.geostrix.json", name: "old.geostrix.json", content }); }, 600);
    assert.equal(r.ok, true);
    assert.equal(m.s.project.dataCredit, SAMPLE_CREDITS.wa_gold);
    assert.ok(pagePrintsCredit(m.s.layoutPages.find((p) => p.name === "Section").elements));
    assert.equal(fake.log.length, 0);
  } finally { await m.unmount(); delete window.desktop.sampleDataPath; delete window.desktop.fsReadFile; }
});
