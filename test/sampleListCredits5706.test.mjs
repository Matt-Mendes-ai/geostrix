// TASKS.csv #5706 — a licence line has one source: the credit under the sample list is the very string the sample keeps with the project
// (project.dataCredit, printed on its sheets), not a second wording of it. The strings live in lib/sampleCreditLines.js, which the loaders import too.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SAMPLE_CONTENTS } from "../src/lib/sampleCards.js";
import { SAMPLE_CREDITS } from "../src/lib/sampleCreditLines.js";
import { WA_SAMPLES } from "../src/lib/sampleWa.js";
import { REGIONAL_SAMPLES } from "../src/lib/sampleRegional.js";
import { WA_URANIUM_CREDIT } from "../src/lib/sampleWaUranium.js";
import { RAYMOND_CREDIT } from "../src/lib/sampleMountRaymond.js";
import { PERK_CREDIT } from "../src/lib/samplePerkRocky.js";
import { BLAKE } from "../src/lib/sampleBlakeRiver.js";
import { OSBORNE } from "../src/lib/sampleOsborne.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const KEPT = {
  ...Object.fromEntries(Object.entries({ ...WA_SAMPLES, ...REGIONAL_SAMPLES }).map(([id, s]) => [id, s.credit])),
  wa_uranium: WA_URANIUM_CREDIT, mount_raymond: RAYMOND_CREDIT, perk: PERK_CREDIT, blake: BLAKE.credit, osborne: OSBORNE.credit,
};
// downloaded BC report data: these loaders keep no credit with the project, so the list names the report
const NO_KEPT_CREDIT = { silvertip: 42807, harry: 37584, woodjam: 41597 };

test("every sample's line in the list is the credit the project keeps", () => {
  for (const id of Object.keys(SAMPLE_CONTENTS)) {
    if (id in NO_KEPT_CREDIT) { assert.equal(KEPT[id], undefined, `${id} now keeps a credit: show that one`); assert.equal(SAMPLE_CREDITS[id], `BC assessment report #${NO_KEPT_CREDIT[id]}`, id); continue; }
    assert.ok(KEPT[id], `${id}: no kept credit`);
    assert.equal(SAMPLE_CREDITS[id], KEPT[id], id);
  }
  assert.deepEqual(Object.keys(SAMPLE_CREDITS).sort(), Object.keys(SAMPLE_CONTENTS).sort(), "no line for a sample the list does not have");
});

test("no loader writes a credit of its own, and the list takes its lines from the one lazy file", () => {
  for (const f of ["sampleWa", "sampleRegional", "sampleWaUranium", "sampleMountRaymond", "samplePerkRocky", "sampleBlakeRiver", "sampleOsborne"]) {
    const src = read(`src/lib/${f}.js`);
    assert.match(src, /from "\.\/sampleCreditLines\.js"/, f);
    assert.doesNotMatch(src, /credit: ["`]|CREDIT = ["`]|waCredit\(/, `${f} words a credit itself`);
  }
  const list = read("src/modules/viewer/SampleList.jsx");
  assert.match(list, /import\("\.\.\/\.\.\/lib\/sampleCreditLines\.js"\)/); // fetched when the list shows: not a startup byte
  assert.doesNotMatch(list, /from "\.\.\/\.\.\/lib\/sampleCreditLines\.js"|©|Open Government Licence|BC assessment report/);
});

test("the words the owners ask for reach the list: the Finnish form, the Québec note on the coordinates, the named grid and the open-file report", () => {
  assert.match(SAMPLE_CREDITS.fi_lapland, /^Contains material from .+ © Geological Survey of Finland, CC BY 4\.0$/);
  assert.match(SAMPLE_CREDITS.qc_rouyn_noranda, /the coordinates are indicative/);
  for (const id of ["wa_iron", "qld_century"]) assert.match(SAMPLE_CREDITS[id], /TMI Grid of Australia 2019/);
  for (const id of Object.keys(SAMPLE_CREDITS).filter((k) => k.startsWith("gsq_"))) assert.match(SAMPLE_CREDITS[id], /open-file report cr\d{6}/);
});
