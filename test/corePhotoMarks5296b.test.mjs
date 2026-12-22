// TASKS.csv #5296 phase 2 — the camera marks of the core photos: where a mark sits (3D and section), which marks a section draws, the nearest mark to a pointer, and the wiring that
// keeps startup unchanged (everything lazy, no new store state, the section window hands a click to the main window through the main process).
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { markIntervals, marks3d, nearestMark, sectionMarks, markCaption } from "../src/lib/corePhotos/marks.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// a vertical hole: x 10, y 20, z from 100 down to 0, md = 100 - z
const trace = (id, x = 10) => ({ hole_id: id, pts: [0, 25, 50, 75, 100].map((md) => ({ md, x, y: 20, z: 100 - md })) });
const item = (hole_id, from, to, label = "", rel = `${hole_id}_${from}.jpg`) => ({ hole_id, from, to, root: "r1", rel, label, kind: "core" });

test("one mark per photo interval: dry and wet of the same interval share it, in the order first seen", () => {
  const m = markIntervals([item("A", 0, 6, "dry"), item("A", 6, 12, "dry"), item("A", 0, 6, "wet"), item("B", 0, 6)]);
  assert.equal(m.length, 3);
  assert.deepEqual(m.map((x) => [x.hole_id, x.from, x.to, x.mid, x.photos.length]), [["A", 0, 6, 3, 2], ["A", 6, 12, 9, 1], ["B", 0, 6, 3, 1]]);
});

test("a photo with no usable depths gets no mark", () => {
  assert.deepEqual(markIntervals([item("A", NaN, 6), item("A", 9, 3), { hole_id: "A", from: 1, to: 2 }].slice(0, 2)), []);
  assert.equal(markIntervals([{ hole_id: "A", from: 1, to: 2, root: "r", rel: "x.jpg" }]).length, 1);
});

test("3D marks sit at the middle of the interval on the trace; an unchecked hole, a hole with no trace and a photo past the end of the hole get none", () => {
  const items = [item("A", 0, 10), item("A", 90, 120), item("A", 96, 100), item("B", 0, 10), item("C", 0, 10)];
  const m = marks3d(items, [trace("A"), trace("B", 50)], { B: false });
  assert.deepEqual(m.map((x) => [x.hole_id, x.from]), [["A", 0], ["A", 96]]); // 90–120: its middle (105) is past the end (100); B unchecked; C has no trace
  assert.deepEqual([m[0].x, m[0].y, m[0].z], [10, 20, 95]); // 5 m down a hole that starts at z = 100
  assert.equal(m[1].z, 100 - 98);
});

test("the nearest mark to a pointer is found inside the radius, behind-the-camera marks (null) are skipped, and nothing is returned outside it", () => {
  const marks = [{ id: 1, x: 0 }, { id: 2, x: 20 }, { id: 3, x: 30 }];
  const project = (m) => (m.id === 3 ? null : [m.x, 0]);
  assert.equal(nearestMark(marks, project, 18, 3, 12).id, 2);
  assert.equal(nearestMark(marks, project, 31, 0, 12).id, 2, "mark 3 is behind the camera; mark 2 is 11 px away: inside 12");
  assert.equal(nearestMark(marks, project, 40, 0, 12), null);
  assert.equal(nearestMark(marks, project, 8, 0, 12)?.id, 1);
});

test("a section marks only the photos whose middle is inside the corridor, and leaves out a mark nearer than 14 px to the last one on that hole", () => {
  const t = trace("A").pts;
  const holes = [{ hole_id: "A", trace: t, runs: [[0, 60]] }, { hole_id: "B", trace: trace("B", 40).pts }];
  const items = [item("A", 0, 2), item("A", 2, 4), item("A", 40, 44), item("A", 70, 80), item("B", 10, 12), item("Z", 0, 3)];
  const toPx = (x, y, z) => [x * 10, (100 - z) * 2]; // 2 px per metre of depth
  const m = sectionMarks(items, holes, toPx);
  // A: 0–2 at md 1 (py 2) kept; 2–4 at md 3 (py 6) is 4 px away: left out; 40–44 at md 42 kept; 70–80 is outside the run [0, 60]; B 10–12 kept; Z is not in the section
  assert.deepEqual(m.map((x) => [x.hole_id, x.from]), [["A", 0], ["A", 40], ["B", 10]]);
  assert.deepEqual([m[0].px, m[0].py], [100, 2]);
  assert.equal(sectionMarks(items, holes, toPx, { minPx: 0 }).length, 4, "with no spacing rule every photo inside the corridor is marked");
});

test("a payload hole with no runs (an older payload) is solid: its photos are marked", () => {
  const m = sectionMarks([item("B", 10, 12)], [{ hole_id: "B", trace: trace("B", 40).pts }], (x, y, z) => [x, z]);
  assert.equal(m.length, 1);
});

test("the caption names the hole, the interval, the label and how many more photos the interval has", () => {
  assert.equal(markCaption({ hole_id: "A", from: 0, to: 6, photos: [{ label: "dry" }, { label: "wet" }] }), "A 0–6 m · dry +1");
  assert.equal(markCaption({ hole_id: "A", from: 6.25, to: 12, photos: [{}] }), "A 6.25–12 m");
});

// ---- wiring: lazy only, no new store state, the section's click goes through the main process ----
test("startup: the store has no new photo state, and the marks code is loaded only with the photo host", () => {
  const store = read("src/lib/store.jsx");
  assert.doesNotMatch(store, /corePhotoMarks|photoMarks/);
  const vm = viewerWithSidebar();
  assert.doesNotMatch(vm, /corePhotoMarks3d|marks3d|nearestMark/, "the 3D marks are not imported by the startup module");
  assert.doesNotMatch(vm, /corePhotos.*photoIndex|photoIndex|photoShow/, "ViewerModule gains no photo code: the host is mounted as it is, and a hole's menu sends the action");
  assert.match(vm, /<CorePhotosHost \/>/, "mounted with nothing passed in");
  assert.match(read("src/modules/viewer/useHoleHighlight.js"), /export const holeView/, "the 3D view's handles come from the hook that already has them");
  assert.match(read("src/components/CorePhotosHost.jsx"), /corePhotoMarks3d\.js/);
  assert.match(read("src/components/CorePhotosHost.jsx"), /import\("\.\.\/modules\/viewer\/corePhotoMarks3d\.js"\)/, "loaded on first use");
});

test("the section window: the marks are a lazy part drawn only when not printing, and it asks the main process for the photos of its holes (the payload is untouched)", () => {
  assert.doesNotMatch(read("src/modules/viewer/sectionPayload.js"), /corePhotos/);
  assert.match(read("src/components/CorePhotoSectionMarks.jsx"), /photoIndexGet\(/);
  assert.match(read("src/components/CorePhotosHost.jsx"), /photoIndexSet\(/);
  const sw = read("src/components/SectionWindow.jsx");
  assert.match(sw, /CorePhotoSectionMarks/);
  assert.match(sw, /lazyPart\(\(\) => import\("\.\/CorePhotoSectionMarks\.jsx"\), undefined, true\)/);
  assert.match(sw, /!printing && <CorePhotoSectionMarks/);
});

test("a click in a section window reaches the main window through the main process (photo-show), and the host listens for it", () => {
  assert.match(read("electron/preload.js"), /photoShow: /);
  assert.match(read("electron/preload.js"), /onPhotoShow: /);
  const main = read("electron/corePhotos.js");
  assert.match(main, /ipcMain\.handle\("photo-show"/);
  assert.match(main, /webContents\.send\("photo-show"/);
  assert.match(read("src/components/CorePhotosHost.jsx"), /onPhotoShow/);
  assert.match(read("src/components/CorePhotoSectionMarks.jsx"), /photoShow/);
});

test("the 3D marks are off until asked: a stored choice, default off, set from the viewer", () => {
  const pref = read("src/lib/corePhotos/marksPref.js");
  assert.match(pref, /localStorage/);
  assert.match(pref, /=== "1"/, "off unless the stored value is 1");
  assert.match(read("src/components/CorePhotoViewer.jsx"), /useMarksPref/);
});
