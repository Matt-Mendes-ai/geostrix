// TASKS.csv #5296 (core and RC chip-tray photos along holes) — phase 1, the name side. "Each company has their own format" (Matt, 2026-12-20), so the pattern and the
// table are the MAIN paths: from a folder listing GeoStrix splits the names into fields, offers the likely pattern with three example parses, and never guesses silently.
// Synthetic names only (no real core photo set was seen): underscores, dashes, spaces, zero-padded boxes, decimal commas, project-code prefixes, dry / wet labels.
import test from "node:test";
import assert from "node:assert/strict";
import { relativeTime, timeMs } from "./helpers/loadRobust.mjs";
import { applyTemplate, applyTemplates, templateCheck, templateFromParts, guessTemplate, parseNumber, normHole, holeMatch } from "../src/lib/corePhotos/names.js";
import { classifyFiles, buildFromTemplates, guessTableMapping, rowsFromTable, joinBoxTable, analyseIntervals, itemsOf, mergeItems } from "../src/lib/corePhotos/records.js";

const HOLES = ["DDH-014", "DDH-015", "RC-22-005", "BXP22-003", "2301", "DDH-120"];

test("numbers: a decimal point or a decimal comma, zero padding is only padding", () => {
  assert.equal(parseNumber("120.5"), 120.5); assert.equal(parseNumber("120,5"), 120.5); assert.equal(parseNumber("007"), 7); assert.equal(parseNumber("0"), 0);
  assert.equal(parseNumber("12a"), null); assert.equal(parseNumber(""), null); assert.equal(parseNumber(undefined), null);
});

test("a pattern is a template of fields: {hole} {from} {to} {box} {label} {skip}, never a regular expression", () => {
  assert.deepEqual(templateCheck("{hole}_{from}_{to}"), { ok: true, fields: ["hole", "from", "to"] });
  assert.equal(templateCheck("{hole}_{from}").ok, false, "a from without a to is not a depth interval");
  assert.match(templateCheck("{hole}_{from}_{to}_{colour}").error, /colour/, "an unknown field is named");
  assert.equal(templateCheck("{from}_{to}", { holeFromFolder: true }).ok, true);
  assert.equal(templateCheck("{from}_{to}").ok, false, "no hole name anywhere");
  assert.equal(templateCheck("{hole}_{box}").ok, true, "a box number is enough when a table gives its depths");
  assert.equal(templateCheck("").ok, false);
  assert.equal(templateCheck("(.*)_[0-9]+").ok, false, "regular expressions are not read");
});

test("the named styles: underscores, dashes, spaces, zero-padded boxes, decimal commas, a project code in front, dry / wet", () => {
  const cases = [
    ["{hole}_{from}_{to}", "DDH-014_120.5_126.0.jpg", { hole: "DDH-014", from: 120.5, to: 126 }],
    ["{hole} {from}-{to}m", "DDH-014 120.5-126.0m.jpg", { hole: "DDH-014", from: 120.5, to: 126 }],
    ["{skip}_{hole}_Box{box}_{from}_{to}", "PRJ12_DDH-014_Box007_120.5_126.0.jpg", { hole: "DDH-014", box: "007", from: 120.5, to: 126 }],
    ["{hole}_{from}_{to}", "DDH-014_120,5_126,0.jpg", { hole: "DDH-014", from: 120.5, to: 126 }],
    ["{hole}_{from}_{to}_{label}", "DDH-014_120.5_126.0_wet.JPG", { hole: "DDH-014", from: 120.5, to: 126, label: "wet" }],
    ["{hole} Box {box} {from}-{to}", "BXP22-003 Box 12 45.20-48.60.png", { hole: "BXP22-003", box: "12", from: 45.2, to: 48.6 }],
    ["{hole}-{from}-{to}", "RC-22-005-0-20.jpeg", { hole: "RC-22-005", from: 0, to: 20 }],
    ["{hole}_{from}_{to}", "2301_45_48.jpg", { hole: "2301", from: 45, to: 48 }],
  ];
  for (const [tpl, name, want] of cases) {
    const got = applyTemplate(tpl, name);
    assert.ok(got, `${tpl} on ${name}`);
    for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], `${tpl} on ${name}: ${k}`);
  }
  assert.equal(applyTemplate("{hole}_{from}_{to}", "notes.jpg"), null, "a name that does not fit is not forced to");
  assert.equal(applyTemplate("{hole}_{from}_{to}", "DDH-014_120.5_126.0.txt"), null, "only picture types are read");
});

test("a pattern may reach into folders, or take the hole name from the folder", () => {
  assert.equal(applyTemplate("{hole}/{from}-{to}", "DDH-014/120.5-126.0.jpg").hole, "DDH-014");
  assert.equal(applyTemplate("{hole}/{from}-{to}", "tray/DDH-014/120.5-126.0.jpg"), null, "a pattern with a folder in it starts at the photo folder");
  const f = applyTemplate("{from}-{to}", "tray/DDH-014/120.5-126.0.jpg", { holeFromFolder: true });
  assert.deepEqual([f.hole, f.from, f.to], ["DDH-014", 120.5, 126]);
  assert.equal(applyTemplate("{from}-{to}", "120.5-126.0.jpg", { holeFromFolder: true }).hole, "", "a photo at the top has no folder to name a hole");
});

test("a hole name may hold the separators of the pattern (DDH_014 in {hole}_{from}_{to})", () => {
  const g = applyTemplate("{hole}_{from}_{to}", "DDH_014_120.5_126.0.jpg");
  assert.deepEqual([g.hole, g.from, g.to], ["DDH_014", 120.5, 126]);
});

test("hole names match the collars regardless of case and separators; a zero-padding difference is only SUGGESTED, never applied", () => {
  assert.equal(normHole("DDH-014"), normHole("ddh_014")); assert.equal(normHole("DDH 014"), normHole("DDH014"));
  assert.deepEqual(holeMatch("ddh014", HOLES), { id: "DDH-014", how: "same name" });
  assert.deepEqual(holeMatch("DDH14", HOLES), { id: null, suggest: "DDH-014" }, "DDH14 looks like DDH-014: the person decides");
  assert.deepEqual(holeMatch("XYZ-1", HOLES), { id: null, suggest: null });
  assert.deepEqual(holeMatch("DDH-014", HOLES), { id: "DDH-014", how: "exact" });
});

// ---- the guess: from a folder listing, never silent: a template, three example parses, how many files it fits, what it could not read
const listing = (names) => names.map((rel) => ({ rel, size: 3_900_000, mtime: 1 }));

test("guess: the template is read from the names, with the collars telling which letters and digits are the hole", () => {
  const names = ["DDH-014_120.5_126.0.jpg", "DDH-014_126.0_132.0.jpg", "DDH-015_0_6.jpg", "DDH-015_6_12.jpg", "DDH-120_0_3.5.jpg", "DDH-014_132_138.jpg"];
  const g = guessTemplate(names, HOLES);
  assert.equal(g.template, "{hole}_{from}_{to}"); assert.equal(g.sure, true);
  assert.equal(g.examples.length, 3); assert.deepEqual(g.examples[0].parsed.hole, "DDH-014");
  assert.deepEqual([g.fits, g.of], [6, 6]);
});

test("guess: a project code in front, a literal word, a zero-padded box, a unit and a dry / wet label", () => {
  const names = []; for (let b = 1; b <= 8; b++) for (const w of ["dry", "wet"]) names.push(`PRJ12_DDH-01${b % 2 ? 4 : 5}_Box${String(b).padStart(3, "0")}_${(b - 1) * 6}.0-${b * 6}.0m_${w}.jpg`);
  const g = guessTemplate(names, HOLES);
  assert.equal(g.template, "{skip}_{hole}_Box{box}_{from}-{to}m_{label}");
  const p = applyTemplate(g.template, names[0]);
  assert.deepEqual([p.hole, p.box, p.from, p.to, p.label], ["DDH-014", "001", 0, 6, "dry"]);
});

test("guess: decimal commas and spaces", () => {
  const names = ["DDH-014 120,5 126,0.jpg", "DDH-014 126,0 132,0.jpg", "DDH-015 0,0 6,0.jpg", "DDH-015 6,0 12,0.jpg"];
  const g = guessTemplate(names, HOLES);
  assert.equal(g.template, "{hole} {from} {to}");
  assert.deepEqual([applyTemplate(g.template, names[0]).from, applyTemplate(g.template, names[0]).to], [120.5, 126]);
});

test("guess: a hole with dashes inside, a folder level, and photos named by depth only inside a folder per hole", () => {
  const g1 = guessTemplate(["RC-22-005-0-20.jpg", "RC-22-005-20-40.jpg", "RC-22-005-40-60.jpg"], HOLES);
  assert.equal(g1.template, "{hole}-{from}-{to}");
  const g2 = guessTemplate(["DDH-014/0-6.jpg", "DDH-014/6-12.jpg", "DDH-015/0-6.jpg", "DDH-015/6-12.jpg"], HOLES);
  assert.equal(g2.holeFromFolder, true); assert.equal(g2.template, "{from}-{to}");
  const g3 = guessTemplate(["tray/DDH-014/120.5-126.0.jpg", "tray/DDH-014/126.0-132.0.jpg", "tray/DDH-015/0-6.jpg"], HOLES);
  assert.equal(g3.holeFromFolder, true); assert.equal(g3.template, "{from}-{to}");
});

test("guess: without collars it still offers a template, but it says it could not check the hole (sure: false)", () => {
  const g = guessTemplate(["DDH-014_120.5_126.0.jpg", "DDH-014_126.0_132.0.jpg", "DDH-015_0_6.jpg"], []);
  assert.equal(g.template, "{hole}_{from}_{to}"); assert.equal(g.sure, false); assert.match(g.why, /collars/i);
});

test("guess: names that carry a box number and no depths give a box pattern and say a table is needed; nothing is invented", () => {
  const g = guessTemplate(["DDH-014_Box_001.jpg", "DDH-014_Box_002.jpg", "DDH-015_Box_001.jpg"], HOLES);
  assert.equal(g.template, "{hole}_Box_{box}"); assert.equal(g.needsTable, true);
  const g2 = guessTemplate(["Box_001.jpg", "Box_002.jpg", "Box_003.jpg"], HOLES);
  assert.equal(g2.template, "Box_{box}"); assert.equal(g2.needsTable, true);
  const g3 = guessTemplate(["IMG_20240612_0931.jpg", "IMG_20240612_0932.jpg"], HOLES);
  assert.equal(g3.template, ""); assert.equal(g3.fits, 0, "camera names say nothing about holes or depths");
});

test("guess: a mixed set gives the main pattern and says how many files it left over", () => {
  const names = ["DDH-014_120.5_126.0.jpg", "DDH-014_126.0_132.0.jpg", "DDH-015_0_6.jpg", "DDH-015_6_12.jpg", "RC22005 0 to 20.jpg"];
  const g = guessTemplate(names, HOLES);
  assert.equal(g.template, "{hole}_{from}_{to}"); assert.deepEqual([g.fits, g.of], [4, 5]); assert.deepEqual(g.left, ["RC22005 0 to 20.jpg"]);
});

// ---- the records: a status for every file, and a report of what the import is about to do
test("buildFromTemplates: every file gets a status; unsupported picture types are counted, not dropped silently", () => {
  const files = listing(["DDH-014_120.5_126.0.jpg", "DDH-014_126.0_132.0.JPG", "DDH-015_0_6.png", "DDH14_6_12.jpg", "XYZ_0_5.jpg", "DDH-014_9_3.jpg", "notes.txt", "DDH-014_132_138.heic", "DDH-014_138_144.tif", "scan.bmp", "DDH-120_zero_one.jpg"]);
  const { rows, report } = buildFromTemplates(classifyFiles(files), ["{hole}_{from}_{to}"], { holeIds: HOLES });
  const by = (rel) => rows.find((r) => r.rel === rel);
  assert.equal(by("DDH-014_120.5_126.0.jpg").status, "ok");
  assert.equal(by("DDH-014_126.0_132.0.JPG").status, "ok");
  assert.equal(by("DDH-015_0_6.png").status, "ok");
  assert.deepEqual([by("DDH14_6_12.jpg").status, by("DDH14_6_12.jpg").suggest], ["unknownHole", "DDH-014"]);
  assert.deepEqual([by("XYZ_0_5.jpg").status, by("XYZ_0_5.jpg").suggest], ["unknownHole", null]);
  assert.equal(by("DDH-014_9_3.jpg").status, "badDepth");
  assert.equal(by("DDH-120_zero_one.jpg").status, "noMatch");
  assert.equal(rows.length, 7, "only pictures GeoStrix can read get a row");
  assert.deepEqual([report.files, report.supported, report.convert, report.other, report.notPictures], [11, 7, 2, 1, 1]);
  assert.deepEqual([report.ok, report.unknownHole, report.badDepth, report.noMatch], [3, 2, 1, 1]);
});

test("buildFromTemplates: a second pattern reads the files the first one left; the first match wins", () => {
  const files = listing(["DDH-014_120.5_126.0.jpg", "RC22005 0 to 20.jpg", "RC22005 20 to 40.jpg"]);
  const { rows, report } = buildFromTemplates(classifyFiles(files), ["{hole}_{from}_{to}", "{hole} {from} to {to}"], { holeIds: HOLES });
  assert.deepEqual(rows.map((r) => [r.hole_id, r.from, r.to, r.tpl]), [["DDH-014", 120.5, 126, 0], ["RC-22-005", 0, 20, 1], ["RC-22-005", 20, 40, 1]]);
  assert.equal(report.ok, 3);
});

test("buildFromTemplates: names that match a collar by case and separators are matched and say so; aliases the person accepted are applied", () => {
  const files = listing(["ddh014_0_6.jpg", "DDH14_6_12.jpg"]);
  const a = buildFromTemplates(classifyFiles(files), ["{hole}_{from}_{to}"], { holeIds: HOLES });
  assert.deepEqual(a.rows.map((r) => [r.hole_id, r.status, r.how]), [["DDH-014", "ok", "same name"], [null, "unknownHole", undefined]]);
  const b = buildFromTemplates(classifyFiles(files), ["{hole}_{from}_{to}"], { holeIds: HOLES, aliases: { DDH14: "DDH-014" } });
  assert.deepEqual(b.rows.map((r) => [r.hole_id, r.status]), [["DDH-014", "ok"], ["DDH-014", "ok"]]);
});

test("buildFromTemplates: without collars the rows are kept as 'unchecked' so photos can come before the drilling", () => {
  const { rows, report } = buildFromTemplates(classifyFiles(listing(["DDH-014_0_6.jpg"])), ["{hole}_{from}_{to}"], { holeIds: [] });
  assert.equal(rows[0].status, "ok"); assert.equal(rows[0].hole_id, "DDH-014"); assert.equal(rows[0].unchecked, true); assert.equal(report.unchecked, 1);
});

test("a hole in a folder name is taken when the pattern says so", () => {
  const { rows } = buildFromTemplates(classifyFiles(listing(["tray/DDH-015/0-6.jpg", "tray/DDH-015/6-12.jpg"])), ["{from}-{to}"], { holeIds: HOLES, holeFromFolder: true });
  assert.deepEqual(rows.map((r) => [r.hole_id, r.from, r.to, r.status]), [["DDH-015", 0, 6, "ok"], ["DDH-015", 6, 12, "ok"]]);
});

// ---- the table route
test("a table: its columns are guessed from the headers and shown for the person to confirm", () => {
  assert.deepEqual(guessTableMapping(["Hole ID", "From (m)", "To (m)", "Photo file", "Box", "Type"]), { hole: 0, from: 1, to: 2, file: 3, box: 4, label: 5 });
  assert.deepEqual(guessTableMapping(["BHID", "depth_from", "depth_to", "filename"]), { hole: 0, from: 1, to: 2, file: 3, box: -1, label: -1 });
  assert.deepEqual(guessTableMapping(["a", "b"]), { hole: -1, from: -1, to: -1, file: -1, box: -1, label: -1 });
});

test("a table with file names: each row is a photo; a file the folder does not hold is said so", () => {
  const files = classifyFiles(listing(["a/IMG_001.jpg", "a/IMG_002.jpg"]));
  const table = [{ hole: "DDH-014", from: "0", to: "6", file: "IMG_001.jpg" }, { hole: "DDH-014", from: "6", to: "12", file: "a/IMG_002.jpg" }, { hole: "DDH-014", from: "12", to: "18", file: "IMG_099.jpg" }];
  const { rows, report } = rowsFromTable(table, files, { holeIds: HOLES });
  assert.deepEqual(rows.map((r) => [r.rel, r.status]), [["a/IMG_001.jpg", "ok"], ["a/IMG_002.jpg", "ok"], ["IMG_099.jpg", "noFile"]]);
  assert.deepEqual([report.ok, report.noFile], [2, 1]);
});

test("a table with box numbers and depths: photos named by box only get their hole and depths from the table", () => {
  const files = classifyFiles(listing(["Box_001.jpg", "Box_002.jpg", "Box_003.jpg", "Box_004.jpg"]));
  const parsed = buildFromTemplates(files, ["Box_{box}"], { holeIds: HOLES });
  const table = [{ hole: "DDH-014", box: "1", from: "0", to: "6" }, { hole: "DDH-014", box: "2", from: "6", to: "12" }, { hole: "DDH-015", box: "3", from: "0", to: "6" }];
  const { rows, report } = joinBoxTable(parsed.rows, table, { holeIds: HOLES });
  assert.deepEqual(rows.map((r) => [r.rel, r.hole_id, r.from, r.to, r.status]), [["Box_001.jpg", "DDH-014", 0, 6, "ok"], ["Box_002.jpg", "DDH-014", 6, 12, "ok"], ["Box_003.jpg", "DDH-015", 0, 6, "ok"], ["Box_004.jpg", null, null, null, "boxNotInTable"]]);
  assert.deepEqual([report.ok, report.boxNotInTable], [3, 1]);
});

test("box numbers that restart in every hole join on hole and box; a box number alone that is in the table twice is ambiguous, not guessed", () => {
  const files = classifyFiles(listing(["DDH-014_Box_1.jpg", "DDH-014_Box_2.jpg", "DDH-015_Box_1.jpg", "Box_1.jpg"]));
  const parsed = buildFromTemplates(files, ["{hole}_Box_{box}", "Box_{box}"], { holeIds: HOLES });
  const table = [{ hole: "DDH-014", box: "1", from: "0", to: "6" }, { hole: "DDH-014", box: "2", from: "6", to: "12" }, { hole: "DDH-015", box: "1", from: "0", to: "6" }];
  const { rows } = joinBoxTable(parsed.rows, table, { holeIds: HOLES });
  assert.deepEqual(rows.map((r) => [r.rel, r.hole_id, r.from, r.to, r.status]), [["DDH-014_Box_1.jpg", "DDH-014", 0, 6, "ok"], ["DDH-014_Box_2.jpg", "DDH-014", 6, 12, "ok"], ["DDH-015_Box_1.jpg", "DDH-015", 0, 6, "ok"], ["Box_1.jpg", null, null, null, "boxAmbiguous"]]);
});

test("box numbers compare as numbers: 007 in the name is 7 in the table", () => {
  const parsed = buildFromTemplates(classifyFiles(listing(["Box_007.jpg"])), ["Box_{box}"], { holeIds: HOLES });
  const { rows } = joinBoxTable(parsed.rows, [{ hole: "DDH-014", box: "7", from: "20", to: "26" }], { holeIds: HOLES });
  assert.deepEqual([rows[0].hole_id, rows[0].from, rows[0].to, rows[0].box], ["DDH-014", 20, 26, "007"]);
});

// ---- what the preview warns about, and what the project keeps
test("overlaps and gaps are found per hole and per label (a dry and a wet photo of one interval are not an overlap)", () => {
  const rows = [
    { hole_id: "DDH-014", from: 0, to: 6, label: "dry", status: "ok" }, { hole_id: "DDH-014", from: 0, to: 6, label: "wet", status: "ok" },
    { hole_id: "DDH-014", from: 6, to: 12, label: "dry", status: "ok" }, { hole_id: "DDH-014", from: 11, to: 17, label: "dry", status: "ok" },
    { hole_id: "DDH-014", from: 20, to: 26, label: "dry", status: "ok" },
    { hole_id: "DDH-015", from: 0, to: 6, label: "", status: "ok" }, { hole_id: "DDH-015", from: 6.2, to: 12, label: "", status: "ok" },
    { hole_id: "DDH-016", from: 3, to: 9, label: "", status: "unknownHole" },
  ];
  const a = analyseIntervals(rows, { gapOver: 0.5 });
  assert.deepEqual(a.overlaps.map((o) => [o.hole_id, o.label, o.from, o.to]), [["DDH-014", "dry", 11, 12]]);
  assert.deepEqual(a.gaps.map((o) => [o.hole_id, o.label, o.from, o.to]), [["DDH-014", "dry", 17, 20]], "0.2 m is under the limit; unknown holes are not analysed");
});

test("the project keeps one small record per photo, and merging the same photos again changes nothing", () => {
  const { rows } = buildFromTemplates(classifyFiles(listing(["DDH-014_0_6.jpg", "DDH-014_6_12.jpg", "bad.jpg"])), ["{hole}_{from}_{to}"], { holeIds: HOLES });
  const items = itemsOf(rows, "root1", { kind: "core" });
  assert.deepEqual(items, [
    { hole_id: "DDH-014", from: 0, to: 6, root: "root1", rel: "DDH-014_0_6.jpg", kind: "core", label: "", size: 3900000, mtime: 1 },
    { hole_id: "DDH-014", from: 6, to: 12, root: "root1", rel: "DDH-014_6_12.jpg", kind: "core", label: "", size: 3900000, mtime: 1 },
  ]);
  assert.ok(JSON.stringify(items[0]).length < 200, "about 150 bytes a photo");
  assert.deepEqual(mergeItems(items, items), items);
  const more = itemsOf(buildFromTemplates(classifyFiles(listing(["DDH-014_12_18.jpg"])), ["{hole}_{from}_{to}"], { holeIds: HOLES }).rows, "root1", { kind: "core" });
  assert.equal(mergeItems(items, more).length, 3);
  const edited = [{ ...items[0], to: 7 }];
  assert.deepEqual(mergeItems(items, edited).map((i) => i.to), [7, 12], "the same file is one photo: its new depths replace the old");
  assert.equal(itemsOf(rows, "r", { kind: "chips", label: "dry" })[0].label, "dry", "a label typed for the set is kept when the name has none");
});

test("twenty thousand names are read quickly (the preview must not stall)", () => {
  const names = []; for (let i = 0; i < 20000; i++) names.push(`DDH-${100 + (i % 50)}_${i}.0_${i + 3}.0.jpg`);
  const ids = []; for (let h = 100; h < 150; h++) ids.push(`DDH-${h}`);
  // TASKS.csv #5622 — no limit in milliseconds: a busy machine failed it. Each step is timed against a plain pass over the same names (loadRobust.mjs). Seen:
  // the guess at 1.2 to 3.5 passes, the build at under 0.7; a search of name against name would be thousands.
  const plain = () => timeMs(() => { const m = new Map(); for (let k = 0; k < 5; k++) for (const n of names) { const t = n.toLowerCase().split(/[_.\-]/); m.set(t.join(" ") + k, t.length); } });
  let g, rows;
  const guess = relativeTime({ op: () => timeMs(() => { g = guessTemplate(names, ids); }), ref: plain, limit: 10 });
  const build = relativeTime({ op: () => timeMs(() => { rows = buildFromTemplates(classifyFiles(listing(names)), [g.template], { holeIds: ids }).rows; }), ref: plain, limit: 5 });
  assert.equal(g.template, "{hole}_{from}_{to}"); assert.equal(rows.length, 20000);
  assert.ok(guess.ok, `guess: ${guess.text}`); assert.ok(build.ok, `build: ${build.text}`);
});

// ---- many naming styles at once: write the names the way a company might, ask for the guess, and read every name back to the truth it was made from
test("round trip over 800+ synthetic naming styles: the guessed pattern reads every name back to its hole, depths, box and label", () => {
  const holeStyles = [["DDH-014", "DDH-015", "DDH-120"], ["DDH014", "DDH015", "DDH120"], ["RC22-005", "RC22-006", "RC22-010"], ["2301", "2302", "2415"], ["PQ-22-001", "PQ-22-002", "PQ-22-017"], ["h1", "h2", "h12"]];
  const seps = ["_", " ", "-"], decimals = [".", ","], boxes = [false, true], prefixes = ["", "PRJ12_", "2024-"], labels = [false, true], units = ["", "m"];
  let sets = 0; const bad = [];
  for (const ids of holeStyles) for (const sep of seps) for (const dec of decimals) for (const box of boxes) for (const prefix of prefixes) for (const lab of labels) for (const unit of units) {
    const truth = [];
    ids.forEach((id, h) => { for (let k = 0; k < 6; k++) { const from = k * 4.5 + h, to = from + 4.5; truth.push({ id, from, to, box: String(k + 1 + h * 6), label: lab ? (k % 2 ? "wet" : "dry") : "" }); } });
    const fmt = (v) => v.toFixed(1).replace(".", dec);
    const names = truth.map((t) => `${prefix}${t.id}${sep}${box ? `Box${String(t.box).padStart(3, "0")}${sep}` : ""}${fmt(t.from)}${sep === "-" ? "-" : sep}${fmt(t.to)}${unit}${lab ? `${sep}${t.label}` : ""}.jpg`);
    const g = guessTemplate(names, ids); sets++;
    const wrong = names.filter((n, i) => { const p = applyTemplate(g.template || "{skip}", n, { knownHoles: new Set(ids.map(normHole)) }); const t = truth[i]; return !p || p.hole !== t.id || Math.abs(p.from - t.from) > 1e-9 || Math.abs(p.to - t.to) > 1e-9 || (box && Number(p.box) !== Number(t.box)) || (lab && p.label !== t.label); });
    if (wrong.length || !g.sure) bad.push(`${names[0]} -> ${g.template || "(none)"} (${wrong.length} wrong, sure ${g.sure})`);
  }
  assert.ok(sets >= 800, `${sets} sets`);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${sets} sets were not read back`);
});

// ---- the fields of one example name, each with the role GeoStrix gives it, for the person to confirm or change (Matt: "let the user confirm or edit which field is hole / from / to / box")
test("the guess comes with the fields of an example name and the role of each; changing a role gives the new pattern", () => {
  const names = []; for (let b = 1; b <= 6; b++) for (const w of ["dry", "wet"]) names.push(`PRJ12_DDH-01${b % 2 ? 4 : 5}_Box${String(b).padStart(3, "0")}_${(b - 1) * 6}.0-${b * 6}.0m_${w}.jpg`);
  const g = guessTemplate(names, HOLES);
  assert.deepEqual(g.parts.filter((p) => p.c !== "S").map((p) => [p.text, p.role]), [["PRJ", "skip"], ["12", "skip"], ["DDH", "hole"], ["014", "hole"], ["Box", "literal"], ["001", "box"], ["0.0", "from"], ["6.0", "to"], ["m", "literal"], ["dry", "label"]]);
  assert.equal(templateFromParts(g.parts), g.template);
  const wrongTo = g.parts.map((p) => (p.text === "6.0" ? { ...p, role: "skip" } : p));
  assert.equal(templateFromParts(wrongTo), "{skip}_{hole}_Box{box}_{from}-{skip}m_{label}");
  const asHole = g.parts.map((p) => (p.text === "PRJ" || p.text === "12" ? { ...p, role: "hole" } : p));
  assert.equal(templateFromParts(asHole), "{hole}_Box{box}_{from}-{to}m_{label}", "PRJ12_DDH-014 marked as the hole is one {hole}");
});

test("a field may be used once: two {from} or two {hole} in one pattern is refused with a sentence", () => {
  assert.match(templateCheck("{hole}_{from}_{from}_{to}").error, /once/);
  assert.match(templateCheck("{hole}_{hole}_{from}_{to}").error, /once/);
  assert.equal(templateCheck("{skip}_{hole}_{skip}_{from}_{to}").ok, true, "{skip} and {label} may repeat");
});
