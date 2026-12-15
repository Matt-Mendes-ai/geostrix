// TASKS.csv #5015 (Codex audit 33, GS-362) — the saved stereonet said the domain and the type but not the area, the boundary, the 3D-view
// restriction or the quality limit, so two different selections of equal size read the same; and its key listed every type of the source,
// even ones a filter had removed. The caption now has a Selection line (with the boundary's extent), and the key lists the types plotted.
// Synthetic readings and boundary.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectionLine, plottedTypes } from "../src/lib/stereonetGroups.js";
import { typeEntries } from "../src/lib/stereonetTypes.js";
import { stereonetFurniture } from "../src/lib/figureFurniture.js";

const picks = [
  { dip: 60, azimuth: 90, value: "Vein", group: "North" }, { dip: 62, azimuth: 92, value: "Vein", group: "North" },
  { dip: 40, azimuth: 200, value: "Fault", group: "South" }, { dip: 42, azimuth: 205, value: "Fault", group: "South" },
  { alpha: 30, value: "Joint", group: "South" }, // alpha only: not plotted
];
const list = typeEntries(picks);
const fig = (rows, selection) => stereonetFurniture({ view: "stereonet", plotted: rows.length, filtered: rows.length, total: picks.length, source: "surface", typeFilter: "all", stats: null, selection,
  types: plottedTypes(rows, list).map((t) => ({ label: t.label, color: "#000" })) });

test("two equal-count areas with different types and a quality limit: different captions, each key its own plotted types", () => {
  const north = picks.filter((p) => p.group === "North"), south = picks.filter((p) => p.group === "South");
  const ring = [[{ x: 500000, y: 6100000 }, { x: 500400, y: 6100000 }, { x: 500400, y: 6100300 }, { x: 500000, y: 6100300 }]];
  const sN = selectionLine({ area: "North", viewOnly: false, qualityMax: "2", qualityLayer: "OriQ" });
  const sS = selectionLine({ area: "South", boundary: { name: "Claim A", polylines: ring }, viewOnly: true, qualityMax: "" });
  assert.equal(sN, "Selection: area North; orientation quality ≤ 2 (OriQ)");
  assert.equal(sS, "Selection: area South; inside boundary Claim A (E 500000-500400, N 6100000-6100300); readings in the 3D view only");
  const a = fig(north, sN), b = fig(south, sS);
  assert.notDeepEqual(a.caption, b.caption);
  assert.ok(a.caption.includes(sN) && b.caption.includes(sS));
  assert.deepEqual(a.keys, []); // one type plotted: no key
  assert.deepEqual(plottedTypes(south, list).map((t) => t.label), ["Fault"]); // the alpha-only Joint is not on the net
  assert.deepEqual(plottedTypes(picks, list).map((t) => t.label), ["Fault", "Vein"]);
  assert.equal(selectionLine({ area: "all", viewOnly: false, qualityMax: "" }), null);
});

test("wired: the export passes the selection and the plotted types", () => {
  const m = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.match(m, /selection: selectionLine\(\{ area: areaFilter, boundary: \(locate\?\.boundaries \|\| \[\]\)\.find\(\(b\) => b\.id === boundaryId\) \|\| null, viewOnly: viewOnly && !!locate\?\.inView, qualityMax: oriLayer \? qualityMax : "", qualityLayer: oriLayer\?\.name \}\),/);
  assert.match(m, /types: plottedTypes\(cut \? cut\.rows : filtered, typeList\)\.map\(\(t\) => \(\{ label: t\.label, color: colorForStructure\(t\.label\) \}\)\),/);
});
