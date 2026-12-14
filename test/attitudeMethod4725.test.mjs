// TASKS.csv #4725 (Codex audit 13, GS-97) — the hole direction used for alpha / beta was interpolated angle by angle (azimuth and dip each
// linearly), whatever the desurvey method, so the azimuth a VERTICAL station happens to carry changed the answer: vertical at 0 m, 90 / 60 at
// 120 m, the minimum-curvature trace is the same whichever azimuth the vertical station has, but the lookup at 60 m gave 45 / 75 or 135 / 75.
// The direction now comes from the selected method's own trajectory (radius of curvature is the angle-by-angle model, so it keeps that).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surveyAzimuthDipAt, desurveyHole } from "../src/lib/desurvey.js";
import { orientFromAlphaBeta } from "../src/lib/coreOrientation.js";
import { staleAlphaBetaPicks, runDataQC } from "../src/lib/dataQC.js";

const collar = { hole_id: "DH-23-001", x: 0, y: 0, z: 100, length: 120 };
const survey = (azTop) => [{ hole_id: "DH-23-001", depth: 0, azimuth: azTop, dip: 90 }, { hole_id: "DH-23-001", depth: 120, azimuth: 90, dip: 60 }];
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const angBetween = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

test("#4725 minimum curvature: both vertical-start cases give 90 / 75 at 60 m (the audit's case)", () => {
  for (const azTop of [0, 180, 45, 300]) {
    for (const method of [undefined, "minimumCurvature"]) {
      const r = surveyAzimuthDipAt(collar, survey(azTop), 60, method);
      assert.ok(near(r.azimuth, 90, 1e-9) && near(r.dip, 75, 1e-9), `top azimuth ${azTop}, ${method}: ${r.azimuth} / ${r.dip}`);
    }
  }
});

test("#4725 the direction is the trace's own: the chord of the minimum-curvature trace around 60 m points the same way", () => {
  const pts = desurveyHole(collar, survey(0), "minimumCurvature");
  const a = pts.find((p) => near(p.md, 57)), b = pts.find((p) => near(p.md, 63));
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, h = Math.hypot(dx, dy);
  const az = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360, dip = (Math.atan2(-dz, h) * 180) / Math.PI;
  const r = surveyAzimuthDipAt(collar, survey(0), 60, "minimumCurvature");
  assert.ok(angBetween(az, r.azimuth) < 1e-6 && Math.abs(dip - r.dip) < 1e-3, `chord ${az} / ${dip}, lookup ${r.azimuth} / ${r.dip}`);
});

test("#4725 tangential and balanced tangential follow their straight pieces; at a station, the station's own attitude", () => {
  const s = survey(0);
  // tangential: the whole interval along the lower station
  assert.deepEqual(roundAtt(surveyAzimuthDipAt(collar, s, 30, "tangential")), { azimuth: 90, dip: 60 });
  // balanced tangential: upper half along the top station, lower half along the bottom one, the bisector at the very middle
  const top = surveyAzimuthDipAt(collar, s, 30, "balancedTangential"), low = surveyAzimuthDipAt(collar, s, 90, "balancedTangential"), mid = surveyAzimuthDipAt(collar, s, 60, "balancedTangential");
  assert.equal(roundAtt(top).dip, 90);
  assert.deepEqual(roundAtt(low), { azimuth: 90, dip: 60 });
  assert.deepEqual(roundAtt(mid), { azimuth: 90, dip: 75 });
  for (const m of ["minimumCurvature", "balancedTangential", "tangential", "radiusOfCurvature"]) {
    assert.deepEqual(roundAtt(surveyAzimuthDipAt(collar, s, 120, m)), { azimuth: 90, dip: 60 }, m);
  }
});

test("#4725 radius of curvature keeps the angle-by-angle model (its own trajectory)", () => {
  const r = surveyAzimuthDipAt(collar, survey(0), 60, "radiusOfCurvature");
  assert.ok(near(r.azimuth, 45) && near(r.dip, 75), `${r.azimuth} / ${r.dip}`);
});

test("#4725 the 359 -> 1 wrap stays on the short side for every method", () => {
  const c = { hole_id: "DH-23-002", x: 0, y: 0, z: 0, length: 100 };
  const s = [{ hole_id: "DH-23-002", depth: 0, azimuth: 359, dip: 60 }, { hole_id: "DH-23-002", depth: 100, azimuth: 1, dip: 60 }];
  for (const m of ["minimumCurvature", "balancedTangential", "tangential", "radiusOfCurvature"]) {
    const r = surveyAzimuthDipAt(c, s, 50, m);
    assert.ok(angBetween(r.azimuth, 0) <= 1 + 1e-9 && near(r.dip, 60, 0.01), `${m}: ${r.azimuth} / ${r.dip}`);
    assert.ok(r.azimuth >= 0 && r.azimuth < 360);
  }
});

test("#4725 a straight hole and a collar-only hole are unchanged", () => {
  const c = { hole_id: "DH-23-003", x: 0, y: 0, z: 0, length: 200, azimuth: 45, dip: 60 };
  for (const m of ["minimumCurvature", "balancedTangential", "tangential", "radiusOfCurvature"]) {
    assert.deepEqual(roundAtt(surveyAzimuthDipAt(c, [], 100, m)), { azimuth: 45, dip: 60 }, m);
  }
  assert.equal(surveyAzimuthDipAt({ hole_id: "X", x: 0, y: 0, z: 0 }, [], 10), null);
});

test("#4725 picks are not rewritten: Data QC names the alpha / beta picks whose hole direction changed, per hole", () => {
  const sv = survey(0);
  // oriented at import with the old angle-by-angle direction at 60 m (45 / 75), and one with today's (90 / 75)
  const old = orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 120, holeAzDeg: 45, holeDipDeg: 75, useTop: false });
  const now = orientFromAlphaBeta({ alphaDeg: 40, betaDeg: 120, holeAzDeg: 90, holeDipDeg: 75, useTop: false });
  const pick = (o, depth) => ({ hole_id: "DH-23-001", depth, alpha: 40, beta: 120, dip: o.dipDeg, azimuth: o.dipDirDeg, abRef: "bottom" });
  const structure = [pick(old, 60), pick(now, 60), { hole_id: "DH-23-001", depth: 61, dip: 30, azimuth: 10 }];
  const st = staleAlphaBetaPicks([collar], sv, structure, "minimumCurvature");
  assert.equal(st.length, 1);
  assert.equal(st[0].hole_id, "DH-23-001");
  assert.equal(st[0].n, 1);
  assert.ok(st[0].maxDeg > 0.5);
  assert.deepEqual(staleAlphaBetaPicks([collar], sv, structure, "radiusOfCurvature").map((h) => h.n), [1], "radius of curvature: the other one is stale");
  const qc = runDataQC({ project: { desurveyMethod: "minimumCurvature" }, collars: [collar], survey: sv, layers: { structure }, boundaries: [], assays: [] });
  const line = (Array.isArray(qc) ? qc : qc.issues).find((i) => /alpha\/beta pick\(s\) predate this hole direction \(\d/.test(i.message));
  assert.ok(line && (line.hole_id || line.holeId) === "DH-23-001" && line.severity === "warning", JSON.stringify(line));
  assert.equal(structure[0].dip, old.dipDeg, "the stored pick is left as it was");
});

test("#4725 every caller passes the project's desurvey method", () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../src/components/CoreOrientationCalculator.jsx"), /surveyAzimuthDipAt\(c, hs, Number\(d\), project\?\.desurveyMethod\)/);
  assert.match(read("../src/lib/layerPickOrientation.js"), /surveyAzimuthDipAt\(c, byHole\.get\(p\.hole_id\) \|\| \[\], Number\(p\.depth\), method\)/);
  const vm = read("../src/modules/ViewerModule.jsx");
  assert.match(vm, /orientedLayerPicks\(\{ structure: layers\.structure, customLayers, veins: layers\.vein, collars, survey, method: desurveyMethod \}\)/);
  assert.match(vm, /surveyAzimuthDipAt\(c, surveyByHole\.get\(p\.hole_id\) \|\| \[\], Number\(p\.depth\), desurveyMethod\)/);
  const ip = read("../src/modules/viewer/importPipelineImpl.js");
  assert.match(ip, /return \(c, s, d\) => surveyAzimuthDipAt\(c, s, d, m\);/);
  assert.equal((ip.match(/reorientAlphaBetaPicks\([^\n]*, att\)/g) || []).length, 2);
  assert.match(ip, /const att = collar \? attAt\(collar,/);
  const qc = read("../src/lib/dataQC.js");
  assert.match(qc, /staleCalculatorPicks\(collars, survey, layers\.structure, 0\.5, project\?\.desurveyMethod\)/);
  assert.match(qc, /surveyAzimuthDipAt\(c, surveyBy\.get\(p\.hole_id\) \|\| \[\], Number\(p\.depth\), method\)/);
  // no other call without the method
  for (const f of ["../src/components/CoreOrientationCalculator.jsx", "../src/lib/layerPickOrientation.js", "../src/modules/ViewerModule.jsx", "../src/modules/viewer/importPipelineImpl.js", "../src/lib/dataQC.js"]) {
    for (const m of read(f).matchAll(/surveyAzimuthDipAt\(([^()]|\([^()]*\))*\)/g)) assert.ok(m[0].split(",").length >= 4, `${f}: ${m[0]}`);
  }
});

function roundAtt(r) { return { azimuth: Math.round(r.azimuth * 1e6) / 1e6 % 360, dip: Math.round(r.dip * 1e6) / 1e6 }; }
