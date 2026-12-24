// TASKS.csv #5456 — writes sample_data/qc_rouyn_noranda/litho.csv from the province's "Forage diamant" file (SIGEOM, CC BY 4.0, the Sondages
// dataset on Données Québec; encoding windows-1252) for the holes of the sample's collars.csv. The rocks stay SIGEOM's own codes: the main
// (first) code and the whole entry beside it. No rock names are written.
//
//   node scripts/samples/build-qc-rouyn-logs.mjs "<Forage diamant.csv>"
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import { logIntervals } from "./sigeomLogs.mjs";

const [src] = process.argv.slice(2);
if (!src || !existsSync(src)) { console.error('usage: node scripts/samples/build-qc-rouyn-logs.mjs "<Forage diamant.csv>"'); process.exit(1); }
const out = path.resolve("sample_data/qc_rouyn_noranda");
const collars = Papa.parse(readFileSync(path.join(out, "collars.csv"), "utf8"), { header: true, skipEmptyLines: true }).data;
const records = new Map(Papa.parse(new TextDecoder("windows-1252").decode(readFileSync(src)), { header: true, skipEmptyLines: true }).data.map((r) => [`FD-${r.NUMR_FORG}`, r]));

const rows = [], codes = new Set();
let logged = 0, left = 0, noCode = 0, past = 0, short = 0, metres = 0;
for (const c of collars) {
  const r = records.get(c.hole_id);
  if (!r) throw new Error(`${c.hole_id} is not in the province's file`);
  const log = logIntervals(r), length = Number(c.length);
  left += log.left;
  if (!log.rows.length) continue;
  logged++;
  const end = log.rows[log.rows.length - 1].to;
  if (end > length + 0.5) past++; else if (end < length - 1) short++;
  for (const u of log.rows) {
    if (u.code) codes.add(u.code); else noCode++;
    metres += u.to - u.from;
    rows.push([c.hole_id, u.from, u.to, u.code, u.text]);
  }
}
writeFileSync(path.join(out, "litho.csv"), Papa.unparse({ fields: ["hole_id", "from", "to", "lithology", "description"], data: rows }, { newline: "\n" }) + "\n");
console.log(`litho.csv: ${rows.length} intervals in ${logged} of ${collars.length} holes, ${metres.toFixed(0)} m, ${codes.size} main codes`);
console.log(`  ${left} unit(s) left out (depth not below the one above), ${noCode} with no main code, ${past} log(s) past the hole's end, ${short} log(s) ending more than 1 m short of it`);
