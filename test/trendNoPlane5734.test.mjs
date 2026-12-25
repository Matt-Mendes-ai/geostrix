// TASKS.csv #5734 — 40 good readings of a fold, or two sets that disagree, gave 'Your data does not show a clear direction. That is common with few holes', and beside a
// modelled surface nothing at all; two strong suggestions 78° apart stood side by side without a word. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trendCandidates } from "../src/lib/trendCandidates.js";
import { suggestTrend } from "../src/lib/mcpTrend.js";

const wob = [0, 2, -2, 1, -1]; // a few degrees of scatter
const plane = (n, dip, dipDir, kind = "bedding") => Array.from({ length: n }, (_, i) => ({ kind, dip: dip + wob[i % 5], dipDir: (dipDir + 2 * wob[(i + 2) % 5] + 360) % 360 }));
const fold = Array.from({ length: 41 }, (_, i) => { const d = -45 + (90 * i) / 40; return { kind: "bedding", dip: Math.abs(d), dipDir: d < 0 ? 290 : 110 }; });
const surface = []; for (let x = 0; x <= 400; x += 40) for (let y = 0; y <= 400; y += 40) surface.push({ x, y, z: -0.6 * x });
const SAYS = "These readings do not lie on one plane: 41 bedding.", ON = "Carry on without a trend; you can add one later.";

test("#5734 a fold, and two sets that disagree, are said to be no one plane; no plane is offered", () => {
  const f = trendCandidates({ structures: fold });
  assert.deepEqual([f.candidates, f.none, f.noneText, f.noPlaneText], [[], true, `${SAYS} ${ON}`, SAYS]);
  const two = trendCandidates({ structures: [...plane(20, 60, 90), ...plane(20, 60, 0)] });
  assert.deepEqual([two.candidates.length, two.noPlaneText], [0, "These readings do not lie on one plane: 40 bedding."]);
  assert.equal(trendCandidates({ structures: [...fold, ...fold.map((r) => ({ ...r, kind: "foliation" }))] }).noPlaneText, "These readings do not lie on one plane: 41 bedding, 41 foliation.");
});

test("#5734 beside another suggestion the fold is still told; an AI app is told too", () => {
  const r = trendCandidates({ structures: fold, surfaces: [{ id: "s", name: "Surface A", pts: surface }] });
  assert.deepEqual([r.suggestedId, r.noneText, r.noPlaneText], ["model:s", null, SAYS]);
  const s = suggestTrend({ collars: [], survey: [], layers: { structure: [...fold, ...plane(12, 60, 90, "vein")].map((x) => ({ hole_id: "DH-23-001", value: x.kind, dip: x.dip, azimuth: x.dipDir })) }, assays: [] });
  assert.deepEqual([s.suggested.readings, s.not_one_plane, s.none], [12, SAYS, undefined]);
  assert.match(readFileSync(new URL("../src/modules/viewer/TrendHelper.jsx", import.meta.url), "utf8"), /result\.noneText \|\| result\.noPlaneText/);
});

test("#5734 with no readings, or readings on one plane, nothing is said of planes", () => {
  assert.equal(trendCandidates({}).noneText, `Your data does not show a clear direction. That is common with few holes. ${ON}`);
  assert.equal(trendCandidates({ structures: plane(20, 60, 90) }).noPlaneText, null);
});

test("#5734 a second suggestion more than 20° from the first says how far; one that agrees, or a weak one, does not", () => {
  const said = (d) => trendCandidates(d).candidates.map((c) => c.warnings.filter((w) => /^Differs/.test(w)));
  assert.deepEqual(said({ structures: [...plane(20, 60, 90), ...plane(15, 60, 270, "foliation")] }), [[], ["Differs from the suggested one by 60°."]]);
  assert.deepEqual(said({ structures: [...plane(20, 60, 90), ...plane(15, 60, 100, "foliation")] }), [[], []]);
  assert.deepEqual(said({ structures: plane(20, 60, 270), surfaces: [{ id: "s", name: "Surface A", pts: surface }] }), [[], ["Differs from the suggested one by 89°."]]);
});

test("#5734 flat beds have no direction, so a mapped direction neither agrees with them nor differs", () => {
  const lines = Array.from({ length: 5 }, (_, i) => [[0, i * 100], [600, i * 100]]); // contacts running east-west
  for (const dipDir of [0, 90]) for (const c of trendCandidates({ structures: Array.from({ length: 12 }, () => ({ kind: "bedding", dip: 0, dipDir })), mapContacts: [{ name: "A / B", lines }] }).candidates) assert.deepEqual([c.agreesWith, c.warnings.filter((w) => /^Differs/.test(w))], [[], []]);
});
