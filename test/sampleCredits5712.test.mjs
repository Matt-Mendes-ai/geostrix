// TASKS.csv #5712 — every bundled sample's sheets name everyone its README says the data is from (the iron sample's magnetics are Geoscience
// Australia's, not only Western Australia's). Each README's licence and source paragraphs are read against the credit the app sets.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WA_SAMPLES } from "../src/lib/sampleWa.js";
import { REGIONAL_SAMPLES } from "../src/lib/sampleRegional.js";
import { WA_URANIUM_CREDIT } from "../src/lib/sampleWaUranium.js";
import { RAYMOND_CREDIT, loadMountRaymond } from "../src/lib/sampleMountRaymond.js";
import { PERK_CREDIT, loadPerkRocky } from "../src/lib/samplePerkRocky.js";
import { BLAKE, loadPointGrid } from "../src/lib/sampleBlakeRiver.js";
import { OSBORNE } from "../src/lib/sampleOsborne.js";

const root = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), "utf8");
// downloaded from their publishers on request, not in the repository (their folders are gitignored), and made-up data
const NOT_BUNDLED = new Set(["harry_property", "silvertip", "woodjam"]);
const folders = fs.readdirSync(new URL("sample_data/", root)).filter((d) => !NOT_BUNDLED.has(d) && !d.startsWith("synthetic_") && fs.existsSync(new URL(`sample_data/${d}/README.md`, root)));
const CREDITS = {
  ...Object.fromEntries(Object.values({ ...WA_SAMPLES, ...REGIONAL_SAMPLES }).map((s) => [s.dir, s.credit])),
  wa_uranium: WA_URANIUM_CREDIT, mount_raymond: RAYMOND_CREDIT, perk_rocky: PERK_CREDIT, blake_river: BLAKE.credit, osborne: OSBORNE.credit,
};
const HOLDERS = ["State of Western Australia", "State of Queensland", "Geoscience Australia", "Geological Survey of Canada", "Canadian Digital Elevation Model",
  "Copernicus", "BC Geological Survey", "Geological Survey of Finland", "Vale S.A.", "Fireweed", "SIGEOM", "Uieda", "Open Government Licence"];
// the paragraphs that say whose data it is: those under a licence, source or attribution heading, and any that carries a copyright mark
function sources(readme) {
  let under = false; const out = [];
  for (const block of readme.split(/\r?\n\s*\r?\n/)) {
    if (/^#+ /.test(block)) under = /licen|source|attribut|credit/i.test(block.split("\n")[0]);
    if (under || /©|\(c\) |^Source:/m.test(block)) out.push(block);
  }
  return out.join(" ").replace(/\s+/g, " ");
}

test("#5712 every bundled sample's credit names every holder its README names", () => {
  assert.ok(folders.length >= 17, `${folders.length} sample folders`);
  for (const dir of folders) {
    const readme = read(`sample_data/${dir}/README.md`), said = sources(readme), credit = CREDITS[dir];
    assert.ok(credit, `${dir}: no sheet credit`);
    const holders = HOLDERS.filter((h) => said.toLowerCase().includes(h.toLowerCase()));
    assert.ok(holders.length, `${dir}: its README names no holder this test knows: add it to HOLDERS`);
    for (const h of holders) assert.ok(credit.toLowerCase().includes(h.toLowerCase()), `${dir}: its README names ${h}, the sheet credit does not: ${credit}`);
    for (const n of credit.match(/\bA\d{5,6}\b|\bcr\d{6}\b|\b42317\b/g) || []) assert.ok(readme.includes(n), `${dir}: report ${n} is not in its README`);
  }
});

test("#5712 the map and grid samples set their credit when they load, whatever else fails", async () => {
  const noFiles = () => Promise.reject(new Error("no file"));
  const got = async (run) => { let set = null; await run({ setProjectDataCredit: (c) => { set = c; }, addMapLayer() {}, addSurfaceStructureSet() {}, addTerrain() {}, addRaster() {}, setLayers() {}, updateGeophysSurvey() {}, setEpsg() {} }); return set; };
  assert.equal(await got((store) => loadMountRaymond(noFiles, store)), RAYMOND_CREDIT);
  assert.equal(await got((store) => loadPerkRocky(noFiles, store)), PERK_CREDIT);
  assert.equal(await got((store) => loadPointGrid(BLAKE, noFiles, store)), BLAKE.credit);
  const lines = read("src/modules/viewer/sampleExtras.js").split(/\r?\n/);
  for (const call of ["await loadPerkRocky(", "await loadMountRaymond(", "await loadRegionalSample("]) assert.ok(lines.find((l) => l.includes(call)).includes("setProjectDataCredit: store.setProjectDataCredit"), call);
});
