// TASKS.csv #4241 (Kendal review) — a Geosoft .xyz with several radiometric channels came in one channel per pass, and a second pass could only replace the
// first (keeping its 'total count, cps' for potassium). The .xyz picker now has the CSV door's channel boxes and ratio tick, each ticked channel its own survey, and a
// replace from another column re-sets a guessed method and unit. Synthetic columns; the React route is pinned here and checked live.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guessGeophysColumns } from "../src/lib/geophysColumns.js";
import { isMultiRadiometric, radiometricChannels, ratioJobs } from "../src/lib/radiometricChannels.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const g = read("../src/modules/GeophysicsModule.jsx");

test("#4241 an .xyz radiometric header is found multi-channel, as the CSV door finds it", () => {
  const vc = guessGeophysColumns(["X_WGS84", "Y_WGS84", "Galt", "K_pct", "TC", "eTh_ppm", "eU_ppm", "GPStime"]).valueCandidates;
  assert.ok(isMultiRadiometric(vc));
  const ch = radiometricChannels(vc);
  assert.deepEqual(ch.map((c) => c.col).sort(), ["K_pct", "TC", "eTh_ppm", "eU_ppm"]);
  assert.equal(ratioJobs(ch).length, 2, "eU/eTh and K/eTh");
});

test("#4241 the .xyz doors set the channels, Import makes a survey per channel from .xyz rows, a streamed read keeps them, a replace re-sets the method", () => {
  assert.ok(g.includes("const xyzChannels = (columns, headerless) => { if (headerless) return {}; const vc = guessGeophysColumns(columns).valueCandidates || []; if (!isMultiRadiometric(vc)) return {};"));
  assert.equal((g.match(/\.\.\.xyzChannels\(columns, headerless\)/g) || []).length, 2, "the streamed and whole-file .xyz doors");
  assert.ok(g.includes("const jobs = rad ? [ // #4241 — an .xyz file's channels too"));
  assert.ok(g.includes('const pointsOf = xyzPending.source === "csv" ? asPoints : xyzPoints;'));
  assert.ok(g.includes("...(p.channels || [])].filter(Boolean))]; // channels: #4241"));
  assert.ok(g.includes("(replacedN && (m0.fromColumn ? m0.fromColumn !== valueCol : m0.unitsGuessed))"));
  assert.ok(g.includes("{ ...surveyMetaFor(g, mapped.map((r) => r.value)), fromColumn: valueCol }"));
  // a tie line keeps its own label (#4237)
  assert.ok(g.includes("(/^tie\\s/i.test(String(r._line)) ? String(r._line) : `Line ${r._line}`)"));
});
