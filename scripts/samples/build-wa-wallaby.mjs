// TASKS.csv #5457 — builds sample_data/wa_wallaby/ from one open-file report (A124711) of the Western Australian WAMEX mineral drillhole
// database (DEMIRS, CC BY 4.0): underground diamond drilling of the Wallaby gold deposit, one block of holes fanned from the mine levels.
// The input is the report's tables as exported from the database: DHSurvey / DHGeology / DHGeochemistry.csv (the database's own tables),
// all/geologyattr.clean.csv and all/geochemattr.clean.csv (one row a value: parent_id, column, value), a124711/collarattr.long.csv
// (the company's collar columns) and holes.json (hole id, position, depth per collar). Nothing is invented.
//
//   node scripts/samples/build-wa-wallaby.mjs "<path to that export folder>"
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import Papa from "papaparse";

const src = process.argv[2];
if (!src || !existsSync(src)) { console.error("usage: node scripts/samples/build-wa-wallaby.mjs <path to the export folder>"); process.exit(1); }
const out = path.resolve("sample_data/wa_wallaby");
mkdirSync(out, { recursive: true });
const each = (p, fn) => Papa.parse(readFileSync(path.join(src, p), "utf8").replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true, step: (r) => fn(r.data) });
const txt = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const num = (v) => { const s = txt(v); const n = Number(s); return s !== "" && Number.isFinite(n) ? n : null; };
const dp = (v, d = 2) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const write = (name, header, rows) => {
  const body = rows.map((r) => header.map((h) => { const s = String(r[h] ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(","));
  writeFileSync(path.join(out, name), [header.join(","), ...body].join("\n") + "\n");
  console.log(`${name}: ${rows.length} rows`);
};

// The block: underground holes collared in this 160 x 140 m, 100 m high box (MGA94 zone 51, the company's elevations).
const BOX = { x: [432340, 432500], y: [6807180, 6807320], z: [-820, -720] };
const inside = (v, [a, b]) => v >= a && v <= b;
const all = JSON.parse(readFileSync(path.join(src, "holes.json"), "utf8"));
const holes = new Map(Object.entries(all).filter(([, h]) => h.hole.includes("UD") && inside(h.e, BOX.x) && inside(h.n, BOX.y) && inside(h.rl, BOX.z))
  .map(([id, h]) => [Number(id), h]));
const order = [...holes].sort((a, b) => a[1].hole.localeCompare(b[1].hole));
const rank = new Map(order.map(([id], i) => [id, i]));
const byHole = (a, b) => rank.get(a.id) - rank.get(b.id) || a.from - b.from || a.to - b.to;

write("collars.csv", ["hole_id", "x", "y", "z", "length", "hole_type", "epsg"],
  order.map(([, h]) => ({ hole_id: h.hole, x: dp(h.e), y: dp(h.n), z: dp(h.rl), length: dp(h.depth), hole_type: h.type === "DD" ? "UG diamond" : h.type, epsg: 28351 }))); // UG: every hole is about 1.2 km below the ground, so none is offered to build it from

// survey: the database's stations. The company's collar column is Azimuth_TRUE and the first station of every hole equals it, so the
// column is written as azimuth_true and GeoStrix turns it to grid north on import. Dips: negative down, positive for upholes.
const stations = [];
each("DHSurvey.csv", (r) => {
  const id = Number(r.CollarId);
  if (holes.has(id)) stations.push({ id, from: dp(num(r.Depth)), to: 0, azimuth_true: dp(num(r.Azimuth)), dip: dp(num(r.Dip)) });
});
write("survey.csv", ["hole_id", "depth", "azimuth_true", "dip"],
  stations.filter((s) => s.from != null && s.azimuth_true != null && s.dip != null).sort(byHole).map((s) => ({ ...s, hole_id: holes.get(s.id).hole, depth: s.from })));

const table = (core, attrs) => {
  const rows = new Map();
  each(core, (r) => { const id = Number(r.CollarId); if (holes.has(id)) rows.set(Number(r.Id), { id, file: r.MRTFileId, from: dp(num(r.FromDepth)), to: dp(num(r.ToDepth)), sample: txt(r.CompanySampleId), a: {} }); });
  each(attrs, (r) => { const row = rows.get(Number(r.parent_id)); if (row) row.a[r.column] = txt(r.value); });
  return [...rows.values()].sort(byHole).map((r) => ({ ...r, hole_id: holes.get(r.id).hole }));
};
const geology = table("DHGeology.csv", "all/geologyattr.clean.csv");
const interval = (r) => r.from != null && r.to != null && r.to > r.from;

// Comments: read one by one for names (163 distinct in this block). One is left out whole: a word in it could be a nickname.
const comment = (s) => (/\broxys\b/i.test(s) ? "" : s);

// lithology: the company's codes as logged. NPRC (pre-collar) and NLST (core lost or thrown out) are not rock and are left out.
const NOT_ROCK = new Set(["NPRC", "NLST", "NAVI"]);
write("litho.csv", ["hole_id", "from", "to", "lithology", "lithology2", "description"],
  geology.filter((r) => interval(r) && r.a.Lithology1 && !NOT_ROCK.has(r.a.Lithology1))
    .map((r) => ({ ...r, lithology: r.a.Lithology1, lithology2: r.a.Lithology2, description: comment(r.a.GeolComments || "") })));
write("alt.csv", ["hole_id", "from", "to", "assemblage", "intensity"],
  geology.filter((r) => interval(r) && r.a.Alt1_Mineral).map((r) => ({ ...r, assemblage: r.a.Alt1_Mineral, intensity: r.a.Alt1_Intensity })));
write("mnlgy.csv", ["hole_id", "from", "to", "mineral", "amount"],
  geology.filter((r) => interval(r) && r.a.Min1_Type).map((r) => ({ ...r, mineral: r.a.Min1_Type, amount: r.a.Min1_Amount })));
write("geotech.csv", ["hole_id", "from", "to", "rqd_pct", "recovery_pct"],
  geology.filter((r) => interval(r) && num(r.a.RQD) != null).map((r) => ({ ...r, rqd_pct: num(r.a.RQD), recovery_pct: num(r.a.gtRecovery) })));

// oriented core. The database holds the structure rows twice (the geology file repeats the structure file): the structure file's
// rows only, told apart by the file they came in (MRTFileId).
const STRUCTURE_FILE = "145895";
const structures = geology.filter((r) => r.file === STRUCTURE_FILE && r.from != null && num(r.a.Struc1_Alpha) != null);
// beta is measured from the bottom-of-hole line: kept only where the company marked one (BOT), blank elsewhere
write("structure.csv", ["hole_id", "depth_m", "structure_type", "alpha", "beta", "comment"], structures.map((r) => ({
  hole_id: r.hole_id, depth_m: r.from, structure_type: r.a.Struc1_Type || "UNSPECIFIED", alpha: num(r.a.Struc1_Alpha),
  beta: /^BOT/.test(r.a.OrientationLine || "") ? num(r.a.Struc1_Beta) : null, comment: comment(r.a.StrucComments || ""),
})));

// gold, one value a sample: each sample was analysed by one method (AA26, FA25 or ICP22), so the three columns are joined; "<0.01" and
// ">100" are kept as the laboratory wrote them. Samples with no result are left out.
const METHODS = ["Au_Au_AA26_ppm", "Au_Au_ICP22_ppm", "Au_FA25_ppm"];
const assays = table("DHGeochemistry.csv", "all/geochemattr.clean.csv")
  .map((r) => ({ ...r, sample_id: r.sample, Au_ppm: METHODS.map((m) => r.a[m]).find((v) => v) || "" }))
  .filter((r) => interval(r) && r.Au_ppm);
write("assays.csv", ["hole_id", "from", "to", "sample_id", "Au_ppm"], assays);
console.log(`holes ${holes.size}, done -> ${out}`);
