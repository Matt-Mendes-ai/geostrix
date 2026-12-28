// TASKS.csv #4315 (Matt: "I want to be able to resize the width and height of the cross section") — a section through one hole at VE 1 drew a thin
// column in a wide, empty window: its length was max(200 m, 1.5x the hole's plan length) and its elevation range automatic. The section window now
// sets Length (m along the line) and Top / Bottom (elevation), each blank = Auto; the main window saves them on the section and recuts it. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withSectionExtent, extentOf, drawnZRange, recutAbout, sectionLength } from "../src/lib/sectionExtent.js";
import { sectionThroughHole } from "../src/lib/sectionDefs.js";
import { stepSection } from "../src/lib/sectionDigitise.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

// an inclined synthetic hole: 120 m of plan footprint, bearing 060
const hole = () => { const wx = [], wy = []; for (let i = 0; i <= 10; i++) { wx.push(500000 + 12 * i * Math.sin(Math.PI / 3)); wy.push(6200000 + 12 * i * Math.cos(Math.PI / 3)); } return { wx, wy }; };

test("Length recuts the line about its centre and azimuth; Auto restores the line it had", () => {
  const { wx, wy } = hole(), g = sectionThroughHole(wx, wy);
  const s = { id: "sect_a", name: "Section through DH-23-001 (az 60°)", ...g, corridor: 25, contacts: [] };
  assert.ok(near(sectionLength(s), 200, 1e-6)); // today's cut: max(200, 1.5 x 120 rounded up to 50)
  const long = withSectionExtent(s, { lengthM: 600 });
  assert.ok(near(sectionLength(long), 600, 1e-6));
  assert.ok(near((long.ax + long.bx) / 2, (s.ax + s.bx) / 2) && near((long.ay + long.by) / 2, (s.ay + s.by) / 2), "the same centre");
  assert.ok(near(Math.atan2(long.bx - long.ax, long.by - long.ay), Math.atan2(s.bx - s.ax, s.by - s.ay), 1e-9), "the same azimuth");
  assert.equal(long.lengthM, 600); assert.ok(near(long.autoLengthM, 200, 1e-6));
  assert.equal(long.corridor, 25); assert.equal(long.name, s.name); assert.equal(long.id, s.id);
  // a second change keeps the first length as Auto
  const longer = withSectionExtent(long, { lengthM: 900 });
  assert.ok(near(longer.autoLengthM, 200, 1e-6)); assert.ok(near(sectionLength(longer), 900, 1e-6));
  const back = withSectionExtent(longer, { lengthM: null });
  for (const k of ["ax", "ay", "bx", "by"]) assert.ok(near(back[k], s[k], 1e-6), k);
  // the store merges the update into the saved section ({ ...saved, ...next }, upsertSection): Auto must overwrite there, and the file leaves it out
  const merged = { ...longer, ...back };
  assert.equal(merged.lengthM, undefined); assert.equal(merged.autoLengthM, undefined);
  assert.ok(near(sectionLength(merged), 200, 1e-6));
  assert.ok(!/lengthM|autoLengthM/.test(JSON.stringify(merged)));
  // Auto on a section never changed is the same line
  const same = withSectionExtent(s, { lengthM: null });
  for (const k of ["ax", "ay", "bx", "by"]) assert.equal(same[k], s[k]);
});

test("Top / Bottom: saved as numbers, blank clears, an upside-down range is Auto; a stepped section keeps all three", () => {
  const s = { id: "sect_b", ax: 0, ay: 0, bx: 0, by: 300, azimuth: 0, corridor: 20, contacts: [] };
  const t = withSectionExtent(s, { zTop: 950 }), tb = withSectionExtent(t, { zBottom: 600 });
  assert.equal(tb.zTop, 950); assert.equal(tb.zBottom, 600);
  assert.equal({ ...tb, ...withSectionExtent(tb, { zTop: null }) }.zTop, undefined); // as the store merges it
  const flipped = { ...tb, ...withSectionExtent(tb, { zBottom: 1000 }) };
  assert.ok(flipped.zTop === undefined && flipped.zBottom === undefined);
  const full = withSectionExtent(tb, { lengthM: 900 });
  assert.deepEqual(extentOf(full), { lengthM: 900, autoLengthM: 300, zTop: 950, zBottom: 600 });
  assert.deepEqual(extentOf(s), {});
  // the ‹ › step offsets the whole line, so its length (and Auto's centre) moves with it
  const r = stepSection(full, [full], 1, { fallback: 50, exact: true });
  const stepped = { ...r.create, ...extentOf(full) };
  assert.ok(near(sectionLength(stepped), 900, 1e-6));
  const auto = withSectionExtent(stepped, { lengthM: null });
  assert.ok(near(sectionLength(auto), 300, 1e-6) && near((auto.ax + auto.bx) / 2, (stepped.ax + stepped.bx) / 2));
});

test("the drawn elevation range: automatic ends padded as before, set ends exact", () => {
  assert.deepEqual(drawnZRange(500, 1000), { minZ: 460, maxZ: 1040 }); // 8 % of 500 m either end, as the window padded
  assert.deepEqual(drawnZRange(Infinity, -Infinity), { minZ: -8, maxZ: 108 }); // nothing drawn: 0-100 padded, as before
  assert.deepEqual(drawnZRange(500, 1000, 900, 700), { minZ: 700, maxZ: 900 });
  assert.deepEqual(drawnZRange(500, 1000, 1200, null), { minZ: 460, maxZ: 1200 }); // extended above the data
  assert.deepEqual(drawnZRange(500, 1000, 700, 900), { minZ: 460, maxZ: 1040 }); // upside down: Auto
  const low = drawnZRange(500, 1000, 300, null); assert.ok(low.maxZ === 300 && low.minZ < 300); // a top under all the data still draws a range
  const r = recutAbout({ ax: 0, ay: 0, bx: 100, by: 0 }, 40); assert.deepEqual(r, { ax: 30, ay: 0, bx: 70, by: 0 });
});

test("wired: the window's Length / Top / Bottom, the relay, the save and recut, and the drawn extent", () => {
  const w = (read("../src/components/SectionWindow.jsx") + read("../src/components/SectionControls.jsx"));
  assert.match(w, /\[\["lengthM", "Length", data\.section\?\.lengthM, 50\], \["zTop", "Top", data\.section\?\.zTop, 10\], \["zBottom", "Bottom", data\.section\?\.zBottom, 10\]\]/);
  assert.match(w, /placeholder=\{tr\("Auto"\)\} onChange=\{\(n\) => setExtent\(k, n\)\}/);
  assert.match(w, /setZoom\(FIT\); stepTo\(\{ id: data\.id, extent: \{ \[k\]: next \} \}\);/); // Fit shows the new extent
  assert.match(w, /const zSet = drawnZRange\(minZ, maxZ, section\.zTop, section\.zBottom\);\n\s*if \(isFinite\(minZ\)\) \{ if \(Number\.isFinite\(section\.zTop\)\) maxZ = zSet\.maxZ; if \(Number\.isFinite\(section\.zBottom\)\) minZ = zSet\.minZ; \}/); // the opening VE reads the range drawn
  assert.match(w, /minZ = zSet\.minZ; maxZ = zSet\.maxZ;/);
  assert.match(w, /if \(!\(section\.lengthM > 0\)\) \{/); // a set Length is the drawn width, not widened to holes past the ends
  assert.match(read("../src/App.jsx"), /if \(step \|\| refresh \|\| corridor != null \|\| extent\) \{ window\.dispatchEvent\(new CustomEvent\("geostrix-section-step", \{ detail: \{ id, step, refresh, by, corridor, offsetM \/\* #3977 — dragged on the overview \*\/, extent \/\* #4315 \*\/ \} \}\)\); return; \}/);
  const v = read("../src/modules/ViewerModule.jsx");
  assert.match(v, /if \(extent\) \{ const next = withSectionExtent\(s, extent\); upsertSection\(next\); reopenSection\(next\); return; \}/);
  assert.match(v, /stepped: true, stepM: Math\.abs\(r\.offset\), \.\.\.extentOf\(s\) \}\);/);
  assert.match(v, /corridor: s\.corridor, lengthM: s\.lengthM, zTop: s\.zTop, zBottom: s\.zBottom \/\* #4315 \*\/ \}, holes,/);
});
