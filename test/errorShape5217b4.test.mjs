// TASKS.csv #5217 B4 — a sample or OMF load that fails: an error (not a grey line that goes away on its own), what failed, the next step, and the raw
// words behind More. Every loader is run on files it cannot read.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { detailsText } from "../src/lib/noticeDetails.js";

const RAW = "synthetic bad file";
const bad = async (name) => { throw new Error(`${RAW} ${name}`); };
const store = new Proxy({}, { get: () => () => {} });
const moreText = (n) => (typeof n?.more === "string" ? n.more : n?.more?.props?.children?.props?.details ? detailsText(n.more.props.children.props.details) : "");

// every note that carries the failure, in whichever part of it
function shaped(notes, atLeast, who) {
  const failed = (notes || []).filter((n) => `${noticeText(n)} ${moreText(n)}`.includes(RAW));
  assert.ok(failed.length >= atLeast, `${who}: ${failed.length} failure(s) said, expected ${atLeast}`);
  for (const n of failed) {
    assert.equal(noticeLevel(n), "error", `${who}: ${noticeText(n)}`);
    assert.match(noticeText(n), /\. Try again\.$/, `${who}: what failed, then the next step`);
    assert.ok(!noticeText(n).includes(RAW), `${who}: the raw words are not in the line: ${noticeText(n)}`);
    assert.ok(moreText(n).includes(RAW), `${who}: the raw words are behind More`);
  }
  return failed.length;
}

test("the point + grid samples", async () => {
  const { loadBlakeRiver } = await import("../src/lib/sampleBlakeRiver.js");
  const { loadOsborne } = await import("../src/lib/sampleOsborne.js");
  shaped(await loadBlakeRiver(bad, store, null), 2, "Blake River");
  shaped(await loadOsborne(bad, store, null), 2, "Osborne");
});

test("the mapping samples", async () => {
  const { loadPerkRocky } = await import("../src/lib/samplePerkRocky.js");
  const { loadMountRaymond } = await import("../src/lib/sampleMountRaymond.js");
  shaped(await loadPerkRocky(bad, store), 3, "Perk-Rocky");
  shaped(await loadMountRaymond(bad, store), 3, "Mount Raymond");
});

test("the regional and drillhole samples' extras", async () => {
  const { loadRegionalSample, REGIONAL_SAMPLES } = await import("../src/lib/sampleRegional.js");
  const { loadWaSampleExtras, WA_SAMPLES } = await import("../src/lib/sampleWa.js");
  let regional = 0, wa = 0;
  for (const k of Object.keys(REGIONAL_SAMPLES)) regional += shaped(await loadRegionalSample(k, bad, store), 0, k);
  for (const k of Object.keys(WA_SAMPLES)) wa += shaped(await loadWaSampleExtras(k, bad, store), 0, k);
  assert.ok(regional >= 4 && wa >= 4, `regional ${regional}, WA ${wa}`);
});

test("assays, ZTEM and IP that used to be grey lines", async () => {
  const { loadHarryAssays } = await import("../src/lib/sampleHarry.js");
  const { loadSilvertipExtras } = await import("../src/lib/sampleSilvertip.js");
  const { loadWaUraniumExtras } = await import("../src/lib/sampleWaUranium.js");
  const { loadWoodjamExtras } = await import("../src/lib/sampleWoodjam.js");
  shaped(await loadHarryAssays(bad, store), 1, "Harry");
  shaped(await loadSilvertipExtras(bad, store), 2, "Silvertip");
  shaped(await loadWaUraniumExtras(bad, store), 2, "WA uranium");
  shaped(await loadWoodjamExtras(bad, store), 3, "Woodjam");
});

test("the GSQ samples' geophysics", async () => {
  const { loadGsqGeophysics, GSQ_GEOPHYSICS } = await import("../src/lib/sampleGsqGeophysics.js");
  let n = 0;
  for (const k of Object.keys(GSQ_GEOPHYSICS)) n += shaped((await loadGsqGeophysics(k, bad, store, { importSolid: async () => {} })).notes, 0, k);
  assert.ok(n >= 3, `GSQ: ${n}`);
});

test("the 3D View's sample loaders say the same", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/sampleExtras.js", import.meta.url), "utf8");
  assert.ok(!src.includes("errorNotice"), "no plain line left");
  assert.equal(src.match(/tryAgain\(tr\(/g)?.length, 9);
});

test("an OMF with nothing usable names the file, says what to do, and keeps the reader's notes behind More", async () => {
  const { importOmfFile } = await import("../src/modules/viewer/omfImport.js");
  const said = [];
  await importOmfFile({ name: "empty.omf", size: 100, arrayBuffer: async () => new ArrayBuffer(100) }, {
    project: { crsSet: true }, setNotices: (f) => said.push(...f([])), addOmfObject: () => {}, addVoxelModel: () => {},
    read: async () => ({ omfObjects: [], voxelModels: [], notes: ["One element has no geometry."], skipped: ["grid A"] }),
  });
  const n = said[said.length - 1];
  assert.equal(noticeLevel(n), "error");
  assert.equal(noticeText(n), '"empty.omf" parsed but nothing usable was found. Check the file and try again.');
  assert.match(moreText(n), /empty\.omf[\s\S]*One element has no geometry\.[\s\S]*grid A/);
});

test("rows that cannot be drawn are listed behind More", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/drillholeScene.js", import.meta.url), "utf8");
  assert.ok(src.includes('tr("{buildErrors} row(s) failed to render (skipped, rest of the model is unaffected).", '), "what happened");
  assert.ok(src.includes('tr("Check the file and try again.")') && src.includes("buildErrors.slice(0, 10)"), "the next step and the rows");
});
