// TASKS.csv #5297 — alpha / beta read beside a core photo. The picture is flat: nothing is drawn on it. A pick is a layers.structure row oriented by the SAME functions the
// importer uses (orientFromAlphaBeta on the hole's surveyed attitude), carrying the photo's identity (root + rel) and abRef so a new survey re-orients it (#548).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { depthAt, rowAt, rowsOf, photoPick, picksOfPhoto, defaultRef } from "../src/lib/corePhotos/alphaBetaPick.js";
import { orientFromAlphaBeta, reorientAlphaBetaPicks } from "../src/lib/coreOrientation.js";
import { surveyAzimuthDipAt } from "../src/lib/desurvey.js";
import { isDerivedPick } from "../src/lib/layersImport.js";
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const photo = { hole_id: "SYN-1", from: 10, to: 15, root: "r1", rel: "SYN-1/10-15.jpg" };
const collar = { hole_id: "SYN-1", x: 0, y: 0, z: 0, depth: 100, azimuth: 90, dip: 60 };
const survey = [{ hole_id: "SYN-1", depth: 0, azimuth: 90, dip: 60 }, { hole_id: "SYN-1", depth: 100, azimuth: 90, dip: 60 }];

test("depth runs linearly from the photo's top depth to its bottom depth, clamped, to the centimetre", () => {
  assert.equal(depthAt(0, photo), 10); assert.equal(depthAt(1, photo), 15); assert.equal(depthAt(0.5, photo), 12.5);
  assert.equal(depthAt(-0.2, photo), 10); assert.equal(depthAt(1.7, photo), 15); assert.equal(depthAt(0.3333, photo), 11.67);
});

test("a tray photo of several rows: the pointer's height picks the row, depth runs left to right inside it (#5297, Main)", () => {
  const p5 = { ...photo, from: 10, to: 35 }; // 5 rows of 5 m
  assert.equal(depthAt(0, p5, 5, 0.01), 10); assert.equal(depthAt(1, p5, 5, 0.01), 15); // row 1, whole width
  assert.equal(depthAt(0, p5, 5, 0.21), 15); assert.equal(depthAt(0.5, p5, 5, 0.5), 22.5); // row 3: 20-25, middle
  assert.equal(depthAt(1, p5, 5, 0.99), 35); assert.equal(depthAt(0.2, p5, 5, 0.99), 31);
  assert.equal(depthAt(0.5, photo, 1, 0.9), 12.5, "one row: the height does not matter");
  assert.equal(depthAt(0.5, photo), 12.5, "rows default to 1");
  assert.equal([0, 0.19, 0.2, 0.41, 0.999, 1, 1.4, -1].map((y) => rowAt(y, 5)).join(), "0,0,1,2,4,4,4,0");
  assert.deepEqual([undefined, null, 0, "x", 2.9, 99, 3].map(rowsOf), [1, 1, 1, 1, 2, 30, 3]);
  for (const rows of [1, 2, 3, 5, 8]) for (let i = 0; i < rows; i++) { // every row's ends are the next row's start: no gap, no overlap
    const a = depthAt(1, photo, rows, (i + 0.5) / rows), b = i + 1 < rows ? depthAt(0, photo, rows, (i + 1.5) / rows) : photo.to;
    assert.ok(Math.abs(a - b) < 0.011, `${rows} rows, row ${i}`);
  }
});

test("the folder's Rows setting is stored beside Rotate, and the cursor says ≈ until it is set", () => {
  const v = src("src/components/CorePhotoViewer.jsx");
  assert.match(v, /data-photo-rows/); assert.match(v, /rows: rowsOf\(v\)/); assert.match(v, /rowsSet \? "" : "≈ "/); assert.match(v, /depthAt\(g\.f, cur, rows, yf\)/);
});

test("a pick is the importer's alpha / beta row: oriented by orientFromAlphaBeta on the surveyed attitude, bottom and top lines differ", () => {
  for (const ref of ["bottom", "top"]) {
    const r = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref, collar, survey });
    assert.ok(r.row && !r.error, ref);
    const att = surveyAzimuthDipAt(collar, survey, 12.5, undefined);
    const o = orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 120, holeAzDeg: att.azimuth, holeDipDeg: att.dip, useTop: ref === "top" });
    assert.equal(r.row.dip, o.dipDeg); assert.equal(r.row.azimuth, o.dipDirDeg);
    assert.equal(r.row.abRef, ref); assert.equal(r.row.orientedFrom, `alpha/beta, ${ref}-of-hole line`);
    assert.deepEqual(r.row.photo, { root: "r1", rel: "SYN-1/10-15.jpg" }); assert.equal(r.row._src, "Core photo");
    assert.equal(r.row.hole_id, "SYN-1"); assert.equal(r.row.depth, 12.5); assert.equal(r.row.alpha, 40); assert.equal(r.row.beta, 120);
  }
  const b = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "bottom", collar, survey }).row, t = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "top", collar, survey }).row;
  assert.notEqual(b.azimuth, t.azimuth);
});

test("the desurvey method is the project's (#4725)", () => {
  const curved = [{ hole_id: "SYN-1", depth: 0, azimuth: 90, dip: 60 }, { hole_id: "SYN-1", depth: 50, azimuth: 120, dip: 55 }, { hole_id: "SYN-1", depth: 100, azimuth: 150, dip: 50 }];
  const a = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "bottom", collar, survey: curved, method: "minimum_curvature" }).row;
  const att = surveyAzimuthDipAt(collar, curved, 12.5, "minimum_curvature");
  assert.equal(a.azimuth, orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 120, holeAzDeg: att.azimuth, holeDipDeg: att.dip }).dipDirDeg);
});

test("nothing is guessed: out-of-range numbers and a depth outside the photo are refused with a reason", () => {
  for (const bad of [{ alpha: 91 }, { alpha: -1 }, { alpha: "" }, { beta: 361 }, { beta: "x" }, { depth: 9.9 }, { depth: 15.1 }, { depth: "" }]) {
    const r = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "bottom", collar, survey, ...bad });
    assert.ok(r.error && !r.row, JSON.stringify(bad));
  }
});

test("no survey / a near-vertical hole: the row is kept with abRef and no dip, like the importer's, never a guessed orientation", () => {
  const none = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "top", collar: null, survey: [] });
  assert.ok(none.row && none.pending); assert.equal(none.row.abRef, "top"); assert.ok(!Number.isFinite(none.row.dip) && !Number.isFinite(none.row.azimuth));
  const vert = { ...collar, azimuth: 0, dip: 90 }, vs = [{ hole_id: "SYN-1", depth: 0, azimuth: 0, dip: 90 }, { hole_id: "SYN-1", depth: 100, azimuth: 0, dip: 90 }];
  const v = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "bottom", collar: vert, survey: vs });
  assert.ok(v.row && v.pending && v.reason, "a vertical hole has no reference line");
});

test("a pick re-orients when the hole's survey changes (#548), because it carries abRef", () => {
  const row = photoPick({ photo, depth: 12.5, alpha: 40, beta: 120, ref: "bottom", collar, survey }).row;
  const turned = [{ hole_id: "SYN-1", depth: 0, azimuth: 150, dip: 60 }, { hole_id: "SYN-1", depth: 100, azimuth: 150, dip: 60 }];
  const res = reorientAlphaBetaPicks([row], () => collar, new Map([["SYN-1", turned]]), null, (c, s, d) => surveyAzimuthDipAt(c, s, d));
  assert.equal(res.changed, 1); assert.notEqual(res.rows[0].azimuth, row.azimuth); assert.deepEqual(res.rows[0].photo, row.photo, "the photo identity survives");
});

test("picks of one photo are found by root + rel; the default line is the project's majority, bottom when none", () => {
  const a = photoPick({ photo, depth: 11, alpha: 30, beta: 10, ref: "bottom", collar, survey }).row, b = { ...a, depth: 12, photo: { root: "r1", rel: "other.jpg" } };
  assert.deepEqual(picksOfPhoto([a, b, { hole_id: "SYN-1", depth: 1 }], photo), [a]);
  assert.equal(defaultRef([]), "bottom"); assert.equal(defaultRef(undefined), "bottom");
  const top = (n) => Array.from({ length: n }, () => ({ dip: 30, azimuth: 40, abRef: "top" })), bot = { dip: 30, azimuth: 40, abRef: "bottom" };
  assert.equal(defaultRef([...top(2), bot]), "top"); assert.equal(defaultRef([...top(1), bot, bot]), "bottom");
});

test("a re-imported structure file keeps a photo pick (the #1234 rule)", () => {
  assert.equal(isDerivedPick({ _src: "Core photo" }), true); assert.equal(isDerivedPick({ _src: "Core orientation calculator" }), true); assert.equal(isDerivedPick({}), false);
});

test("the viewer: a depth cursor, a right-hand panel slot, the entry in it; the flat picture gets no mark", () => {
  const v = src("src/components/CorePhotoViewer.jsx");
  assert.match(v, /data-photo-cursor/); assert.match(v, /data-photo-panel/); assert.match(v, /AlphaBetaPanel/); assert.match(v, /depthAt\(/);
  const p = src("src/components/CorePhotoAlphaBeta.jsx");
  for (const k of ["data-ab-depth", "data-ab-alpha", "data-ab-beta", "data-ab-ref", "data-ab-add"]) assert.match(p, new RegExp(k));
  assert.match(p, /photoPick\(/); assert.match(p, /defaultRef\(/); assert.match(p, /structure: \[\.\.\./);
  for (const f of [v, p]) assert.doesNotMatch(f, /<canvas|<svg|<circle|<ellipse|drawImage/, "nothing is drawn on the flat image");
});

test("lazy only: the startup chunk never imports the photo pick, the panel or the viewer", () => {
  for (const f of ["src/lib/store.jsx", "src/lib/layersImport.js", "src/lib/coreOrientation.js"]) assert.doesNotMatch(src(f), /alphaBetaPick|CorePhotoAlphaBeta/, f);
  assert.match(src("src/components/CorePhotoViewer.jsx"), /import .*CorePhotoAlphaBeta/);
});
