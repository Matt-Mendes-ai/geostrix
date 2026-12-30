// TASKS.csv #5871 — a date a person reads is this computer's date. A Fence saved on 26 December at 17:06 in British Columbia was dated the 27th (the UTC
// date); in eastern Australia a file saved at 08:00 was dated the day before. Each case runs in its own process, with the clock and the zone set.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import os from "node:os";
import path from "node:path";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const code = (now) => `
  const Real = Date, NOW = Real.parse(${JSON.stringify(now)});
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
  const L = "./src/lib/", dxf = await import(L + "dxf.js"), omf = await import(L + "omfProjectExport.js"), prov = await import(L + "provenance.js"), mesh = await import(L + "meshExport.js"),
    model = await import(L + "modelExport.js"), tables = await import(L + "drillholeTables.js"), rep = await import(L + "problemReport.js"), goc = await import(L + "viewer/vectorGocad.js"),
    vol = await import(L + "omfWriter.js"), sec = await import(L + "sectionDxf.js"), plan = await import(L + "drillPlanner/mcpPlanner.js"), rows = await import(L + "paramRows.js"), safe = await import("./electron/fileSafety.js");
  const { localDate, localStamp, shownDay, shownMinute } = await import(L + "localDate.js"), iso = new Date().toISOString(), dec = new TextDecoder();
  const fs = await import("node:fs"), path = await import("node:path"), cut = path.join(process.env.GS_DIR, "P.geostrix.json");
  fs.writeFileSync(cut, "{"); const aside = await safe.quarantineUnreadable(cut, "{");
  const m = { name: "M", params: { generatedAt: iso }, cells: [{ x: 0, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 1 }] };
  const steps = vol.volumeElementSteps({ ...m, source: "import" }); let v; do v = steps.next(); while (!v.done);
  const program = { project: { drillPrograms: [{ id: "p", date: iso, element: "Au", unit: "g/t", versions: [{ n: 1, holes: [] }] }] }, plannedHoles: [], assays: [], collars: [] };
  console.log(JSON.stringify({
    offset: new Date().getTimezoneOffset(), today: localDate(), stamp: localStamp(), day: shownDay(iso), minute: shownMinute(iso), plain: [shownDay("2026-10-24"), localStamp("2026-10-24"), shownMinute("Au"), shownDay(null)],
    out: {
      "DXF grid line": dxf.dxfGridNote({ epsg: 26909 }), "OMF project": omf.omfProjectDescription({ epsg: 26909 }), "OMF block model": v.value.element.description,
      "CSV stamp": prov.stampLines({ tool: "T", version: "1" }).join("|"), "mesh header": mesh.provenanceLines("S", { method: "idw2", generatedAt: iso }, { manualEdits: { count: 1, edits: [{ at: iso, offsetM: 1, axis: "vertical" }] } }).join("|"),
      "wireframe header": mesh.provenanceLines("S", { tool: "wireframe", body: "B", builtAt: iso, importedAt: iso }).join("|"),
      "block model notes": model.provenanceText(m, { nx: 1, ny: 1, nz: 1, x: { min: 0, max: 1 }, y: { min: 0, max: 1 }, z: { min: 0, max: 1 } }, [], 26909, []),
      "drillhole tables": tables.drillholeTableFiles({ collars: [{ hole_id: "A", easting: 0, northing: 0, elevation: 0 }], epsg: 26909, version: "1" }).map((f) => (f.text.match(/generated [^\\r\\n]*/) || [""])[0]).join(""),
      "problem report": dec.decode(rep.buildProblemReport({ what: "x" }).bytes).match(/problem report[^\\n]*/)[0],
      "Gocad header": goc.vectorGocadText({ features: [{ geometry: [[0, 0, 0]], attributes: {} }], geomType: "point" }, { label: "P" }).text,
      "section DXF": sec.sectionDxf({ section: { ax: 0, ay: 0, bx: 100, by: 0 }, holes: [], zMin: 0, zMax: 100, project: {}, title: "S" }).dxf.match(/GeoStrix cross-section, [^\\r\\n]*/)[0],
      "assistant's program list": (await plan.list_drill_programs(program)).programs[0].made, "surface's parameters": rows.paramRows({ keptAt: iso })[0].text, "file set aside": path.basename(aside),
    } }));`;
const at = (zone, now) => {
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code(now)], { env: { ...process.env, TZ: zone, GS_DIR: mkTemp(path.join(os.tmpdir(), "gs5871-")) }, cwd: root, encoding: "utf8", timeout: 60000 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").pop());
};

for (const [where, zone, now, minutes, day, wrong, stamp] of [
  ["17:06 in UTC-7", "Etc/GMT+7", "2026-12-27T00:06:00Z", 420, "2026-12-26", "2026-12-27", "2026-12-26T17:06:00-07:00"],
  ["08:00 in UTC+10", "Etc/GMT-10", "2026-12-25T22:00:00Z", -600, "2026-12-26", "2026-12-25", "2026-12-26T08:00:00+10:00"],
]) test(`${where}: every exported header, name and shown time says ${day}`, () => {
  const r = at(zone, now);
  assert.equal(r.offset, minutes, "the zone was set");
  assert.deepEqual([r.today, r.stamp, r.day, r.minute], [day, stamp, day, stamp.slice(0, 16).replace("T", " ")]);
  assert.equal(new Date(r.stamp).getTime(), new Date(now).getTime(), "still the same instant");
  assert.deepEqual(r.plain, ["2026-10-24", "2026-10-24", "Au", ""], "a date alone, and other words, are left as they are");
  for (const [name, text] of Object.entries(r.out)) {
    assert.ok(text.includes(day), `${name}: ${text.slice(0, 300)}`);
    assert.ok(!text.includes(wrong), `${name} still has the UTC date: ${text.slice(0, 300)}`);
  }
});

// ---- the UTC form does not come back ----
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (["locales", "help", "node_modules"].includes(e.name) ? [] : files(`${dir}/${e.name}`)) : /\.(js|jsx|cjs|mjs)$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const code_ = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8").split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n");
const all = () => ["src", "electron"].flatMap((d) => files(new URL(`../${d}`, import.meta.url).pathname.replace(/^\/(\w:)/, "$1").replace(/%20/g, " ")).map((f) => f.slice(f.lastIndexOf(`/${d}/`) + 1)));
// UTC on purpose: a spreadsheet's date is midnight UTC, and the imagery search sends the server its own dates
const UTC_CUT = { "src/lib/boundaryImport.js": 1, "src/lib/dateColumns.js": 1, "src/lib/overlayExport.js": 1, "src/lib/perHoleJoin.js": 1, "src/lib/imageryFetch.js": 2 };
// the day a satellite or an aircraft took the picture, as its catalogue lists it
const SCENE_DATES = { "src/lib/imageryFetch.js": 2, "src/lib/naipFetch.js": 1 };
const count = (re) => Object.fromEntries(all().map((f) => [f, (code_(f).match(re) || []).length]).filter(([, n]) => n));

test("no date is cut from a UTC time, except where UTC is right", () => {
  assert.deepEqual(count(/toISOString\(\)\s*\.(slice|substring|substr|split|replace\("T")/g), UTC_CUT);
});
test("no stored time is shown by cutting its UTC text", () => {
  assert.deepEqual(count(/\b(date|datetime|when|restored|at|\w+At)(\s*\|\|\s*"")?\)?\.(slice|substring)\(0, ?1[069]\)/g), SCENE_DATES);
});
test("no exported line prints a UTC time", () => {
  assert.deepEqual(count(/(generated|Generated:|Exported:|Built:|export —|report —|exported:|date:|\(run) (\$\{)?(new Date\(\)\.toISOString\(\)[}, ]|q\.(generatedAt|builtAt)\})(?=[^,]*`)/g), {});
  assert.doesNotMatch(code_("src/components/SurfaceCompareModal.jsx"), /exported: new Date\(\)\.toISOString/);
});
