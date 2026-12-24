// TASKS.csv #5649 — overlapping log rows of one unit in a hole (two rows over the same metres) are two intercepts to the vein run: mergeTouchingIntervals joins
// only back-to-back rows. How many units of the samples have such rows, and the solids as the app builds them today against overlapping rows joined.
// It changes nothing in the app and prints counts and sizes, no hole ids and no depths.
//   node scripts/studies/vein-overlaps.mjs [--json file]      (BC samples: GEOSTRIX_BC_SAMPLES, or the app's own folder)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Papa from "papaparse";
import { buildVeinModel } from "../../src/lib/vein.js";
import { veinVolumeParts } from "../../src/lib/veinExtent.js";
import { desurveyHole, pointOnTrace } from "../../src/lib/desurvey.js";
import { mergeTouchingIntervals } from "../../src/lib/viewer/intervals.js";
import { sheetedPlanes, foldTest, normalOf } from "../../src/lib/sheetedPlanes.js";
import { isNotLogged } from "../../src/lib/notLogged.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../sample_data"), BC = process.env.GEOSTRIX_BC_SAMPLES || path.join(process.env.APPDATA || "", "GeoStrix/sample_data");
const num = (x) => (x === "" || x == null ? NaN : Number(x)), median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const dirs = [["root sample", ROOT], ...[ROOT, BC].filter(fs.existsSync).flatMap((r) => fs.readdirSync(r).filter((d) => fs.existsSync(path.join(r, d, "collars.csv"))).map((d) => [d, path.join(r, d)]))].filter(([n], i, a) => a.findIndex((x) => x[0] === n) === i);

function load(dir) {
  const read = (f) => (fs.existsSync(path.join(dir, f)) ? Papa.parse(fs.readFileSync(path.join(dir, f), "utf8").replace(/^\ufeff/, ""), { header: true, skipEmptyLines: true }).data : []);
  const survey = Map.groupBy(read("survey.csv").map((r) => ({ hole_id: r.hole_id, depth: num(r.depth), azimuth: num(r.azimuth || r.azimuth_grid || r.azimuth_true), dip: -num(r.dip) })).filter((r) => [r.depth, r.azimuth, r.dip].every(Number.isFinite)), (r) => r.hole_id); // written down as negative
  const traces = new Map();
  for (const c of read("collars.csv")) { const k = { hole_id: c.hole_id, x: num(c.x), y: num(c.y), z: num(c.z), length: num(c.length) }; if (![k.x, k.y, k.z, k.length].every(Number.isFinite)) continue; const own = survey.get(c.hole_id), p = desurveyHole(k, own?.length ? own : [{ hole_id: c.hole_id, depth: 0, azimuth: num(c.azimuth || 0), dip: num(c.dip) ? -num(c.dip) : 90 }]); if (p.length > 1) traces.set(c.hole_id, p); }
  const rows = (f, ...ks) => read(f).map((r) => ({ hole_id: r.hole_id, from: num(r.from), to: num(r.to), value: ks.map((k) => r[k]).find((v) => v) })).filter((r) => r.to > r.from && r.value && !isNotLogged(r.value) && traces.has(r.hole_id));
  return { traces, litho: rows("litho.csv", "lithology"), vein: [...rows("vein.csv", "type"), ...rows("veins.csv", "vein_type")] };
}

// the rule tried: rows that touch OR overlap are one, down to the deeper end (a row inside another never shortens it)
export function mergeOverlapping(rows) {
  const out = [];
  for (const list of Map.groupBy(rows, (r) => r.hole_id).values()) { let cur = null; for (const r of [...list].sort((a, b) => a.from - b.from)) { if (cur && r.from - cur.to < 1e-3) { cur.to = Math.max(cur.to, r.to); continue; } if (cur) out.push(cur); cur = { ...r }; } if (cur) out.push(cur); }
  return out;
}
const key = (l) => l.map((r) => `${r.hole_id}|${r.from}|${r.to}`).sort().join(";");

// as modellingRuns.js runVeinModel lands a unit, with nothing typed and no oriented core -> { refused } | { dip, dipDir, normal, thick, volume, sheets, dropped }
function solidOf(traces, merged) {
  const used = merged.map((r) => { const t = traces.get(r.hole_id), a = pointOnTrace(t, r.from), b = pointOnTrace(t, r.to); return a && b ? { holeId: r.hole_id, from: r.from, to: r.to, hw: a, fw: b } : null; }).filter(Boolean);
  const perHole = used.length / new Set(used.map((i) => i.holeId)).size;
  let model; try { model = buildVeinModel(used); } catch (e) { return { refused: e.attitude ? "asks the attitude" : "cannot build", perHole }; }
  const mids = used.map((i) => ({ x: (i.hw.x + i.fw.x) / 2, y: (i.hw.y + i.fw.y) / 2, z: (i.hw.z + i.fw.z) / 2 })), N = normalOf(model.plane.dip, model.plane.dipDir);
  let runs = [{ m: model, used, rms: model.plane.rmsOffPlane }];
  if (!foldTest(mids, N).folded) {
    const flat = (u) => buildVeinModel(u, { cellSize: model.grid.cellSize, searchRadius: model.grid.searchRadius, dip: model.plane.dip, dipDir: model.plane.dipDir, planar: true });
    const sh = sheetedPlanes(mids, { normal: N, gapM: Math.max(15, 4 * (model.thickness.trueMean || 0)), minPoints: 1 }), sheets = sh.ok ? sh.sets[0].sheets : [];
    try { runs = sheets.length > 1 ? sheets.map((s) => { const u = s.ids.map((i) => used[i]); return { m: flat(u), used: u, rms: s.rms }; }) : [{ m: flat(used), used, rms: model.plane.rmsOffPlane }]; } catch { return { refused: "cannot build", perHole }; }
  }
  const kept = runs.filter((r) => !(r.rms > 10 * Math.max(r.m.thickness.trueMean || 0, 0.5)) && r.used.length / new Set(r.used.map((i) => i.holeId)).size <= 2.5);
  if (!kept.length) return { refused: "a vein set", perHole };
  const n = kept.reduce((s, r) => s + r.used.length, 0);
  return { dip: model.plane.dip, dipDir: model.plane.dipDir, normal: N, search: model.grid.searchRadius, thick: kept.reduce((s, r) => s + r.m.thickness.trueMean * r.used.length, 0) / n, volume: kept.reduce((s, r) => s + veinVolumeParts(r.m).total, 0), sheets: kept.length, dropped: runs.length - kept.length, perHole, parts: runs.map((r) => ({ kept: kept.includes(r), intercepts: r.used.length, holes: new Set(r.used.map((i) => i.holeId)).size, thick: +r.m.thickness.trueMean.toFixed(2), m3: Math.round(veinVolumeParts(r.m).total), rms: +(r.rms ?? 0).toFixed(1) })) };
}

const all = [], json = process.argv.indexOf("--json");
let units = 0;
for (const [name, dir] of dirs) {
  const s = load(dir); let k = 0;
  for (const layer of ["vein", "litho"]) for (const rows of Map.groupBy(s[layer], (r) => r.value).values()) {
    units++; k++;
    const now = mergeTouchingIntervals(rows), then = mergeOverlapping(rows); if (key(now) === key(then)) continue;
    const holes = new Set(then.map((r) => r.hole_id)).size, narrow = layer === "vein" || (holes >= 3 && then.length <= 2.5 * holes && median(then.map((r) => r.to - r.from)) <= 12);
    // what kind: the same row twice, one inside another, or a part shared
    let twice = 0, inside = 0, part = 0; for (const l of Map.groupBy(rows, (r) => r.hole_id).values()) { let end = null, last = null; for (const r of [...l].sort((a, b) => a.from - b.from || a.to - b.to)) { if (end != null && r.from < end - 1e-3) { if (last.from === r.from && last.to === r.to) twice++; else if (r.to <= end || r.from === last.from) inside++; else part++; } end = Math.max(end ?? r.to, r.to); last = r; } }
    const u = { unit: `${name} ${layer} ${k}`, layer, narrow, holes, now: now.length, then: then.length, twice, inside, part };
    all.push(u); if (!narrow) continue;
    u.a = solidOf(s.traces, now); u.b = solidOf(s.traces, then);
    const pct = (x, y) => Math.round((100 * (y - x)) / x), A = u.a, B = u.b;
    if (!A.refused && !B.refused) { u.turn = (Math.acos(Math.min(1, Math.abs(A.normal.reduce((s, x, i) => s + x * B.normal[i], 0)))) * 180) / Math.PI; u.thick = pct(A.thick, B.thick); u.volume = pct(A.volume, B.volume); }
  }
}
const show = (r) => (r.refused ? `refused (${r.refused}, ${r.perHole.toFixed(1)} a hole)` : `${r.dip.toFixed(0)}/${r.dipDir.toFixed(0)}, ${r.thick.toFixed(2)} m, ${Math.round(r.volume).toLocaleString("en")} m3, ${r.sheets} sheet(s)${r.dropped ? ` (${r.dropped} left out)` : ""}, Search ${r.search.toFixed(0)}; each: ${r.parts.map((p) => `${p.intercepts} in ${p.holes} holes ${p.thick} m ${p.m3} m3${p.kept ? "" : ` LEFT OUT (${p.rms} m off)`}`).join(", ")}`);
console.log(`${dirs.length} samples, ${units} logged codes; with overlapping rows: ${all.length} (${all.filter((u) => u.layer === "vein").length} vein codes, ${all.filter((u) => u.layer === "litho").length} lithology codes, of which narrow as a vein: ${all.filter((u) => u.layer === "litho" && u.narrow).length})`);
for (const u of all) console.log(`\n${u.unit}: ${u.holes} holes, intercepts ${u.now} -> ${u.then}; rows twice ${u.twice}, one inside another ${u.inside}, part shared ${u.part}${u.narrow ? `\n  today:  ${show(u.a)}\n  joined: ${show(u.b)}${u.volume == null ? "" : `\n  turned ${u.turn.toFixed(1)} degrees, thickness ${u.thick} %, volume ${u.volume} %`}` : " [not narrow: not built]"}`);
if (json > 0) fs.writeFileSync(process.argv[json + 1], JSON.stringify(all));
