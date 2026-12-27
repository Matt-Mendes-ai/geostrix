// TASKS.csv #5779 (group 18) — the atlas window on one screen: its choices, its warnings, and the picture of a page. Synthetic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openAtlas, withMode, toggleTick, tickedOf, allTicked, toggleAll, addTrack, removeTrack, canAddTrack, hiddenTicks, atlasNotes, TRACK_LIMITS } from "../src/lib/atlasChoice.js";
import { isMany } from "../src/lib/pluralForm.js";
import { atlasPagePicture, generateAtlasPages, isStripLogImage } from "../src/lib/atlas.js";

const open = (o = {}) => openAtlas({ holeIds: ["A", "B", "C"], sectionIds: ["s1", "s2"], symbols: ["Au", "Ag", "Cu", "Pb", "Zn", "As"], ...o });

test("everything is ticked at the start, and Holes / Sections each keep their own ticks", () => {
  let st = open();
  assert.deepEqual([st.mode, tickedOf(st, ["A", "B", "C"]).length], ["hole", 3]);
  st = toggleTick(st, "B");
  st = withMode(st, "section");
  assert.deepEqual(tickedOf(st, ["s1", "s2"]), ["s1", "s2"]);
  st = withMode(toggleTick(st, "s1"), "hole");
  assert.deepEqual(tickedOf(st, ["A", "B", "C"]), ["A", "C"], "the holes as they were left");
  assert.deepEqual(tickedOf(withMode(st, "section"), ["s1", "s2"]), ["s2"]);
});

test("pages are made for what is listed and ticked; All / None acts on the list and leaves the rest", () => {
  let st = open();
  assert.deepEqual(tickedOf(st, ["B"]), ["B"], "the filter narrows the pages");
  assert.ok(allTicked(st, ["B"]));
  st = toggleAll(st, ["B"]); // None, with the filter on
  assert.deepEqual(tickedOf(st, ["A", "B", "C"]), ["A", "C"]);
  assert.ok(!allTicked(st, ["A", "B", "C"]) && !allTicked(st, []));
  st = toggleAll(st, ["A", "B", "C"]); // All: one was missing
  assert.equal(tickedOf(st, ["A", "B", "C"]).length, 3);
});

test("what the filter hides keeps its ticks and is counted, for the line that says it gets no page", () => {
  let st = open();
  assert.equal(hiddenTicks(st, ["A", "B", "C"]), 0);
  assert.equal(hiddenTicks(st, ["B"]), 2);
  st = toggleTick(st, "A");
  assert.equal(hiddenTicks(st, ["B"]), 1);
  assert.equal(hiddenTicks(withMode(st, "section"), ["s1", "s2"]), 0);
});

test("the button's plural: Arabic takes its own from 3 to 10 only, French none for 0", () => {
  assert.deepEqual([0, 1, 2, 3, 10, 11, 66, 103, 111].map((n) => isMany(n, "ar")), [false, false, false, true, true, false, false, true, false]);
  assert.deepEqual([0, 1, 2].map((n) => isMany(n, "fr")), [false, false, true]);
  assert.deepEqual([0, 1, 2, 66].map((n) => isMany(n, "en")), [true, false, true, true]);
});

test("the tracks: the 3D View's element first, each once, five assays and two layers at most", () => {
  assert.deepEqual(open().tracks.assay, ["Au"]);
  assert.deepEqual(open({ shown: ["Xx", "Cu"] }).tracks.assay, ["Cu"]);
  assert.deepEqual(open({ symbols: [] }).tracks.assay, []);
  let st = open();
  for (const s of ["Au", "Ag", "Cu", "Pb", "Zn", "As"]) st = addTrack(st, "assay", s);
  assert.deepEqual(st.tracks.assay, ["Au", "Ag", "Cu", "Pb", "Zn"]);
  assert.ok(!canAddTrack(st, "assay") && TRACK_LIMITS.assay === 5);
  st = addTrack(removeTrack(st, "assay", "Ag"), "assay", "As");
  assert.deepEqual(st.tracks.assay, ["Au", "Cu", "Pb", "Zn", "As"]);
  for (const l of ["1", "2", "3"]) st = addTrack(st, "custom", l);
  assert.deepEqual(st.tracks.custom, ["1", "2"]);
});

test("every warning of the three steps is still said, and only when it applies", () => {
  const st = open(), ids = ["A", "B", "C"], keys = (s, o) => atlasNotes(s, o).map((n) => n.key + (n.n ? `:${n.n}` : ""));
  assert.deepEqual(keys(st, { ids }), []);
  assert.deepEqual(keys(st, { ids, untraced: 4, templateHasLog: true }), ["untraced:4", "templateLog"]);
  assert.deepEqual(keys(st, { ids, templateHasLog: true, includeStripLog: false }), []);
  const bare = removeTrack(st, "assay", "Au"), holesWithLogs = new Set(["A"]);
  assert.deepEqual(keys(bare, { ids, holesWithLogs }), ["noLogs:2"]);
  assert.deepEqual(keys(st, { ids, holesWithLogs }), [], "an assay track gives every page a log");
  assert.deepEqual(keys(bare, { ids, holesWithLogs, includeStripLog: false }), []);
  assert.deepEqual(keys(withMode(st, "section"), { ids: ["s1"], untraced: 4, templateHasLog: true }), ["sectionNameOnly", "noToken"]);
  assert.deepEqual(keys(withMode(st, "section"), { ids: ["s1"], hasTokens: true }), ["sectionNameOnly"]);
  assert.deepEqual(keys(st, { ids, msPerPage: 9000 }), []);
  assert.deepEqual(keys(st, { ids, msPerPage: 60000 }), ["time:3"]);
});

test("2,000 holes: the window's choices, warnings and page picture take no noticeable time", () => {
  const holeIds = Array.from({ length: 2000 }, (_, i) => `H-${i}`), collars = holeIds.map((h, i) => ({ hole_id: h, x: i, y: i, z: 0, azimuth: 0, dip: 60, length: 200 }));
  const litho = holeIds.flatMap((h) => Array.from({ length: 20 }, (_, k) => ({ hole_id: h, from: k * 10, to: k * 10 + 10, value: `R${k % 5}` })));
  const t0 = performance.now(), st = openAtlas({ holeIds, symbols: [] }), ids = tickedOf(st, holeIds);
  assert.equal(ids.length, 2000);
  assert.deepEqual(atlasNotes(st, { ids, holesWithLogs: new Set(holeIds) }), []);
  assert.ok(atlasPagePicture({ mode: "hole", item: "H-0", templateElements: [], collars, layers: { litho }, includeStripLog: true, page: { w: 1123, h: 794 } }).log);
  assert.ok(performance.now() - t0 < 1000);
});

// ---- the page picture ----
const page = { w: 1123, h: 794 }, collars = [{ hole_id: "A", x: 100, y: 200, z: 5, azimuth: 90, dip: 60, length: 300 }, { hole_id: "B", x: 1, y: 2, z: 3, azimuth: 0, dip: 60, length: 80 }];
const layers = { litho: [{ hole_id: "A", from: 0, to: 300, value: "BAS" }] };
const map = { id: "map", type: "viewport", x: 20, y: 60, w: 1083, h: 700 }, title = { id: "t", type: "title", x: 20, y: 10, w: 700, h: 40, text: "Hole {hole_id}" };
const picture = (o) => atlasPagePicture({ mode: "hole", item: "A", templateElements: [title, map], collars, layers, includeStripLog: true, page, ...o });

test("the picture has the page's own layout: the words filled in, the map narrowed beside the strip log", () => {
  const p = picture(), m = p.elements.find((e) => e.id === "map");
  assert.equal(p.elements.find((e) => e.id === "t").text, "Hole A");
  assert.ok(p.log.h > 600 && p.narrowed === 1 && m.w < map.w, JSON.stringify([p.log, m.w]));
  assert.ok(m.x + m.w <= p.log.x || m.x >= p.log.x + p.log.w, "the map stands clear of the log");
  assert.ok(p.textPt > 0 && p.overlapping === 0);
  assert.equal(picture({ includeStripLog: false }).log, null);
  assert.equal(picture({ includeStripLog: false }).elements.find((e) => e.id === "map").w, map.w, "no log: the map keeps its width");
});

test("the picture says when the hole id finds no room, and when there is no log to show", () => {
  const full = { ...map, x: 0, y: 0, w: 1123, h: 794 };
  assert.equal(picture({ templateElements: [full], holeHeading: true }).noHeading, true);
  const roomy = picture({ templateElements: [{ ...map, y: 200, h: 500 }], holeHeading: true });
  assert.equal(roomy.noHeading, false);
  assert.equal(roomy.elements.find((e) => e.id === "hole_id").text, "A");
  const b = picture({ item: "B" });
  assert.deepEqual([b.noStripLog, b.log, b.narrowed], [true, null, 0]);
});

test("the template's own strip log is not in the picture, and a section's page is its elements with its name", () => {
  const own = { id: "x", type: "image", label: "Strip log — Z", x: 10, y: 10, w: 50, h: 100 };
  assert.ok(!picture({ templateElements: [own] }).elements.some(isStripLogImage));
  const s = atlasPagePicture({ mode: "section", item: { name: "S 1", ax: 0, ay: 0, bx: 3, by: 4 }, templateElements: [{ ...title, text: "{name}, {length} m" }], collars, layers, includeStripLog: true, page });
  assert.deepEqual([s.name, s.elements[0].text, s.log], ["S 1", "S 1, 5 m", null]);
});

test("picture and page agree, element for element, with a strip log on the page", async (t) => {
  // Node draws no image: a stand-in for the browser's, so that the page itself gets its log
  const had = [globalThis.Image, globalThis.document, URL.createObjectURL, URL.revokeObjectURL];
  t.after(() => { [globalThis.Image, globalThis.document, URL.createObjectURL, URL.revokeObjectURL] = had; });
  globalThis.Image = class { set src(_v) { queueMicrotask(() => this.onload()); } };
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage() {} }), toDataURL: () => "data:image/png;base64,AA==" }) };
  URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = () => {};
  const north = { id: "n", type: "north", x: 1040, y: 80 }, note = { id: "w", type: "text", x: 700, y: 300, w: 200, text: "{lithology_summary} ".repeat(20) };
  for (const templateElements of [[title, map], [map, north, note], [{ ...map, w: 500 }]]) for (const holeHeading of [false, true]) {
    const o = { mode: "hole", templateElements, collars, layers, includeStripLog: true, page, holeHeading };
    const [pg] = await generateAtlasPages({ ...o, items: ["A"] }), p = atlasPagePicture({ ...o, item: "A" });
    const log = pg.elements.find(isStripLogImage);
    assert.ok(log, "the page has its log");
    assert.deepEqual(p.elements, pg.elements.filter((e) => e !== log));
    assert.deepEqual(p.log, { x: log.x, y: log.y, w: log.w, h: log.h });
    assert.deepEqual([p.noHeading, p.narrowed, p.overlapping, p.textPt], [pg.noHeading, pg.narrowed, pg.overlapping, pg.textPt]);
  }
});
