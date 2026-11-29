// TASKS.csv #4107 (Matt: 'every action does something') — the Geophysics tab's main actions, each through the same code its button runs, on
// synthetic data or the repo's geophysics fixtures, must PRODUCE something: a released bug was a button that ran and made nothing (#4103).
// The actions that run in the Python engine (inversion, forward, equivalent sources, gravity reductions, Euler, the DC/IP 2D inversion,
// FDEM / TEM 1D) are held to the same rule by python-sidecar/tests/smoke_jobs.py, which the release build runs against the frozen engine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gridSurvey } from "../src/lib/surveyGrid.js";
import { readTemText, channelMatrix, tauAll } from "../src/lib/temLines.js";
import { readDownholeEm, matchEmHoles, emLayerRows } from "../src/lib/downholeEm.js";
import { parseEdi, ediStations, bostickPoints } from "../src/lib/edi.js";
import { guessDcipColumns, parseDcipRows } from "../src/lib/dcip.js";
import { parseXYZ } from "../src/lib/geosoft.js";

const fixture = (n) => readFileSync(new URL(`./fixtures/geophys4070/${n}`, import.meta.url), "utf8");
const finite = (a) => { let n = 0; for (const v of a) if (Number.isFinite(v)) n++; return n; };
// a made-up survey: 400 stations over a smooth anomaly
const stations = Array.from({ length: 400 }, (_, k) => { const x = (k % 20) * 50, y = Math.floor(k / 20) * 50; return { x, y, value: 100 * Math.exp(-((x - 500) ** 2 + (y - 500) ** 2) / 4e4) }; });

test("#4107 Point survey > Grid (IDW and minimum curvature): a grid with values, for the raster the button adds", () => {
  for (const method of ["idw", "mincurv"]) {
    const res = gridSurvey(stations, { cell: 25, blank: 0, method });
    assert.ok(!res.error, `${method}: ${res.error}`);
    assert.ok(res.grid.nx > 10 && res.grid.ny > 10 && finite(res.grid.values) > 0.8 * res.grid.nx * res.grid.ny, `${method}: ${finite(res.grid.values)} values`);
    const peak = Math.max(...Array.from(res.grid.values).filter(Number.isFinite));
    assert.ok(peak > 80 && peak < 110, `${method}: the anomaly's peak (100) kept, got ${peak.toFixed(1)}`);
  }
});

test("#4107 EM > TEM line data > Map the decay constant: tau at most stations, the points the button adds", () => {
  const d = readTemText(fixture("tem_lines_SYNTHETIC.xyz"), "tem_lines_SYNTHETIC.xyz");
  assert.ok(d.n > 0 && d.groups.length > 0, "stations and a channel group read");
  const g = d.groups[0], times = d.gateTimes(g);
  assert.ok(times && times.length === g.cols.length, "gate times read from the file");
  const { tau, fitted } = tauAll(channelMatrix(d, g), times);
  assert.ok(fitted > 0.8 * d.n && finite(tau) === fitted, `${fitted} of ${d.n} stations fitted`);
});

test("#4107 EM > Borehole EM > Add layers: one layer per component, with rows on the matched hole", () => {
  const r = readDownholeEm(fixture("dhem_maxwell_SYNTHETIC.tem"), "dhem_maxwell_SYNTHETIC.tem");
  assert.ok(r.holes.length > 0 && r.nch > 0, "a hole and its channels read");
  const ids = r.holes.map((h) => h.id), match = Object.fromEntries(matchEmHoles(ids, ids).map((m) => [m.id, m]));
  assert.ok(ids.every((id) => match[id]?.hole === id), "the hole matched to the project's hole of the same id");
  const ch = 1; // the first channel (the pane opens on its default; any channel has rows)
  for (const c of Object.keys(r.holes[0].comps)) {
    const rows = emLayerRows(r.holes, c, ch, (h) => h.id);
    assert.ok(rows.length > 0 && rows.every((q) => q.hole_id && Number.isFinite(q.value)), `component ${c}: ${rows.length} rows`);
  }
});

test("#4107 MT / AMT > Import soundings: the Niblett-Bostick points the button adds", () => {
  const parsed = [1, 2, 3, 4, 5].map((k) => parseEdi(fixture(`mt_SYNTHETIC_${k}.edi`), `mt_SYNTHETIC_${k}.edi`));
  const toXY = (lon, lat) => ({ x: 500000 + (lon - Math.round(lon)) * 80000, y: 6e6 + (lat - Math.round(lat)) * 111000 }); // any metric placement
  const st = ediStations(parsed, toXY);
  assert.equal(st.length, 5);
  const { rows } = bostickPoints(st, "MT SYNTHETIC");
  assert.ok(rows.length >= 5 * 5 && rows.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z) && Number.isFinite(q.value)), `${rows.length} points`);
});

test("#4107 IP / Resistivity > Import line: readings and resistivities, the line the button keeps", () => {
  const a = 25, rows = [];
  for (let s = 0; s < 10; s++) for (let n = 1; n <= 4; n++) rows.push({ A: s * a, B: (s + 1) * a, M: (s + 1 + n) * a, N: (s + 2 + n) * a, RHO: 100 + s, IP: 5 + n });
  const map = guessDcipColumns(Object.keys(rows[0]));
  const p = parseDcipRows(rows, map);
  assert.equal(p.readings.length, 40);
  assert.ok(p.rho.every(Number.isFinite) && p.ip.every(Number.isFinite));
});

test("#4107 Point survey > Import survey .xyz: rows from a Geosoft line file", () => {
  const text = ["/ synthetic", "/  X  Y  MAG", "Line 10", ...Array.from({ length: 30 }, (_, k) => `${500000 + k * 10} 6250000 ${50000 + Math.sin(k / 5) * 20}`), "Line 20", ...Array.from({ length: 30 }, (_, k) => `${500000 + k * 10} 6250100 ${50000 + Math.cos(k / 5) * 20}`)].join("\n");
  const r = parseXYZ(text);
  const rows = r.rows || r.points || [];
  assert.ok(rows.length === 60, `${rows.length} rows`);
});
