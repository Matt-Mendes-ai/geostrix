// TASKS.csv #5217 B4 — a sample or OMF load that fails: an error (not a grey line that goes away on its own), what failed, the next step, and the raw
// words behind More. Every loader is run on files it cannot read.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "./helpers/childGuard.mjs";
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
    assert.match(noticeText(n), /\. Open the sample again\.$/, `${who}: what failed, then the next step`);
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
  assert.equal(src.match(/sampleFailed\(tr\(/g)?.length, 9);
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
  assert.equal(noticeText(n), '"empty.omf" parsed but nothing usable was found. Export points, lines, surfaces or a block model, then import that file.');
  assert.match(moreText(n), /empty\.omf[\s\S]*One element has no geometry\.[\s\S]*grid A/);
});

test("rows that cannot be drawn are listed behind More", () => {
  const src = fs.readFileSync(new URL("../src/modules/viewer/drillholeScene.js", import.meta.url), "utf8");
  assert.ok(src.includes('tr("{buildErrors} row(s) failed to render (skipped, rest of the model is unaffected).", '), "what happened");
  assert.ok(src.includes('tr("Fix the rows in their file and import it again.")') && src.includes("buildErrors.slice(0, 10)"), "the next step and the rows");
});

test("a locked export names the file and says what to do; any other failure stays the caller's line", async () => {
  const { lockedSave, saveError } = await import("../src/lib/describeError.js");
  for (const code of ["EBUSY", "EPERM", "EACCES"]) {
    const n = lockedSave(saveError({ code, filePath: "C:\\maps\\claims.dxf", error: "claims.dxf is open or locked in another program." }));
    assert.equal(noticeText(n), "Couldn't save claims.dxf. Close the file in other programs, or save under another name.", code);
    assert.equal(noticeLevel(n), "error");
    assert.match(moreText(n), /C:\\maps\\claims\.dxf[\s\S]*open or locked/);
  }
  assert.equal(lockedSave(saveError({ code: "ENOSPC", filePath: "x.dxf", error: "no space left" })), null);
  assert.equal(lockedSave(new Error("EPSG:1 cannot be converted")), null);
});

test("Windows really answers one of those codes for a file another program holds", { skip: process.platform !== "win32" && "Windows file locks" }, async () => {
  const { lockedSave } = await import("../src/lib/describeError.js");
  const dir = mkTemp(path.join(os.tmpdir(), "gs5217-")), target = path.join(dir, "held.dxf"), temp = path.join(dir, "held.tmp");
  fs.writeFileSync(target, "old"); fs.writeFileSync(temp, "new");
  const holder = spawn("powershell", ["-NoProfile", "-Command", `$f=[IO.File]::Open('${target}','Open','ReadWrite','None'); Write-Output ready; Start-Sleep -Seconds 60`]);
  try {
    await new Promise((res, rej) => { holder.stdout.on("data", (d) => /ready/.test(String(d)) && res()); holder.on("exit", () => rej(new Error("the holder exited early"))); });
    let err = null;
    try { fs.renameSync(temp, target); } catch (e) { err = e; } // the save's own last step: a temp copy moved over the chosen file
    assert.ok(err, "the held file was not replaced");
    assert.ok(lockedSave(err), `code ${err.code}`);
  } finally {
    const gone = new Promise((r) => holder.on("exit", r));
    holder.kill(); await gone;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("all seven export failures ask first whether the file was locked", () => {
  const count = (f) => fs.readFileSync(new URL(`../src/modules/viewer/${f}.js`, import.meta.url), "utf8").match(/lockedSave\(err\) \|\| errorNotice\(/g)?.length || 0;
  assert.deepEqual([count("vectorExport"), count("exportSurface"), count("drillholeExport")], [5, 1, 1]);
  assert.match(fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8"), /return \{ ok: false, filePath, code: err\?\.code, error: locked/);
});
