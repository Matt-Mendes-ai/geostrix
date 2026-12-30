// TASKS.csv #6004 — three more packed parts of a project file opened with no word when damaged: the values a raster keeps (reading them threw), the solved block of an interpretation (cells silently without
// a unit), and the pictures of rasters, section images and Layout pages. Only the damaged part is left out, and named; the item stays.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { mount, fake, reset, collar, answer } from "./helpers/saveHarness.mjs";
import { f32ToB64, b64ToF32 } from "../src/lib/base64.js";
import { packBlock, unpackBlock, interpretationsFromFile } from "../src/lib/interpretations.js";
import { poolLayoutImages, expandLayoutImages } from "../src/lib/layoutImagePool.js";
import { PROJECT_VERSION } from "../src/lib/projectFields.js";
import { reprojectValueGrid } from "../src/lib/projectReproject.js";
import { withoutBadCounts } from "../src/lib/storedCounts.js";

const LEFT = Symbol.for("geostrix.leftOut"), copy = (v) => JSON.parse(JSON.stringify(v)), url = (mime, b) => `data:${mime};base64,${Buffer.from(b).toString("base64")}`;
// made-up pictures: a PNG in several chunks, a JPEG's and a WebP's outer form (nothing here draws them), a figure
const chunk = (type, body = Buffer.alloc(0)) => { const n = Buffer.alloc(4); n.writeUInt32BE(body.length); return Buffer.concat([n, Buffer.from(type), body, type === "IEND" ? Buffer.from([0xae, 0x42, 0x60, 0x82]) : Buffer.alloc(4)]); };
const noise = (n, seed = 1) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 7919 * seed + (i >> 3)) % 251)), HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
const png = (seed = 1) => Buffer.concat([HEAD, chunk("IHDR", noise(13, seed)), chunk("IDAT", deflateSync(noise(3000, seed))), chunk("IDAT", noise(2000, seed)), chunk("IEND")]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 12]), Buffer.from([1, 2, 3, 4, 5, 6, 0xff, 0xd9, 7, 8]) /* a thumbnail's own end */, Buffer.from([0xff, 0xda, 0, 4, 1, 1]), noise(3000), Buffer.from([0xff, 0xd9])]);
const webp = (() => { const b = noise(3001), h = Buffer.alloc(12); h.write("RIFF"); h.writeUInt32LE(b.length + 5, 4); h.write("WEBP", 8); return Buffer.concat([h, b, Buffer.alloc(1)]); })();
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${"<path d='M0 0L1 1'/>".repeat(200)}</svg>`;
const PNG = url("image/png", png()), PNG2 = url("image/png", png(2)), JPEG = url("image/jpeg", jpeg), WEBP = url("image/webp", webp), SVG = url("image/svg+xml", svg);
const values = f32ToB64(Array.from({ length: 1200 }, (_, i) => (i % 7 ? i : NaN)));
const grid = (more) => ({ nx: 40, ny: 30, x0: 500005, yTop: 6000295, dx: 10, dy: 10, values, valid: 1028, averagedBy: 1, sourceSize: [40, 30], ...more });
const ids = Uint8Array.from({ length: 12 * 10 * 8 }, (_, i) => (i % 8 < 3 ? 1 : i % 8 < 6 ? 2 : 0)), block = () => packBlock({ block: { extent: [0, 120, 0, 100, -80, 0], resolution: [12, 10, 8], ids, labels: ["TUF", "AND"] }, origin: { x: 5e5, y: 6e6, z: 0 }, lithoStamp: "s" });
const image = (id, src) => ({ id, type: "image", label: id, src, x: 0, y: 0, w: 100, h: 80 });
const good = () => copy({
  version: PROJECT_VERSION, project: { name: "P", epsg: 26909, crsSet: true }, collars: collar("R"),
  rasters: [{ id: "r1", name: "Mag", bbox: [5e5, 6e6, 500400, 6000300], dataUrl: PNG, colourStops: [[0, "#000000"], [1, "#ffffff"]], grid: grid({ averagedBy: 4, maxValues: values, minValues: values, sourceRange: [0, 1200] }) },
    { id: "r2", name: "Geology", bbox: [5e5, 6e6, 500400, 6000300], dataUrl: WEBP, legendImage: { dataUrl: PNG2 } }, { id: "r3", name: "Gravity", bbox: [5e5, 6e6, 500400, 6000300], dataUrl: PNG2, grid: grid() }],
  sectionImages: [{ id: "s1", name: "Section 100N", dataUrl: PNG, width: 10, height: 9, corners: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]], corners0: [[0, 0, 2], [1, 0, 2], [1, 0, 1], [0, 0, 1]], dataUrl0: JPEG, width0: 10, height0: 8, verticalAdjust: { at: "x" } }],
  interpretations: { active: "a", list: [{ id: "a", name: "With F2", block: block(), outputs: ["v"], hidden: [], settings: { modelResolution: 36 }, trend: null, stack: null }, { id: "b", name: "Without F2", block: block(), outputs: [], hidden: [], settings: null, trend: null, stack: null }, { id: "c", name: "Not run", block: null }] },
  layoutPages: [{ id: "p1", name: "Page 1", elements: [image("i1", SVG), { id: "t", type: "text", text: "data:image/png is a kind of address" }, { id: "l", type: "legend", items: [["Lith", null, { image: PNG2 }]] }] }, { id: "p2", name: "Page 2", elements: [{ id: "v", type: "viewport", w: 300, h: 200, src: WEBP, worldWidthAtCaptureM: 900 }] }],
  layoutTemplates: [{ id: "t1", name: "Sheet", elements: [{ id: "logo", type: "logo", src: PNG, w: 80 }] }],
});
const HARM = { "cut by 4": (s) => s.slice(0, -4), "cut by 16": (s) => s.slice(0, -16), "cut by 1": (s) => s.slice(0, -1), "cut in half": (s) => s.slice(0, s.length >> 1), "not base64": (s) => `${s.slice(0, -40)}!${s.slice(-39)}`, "4 less at its start": (s) => s.replace(/^(data:[^,]*,)?..../, "$1") };
const opened = (d) => { const was = JSON.stringify(d), out = withoutBadCounts(d); assert.equal(JSON.stringify(d), was, "what was read is not changed"); return out; };
const less = (o, keys, more = {}) => ({ ...Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))), ...more });

test("#6004 a sound project passes as the same object; the Layout's repeated pictures too", () => {
  const d = good(); assert.equal(opened(d), d);
  const many = good(); many.layoutPages.push({ ...copy(many.layoutPages[0]), id: "p3", name: "Page 3" }); many.layoutPages = copy(poolLayoutImages(many.layoutPages)); assert.ok(many.layoutPages.__layoutImages); assert.equal(opened(many), many);
  for (const k of ["rasters", "sectionImages", "layoutPages", "layoutTemplates", "interpretations"]) { const e = good(); e[k] = null; assert.equal(opened(e), e); delete e[k]; assert.equal(opened(e), e); }
});

test("#6004 raster values: only they are left out, and named; the picture and the other rasters stay", () => {
  for (const [how, harm] of Object.entries(HARM)) {
    const d = good(); d.rasters[0].grid.values = harm(values); const out = opened(d);
    assert.deepEqual(out[LEFT], ["rasters (Mag, values)"], how); assert.deepEqual(out.rasters[0], less(d.rasters[0], ["grid"])); assert.equal(out.rasters[1], d.rasters[1]); assert.equal(out.rasters[2], d.rasters[2]);
    for (const k of ["maxValues", "minValues"]) { const e = good(); e.rasters[0].grid[k] = harm(values); const o = opened(e); assert.deepEqual(o[LEFT], ["rasters (Mag, highest and lowest values)"], how); assert.deepEqual(o.rasters[0], { ...e.rasters[0], grid: less(e.rasters[0].grid, ["maxValues", "minValues"]) }); }
  }
  for (const spoil of [(g) => { g.nx = 41; }, (g) => { g.ny = 0; }, (g) => { g.nx = "40"; }, (g) => { g.x0 = null; }, (g) => { g.dy = null; }, (g) => { delete g.values; }, (g) => { g.values = 5; }]) { const d = good(); spoil(d.rasters[2].grid); assert.deepEqual(opened(d)[LEFT], ["rasters (Gravity, values)"]); }
  const list = good(); list.rasters[2].grid.values = Array(1200).fill(1); assert.equal(opened(list), list, "a list of numbers, as an old file may have"); list.rasters[2].grid.values.pop(); assert.deepEqual(opened(list)[LEFT], ["rasters (Gravity, values)"]);
  const bad = good(); bad.rasters[2].grid.values = HARM["cut by 4"](values); assert.throws(() => reprojectValueGrid(bad.rasters[2].grid, "EPSG:26909", "EPSG:26910"), "what it did before");
});

test("#6004 an interpretation's solved block: left out, its model to run again; its order, settings and outputs stay", () => {
  for (const [how, harm] of Object.entries(HARM)) {
    const d = good(); d.interpretations.list[0].block.ids = harm(d.interpretations.list[0].block.ids); const out = opened(d);
    assert.deepEqual(out[LEFT], ["interpretations (With F2, block)"], how); assert.deepEqual(out.interpretations, { active: "a", list: [{ ...d.interpretations.list[0], block: null, rerun: true }, d.interpretations.list[1], d.interpretations.list[2]] });
    const read = interpretationsFromFile(out.interpretations); assert.equal(read.list[0].rerun, true); assert.deepEqual(Array.from(unpackBlock(read.list[1].block).ids), Array.from(ids));
  }
  for (const spoil of [(b) => { b.resolution[0]++; }, (b) => { b.resolution = [12, 10]; }, (b) => { b.extent.pop(); }, (b) => { b.extent[2] = null; }, (b) => { b.origin.x = null; }, (b) => { b.resolution = [0, 10, 8]; }, (b) => { delete b.ids; }]) { const d = good(); spoil(d.interpretations.list[1].block); assert.deepEqual(opened(d)[LEFT], ["interpretations (Without F2, block)"]); }
});

test("#6004 pictures of rasters and section images: only the picture is left out", () => {
  for (const [how, harm] of Object.entries(HARM)) for (const [name, src] of Object.entries({ PNG, JPEG, WEBP, SVG })) {
    const d = good(); d.rasters[0].dataUrl = harm(src); const out = opened(d); assert.deepEqual(out[LEFT], ["rasters (Mag, picture)"], `${name} ${how}`); assert.deepEqual(out.rasters[0], less(d.rasters[0], ["dataUrl"])); assert.equal(b64ToF32(out.rasters[0].grid.values).length, 1200);
  }
  const cut = HARM["cut by 16"], d = good(); d.rasters[1].legendImage.dataUrl = cut(PNG2); d.sectionImages[0].dataUrl = cut(PNG); const out = opened(d);
  assert.deepEqual(out[LEFT], ["rasters (Geology, colour bar)", "sectionImages (Section 100N, picture)"]); assert.deepEqual(out.rasters[1], less(d.rasters[1], ["legendImage"])); assert.deepEqual(out.sectionImages[0], less(d.sectionImages[0], ["dataUrl"]));
  const e = good(); e.sectionImages[0].dataUrl0 = cut(JPEG); const o = opened(e); assert.deepEqual(o[LEFT], ["sectionImages (Section 100N, first picture)"]);
  assert.deepEqual(o.sectionImages[0], less(e.sectionImages[0], ["dataUrl0", "corners0", "width0", "height0"]), "nor the corners that went with it: Reset would put the changed picture there");
  const all = good(); Object.assign(all.rasters[0], { dataUrl: cut(PNG) }); all.rasters[0].grid.values = cut(values); all.rasters.push(null); assert.deepEqual(opened(all)[LEFT], ["rasters (Mag, values, picture)", "rasters (no. 4)"]);
});

test("#6004 pictures on Layout pages and in templates: the element stays; a repeated one is named once, with its pages", () => {
  const cut = HARM["cut by 16"], d = good(); d.layoutPages[0].elements[0].src = cut(SVG); d.layoutPages[0].elements[2].items[0][2].image = cut(PNG2); const out = opened(d);
  assert.deepEqual(out[LEFT], ["layoutPages (Page 1, picture)"]); assert.equal(out.layoutPages[1], d.layoutPages[1]); assert.deepEqual(out.layoutPages[0].elements[0], { ...d.layoutPages[0].elements[0], src: null }); assert.equal(out.layoutPages[0].elements[1], d.layoutPages[0].elements[1]); assert.deepEqual(out.layoutPages[0].elements[2].items, [["Lith", null, { image: null }]]);
  const t = good(); t.layoutTemplates[0].elements[0].src = cut(PNG); assert.deepEqual(opened(t)[LEFT], ["layoutTemplates (Sheet, picture)"]);
  const atlas = () => { const a = good(); a.layoutPages = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, name: `Hole ${i + 1}`, elements: [image("logo", PNG), image("own", url("image/png", png(i + 3)))] })); a.layoutPages = copy(poolLayoutImages(a.layoutPages)); return a; };
  const one = atlas(); one.layoutPages.images[2] = cut(one.layoutPages.images[2]); const o = opened(one); assert.deepEqual(o[LEFT], ["layoutPages (Hole 2, picture)"]); const pages = expandLayoutImages(o.layoutPages); assert.deepEqual(pages.map((p) => p.elements.map((e) => !!e.src)), [[true, true], [true, false], [true, true], [true, true], [true, true], [true, true]]);
  const every = atlas(); every.layoutPages.images[0] = cut(every.layoutPages.images[0]); assert.deepEqual(opened(every)[LEFT], ["layoutPages (Hole 1, Hole 2, Hole 3, …, picture)"]);
  const gone = atlas(); gone.layoutPages.images.pop(); assert.deepEqual(opened(gone)[LEFT], ["layoutPages (Hole 6, picture)"], "an address past the list");
});

test("#6004 what a sound picture may be", () => {
  const ok = (src) => { const d = good(); d.rasters[0].dataUrl = src; assert.equal(opened(d), d, src.slice(0, 60)); };
  ok(url("image/png", Buffer.concat([png(), Buffer.from("something after it")]))); ok(url("image/jpeg", Buffer.concat([jpeg, noise(9000)]))); ok(url("image/png", jpeg)); // a JPEG under another name is drawn all the same
  ok(url("image/svg+xml", `${svg}\n<!-- made by a program -->\n`)); ok(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`); ok(`data:image/svg+xml,${svg}`); ok(url("image/bmp", Buffer.concat([Buffer.from("BM"), noise(500)]))); ok("https://example.com/a.png"); ok(url("image/gif", Buffer.concat([Buffer.from("GIF89a"), noise(400), Buffer.from([0x3b])])));
  const no = (src) => { const d = good(); d.rasters[0].dataUrl = src; assert.deepEqual(opened(d)[LEFT], ["rasters (Mag, picture)"], String(src).slice(0, 60)); };
  no("data:"); no("data:image/png;base64,"); no("data:image/png;bas"); no(5); no({}); no(`data:image/svg+xml,${svg.slice(0, -20)}`); no(url("image/gif", Buffer.concat([Buffer.from("GIF89a"), noise(400)]).subarray(0, 299))); no(url("image/png", noise(500)));
});

// the pictures that come with the program: none may be called damaged
test("#6004 every picture in the repository is sound", () => {
  const MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" }, files = [];
  const walk = (dir) => { for (const e of readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) { if (e.isDirectory()) walk(`${dir}${encodeURIComponent(e.name)}/`); else if (MIME[e.name.split(".").pop()]) files.push(`${dir}${encodeURIComponent(e.name)}`); } };
  for (const d of ["../website/", "../src/", "../public/", "../docs/"]) if (existsSync(new URL(d, import.meta.url))) walk(d);
  assert.ok(files.length > 50, String(files.length));
  const rasters = files.map((f) => ({ name: f, dataUrl: url(MIME[f.split(".").pop()], f.endsWith(".svg") ? readFileSync(new URL(f, import.meta.url), "utf8").trimEnd() /* a cut line break is no loss */ : readFileSync(new URL(f, import.meta.url))) })); assert.deepEqual(withoutBadCounts({ rasters })[LEFT], undefined);
  for (const cut of [4, 16]) { const left = withoutBadCounts({ rasters: rasters.map((r) => ({ ...r, dataUrl: r.dataUrl.slice(0, -cut) })) })[LEFT]; assert.equal(left.length, rasters.length, `every one cut by ${cut} is seen`); }
});

test("#6004 opened, saved under another name and opened again; Restore, the tab behind too", { timeout: 90000 }, async () => {
  const cut = HARM["cut by 16"], d = good(); d.rasters[0].grid.values = cut(values); d.rasters[1].dataUrl = cut(WEBP); d.interpretations.list[0].block.ids = cut(d.interpretations.list[0].block.ids); d.layoutPages[1].elements[0].src = cut(WEBP); d.sectionImages[0].dataUrl = cut(PNG);
  const names = ["rasters (Mag, values)", "rasters (Geology, picture)", "sectionImages (Section 100N, picture)", "interpretations (With F2, block)", "layoutPages (Page 2, picture)"], text = JSON.stringify(d), file = "C:/p/bad.geostrix.json";
  const see = (s) => { assert.deepEqual(s.rasters.map((r) => [r.id, !!r.dataUrl, !!r.grid]), [["r1", true, false], ["r2", false, false], ["r3", true, true]]); assert.equal(s.sectionImages[0].corners.length, 4); assert.deepEqual(s.interpretations.list.map((r) => [r.name, !!r.block, !!r.rerun]), [["With F2", false, true], ["Without F2", true, false], ["Not run", false, false]]); assert.deepEqual(s.layoutPages.map((p) => p.elements.length), [3, 1]); assert.equal(s.layoutPages[1].elements[0].worldWidthAtCaptureM, 900); };
  reset(); fake.disk.set(file, text); const m = await mount();
  try {
    const open = async (f) => { let r; await m.run(async () => { r = await m.s.openProject({ ok: true, content: fake.disk.get(f), filePath: f, name: f.split("/").pop() }); }, 400); return r; };
    assert.deepEqual((await open(file)).dropped, names); see(m.s);
    const { done } = await m.save(); const w = await answer(m, { filePath: "C:/p/new.geostrix.json" }); assert.equal(w.via, "saveFile", "Save asks where"); assert.equal((await done).ok, true); assert.equal(fake.disk.get(file), text);
    await m.run(() => m.s.closeWorkspaceTab(m.s.activeTabId), 200); assert.deepEqual((await open("C:/p/new.geostrix.json")).dropped, []); see(m.s);
  } finally { await m.unmount(); }
  reset(); fake.autosave = JSON.stringify({ ...d, backgroundTabs: [{ name: "Behind", payload: { ...d, project: { name: "Behind" } } }] }); const kept = fake.autosave, w = await mount();
  try {
    let found; await w.run(async () => { found = await w.s.checkAutosave(); }, 400); assert.deepEqual(found.damaged, [...names, ...names.map((n) => `Behind: ${n}`)]); assert.equal(fake.kept[0], kept);
    await w.run(() => w.s.restoreAutosave(found.data), 200); see(w.s); await w.run(() => w.s.switchToTab(w.s.workspaceTabs.find((t) => t.name === "Behind").id), 500); see(w.s);
  } finally { await w.unmount(); }
});
