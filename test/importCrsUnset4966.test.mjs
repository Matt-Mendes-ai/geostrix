// TASKS.csv #4966 — on a new project (CRS not set: project.epsg is only the placeholder EPSG:3156, crsSet false) the status bar says "CRS: not
// set" while the FDEM import asked "This project is empty and its CRS is NAD83(CSRS) / UTM zone 9N (EPSG:3156)": FdemPane (and the TEM, MT and
// DC/IP panes) called askAdoptCrs without crsUnset and took project.epsg as the target. One source now, adoptImportCrs: the project's CRS
// only when it is set (projectTargetEpsg), the unset rules (#4160: the file's declared CRS, or the metric CRS of its place, without a
// question; else no target and the file's own coordinates) otherwise. Synthetic places and codes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { adoptImportCrs } from "../src/lib/adoptCrs.js";

const unset = { name: "Untitled project", epsg: 3156, crsSet: false };
const set10 = { name: "P", epsg: 3157, crsSet: true };
const never = () => { throw new Error("asked a question"); };
const at = { lon: -130.09, lat: 56.701 }; // UTM 9N

test("an unset project is never quoted or used as EPSG:3156", async () => {
  // latitude / longitude with a place: the metric CRS of the place, without a question
  const a = await adoptImportCrs({ project: unset, projectIsEmpty: true, declaredEpsg: 4326, fileName: "f.csv", at }, never);
  assert.ok(Number.isInteger(a.adopted), "adopted from the place (then set: crsSet true)");
  assert.equal(a.target, a.adopted);
  // a declared projected CRS is taken as it is
  assert.deepEqual(await adoptImportCrs({ project: unset, projectIsEmpty: true, declaredEpsg: 32610, fileName: "f.xyz" }, never), { adopted: 32610, target: 32610 });
  // nothing declared: no question, no adoption, and no target (the file's own coordinates)
  assert.deepEqual(await adoptImportCrs({ project: unset, projectIsEmpty: true, declaredEpsg: null, fileName: "f.csv" }, never), { adopted: null, target: null });
  // degrees with no place: no target either, never the placeholder
  assert.deepEqual(await adoptImportCrs({ project: unset, projectIsEmpty: true, declaredEpsg: 4326, fileName: "f.csv" }, never), { adopted: null, target: null });
});

test("the CRS chosen for the place is the one the status bar will show, never the placeholder by accident", async () => {
  const far = { lon: 151.2, lat: -33.9 }; // nowhere near UTM 9N
  const a = await adoptImportCrs({ project: unset, projectIsEmpty: false, declaredEpsg: 4326, fileName: "f.csv", at: far }, never);
  assert.ok(a.adopted && a.adopted !== 3156, `adopted ${a.adopted}`);
});

test("a set project keeps its CRS as the target and is asked about only when empty", async () => {
  assert.deepEqual(await adoptImportCrs({ project: set10, projectIsEmpty: false, declaredEpsg: 32610, fileName: "f.xyz" }, never), { adopted: null, target: 3157 });
  assert.deepEqual(await adoptImportCrs({ project: set10, projectIsEmpty: true, declaredEpsg: null, fileName: "f.csv" }, never), { adopted: null, target: 3157 });
  // a chosen CRS is never replaced by a file's (#2833)
  assert.deepEqual(await adoptImportCrs({ project: set10, projectIsEmpty: true, declaredEpsg: 32610, fileName: "f.xyz" }, never), { adopted: null, target: 3157 });
});

test("an older project with no crsSet flag keeps today's question, quoting its real CRS", async () => {
  const old = { epsg: 26910 };
  let asked = "";
  const r = await adoptImportCrs({ project: old, projectIsEmpty: true, declaredEpsg: 32610, fileName: "f.xyz" }, async (m) => { asked = m; return false; });
  assert.match(asked, /EPSG:26910/);
  assert.deepEqual(r, { adopted: null, target: 26910 });
});

test("the geophysics importers take the project's CRS from it, not from project.epsg", () => {
  for (const f of ["FdemPane", "TemPane", "MtSoundingsPane", "DcipPanel"]) {
    const s = fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8");
    assert.match(s, /adoptImportCrs\(\{/, f);
    assert.doesNotMatch(s, /askAdoptCrs\(/, f);
    assert.doesNotMatch(s, /let target = project\?\.epsg/, f);
  }
});
