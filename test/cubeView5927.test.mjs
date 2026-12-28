// TASKS.csv #5927 — a hyperspectral file looked at before it is imported: the pixel clicked is the file's own pixel, whichever way the file runs; the picture is
// read in steps; the project's map units lie where they should on it. Made-up files, each value telling its band, column and row.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeArrayBuffer } from "geotiff";
import { openCube, cubePictures, cubePixels, cubeClient, cubeReader, spectraMean, viewBands } from "../src/lib/cubeView.js";
import { cubePlace, cubeOutlines, pixelXY } from "../src/lib/cubeOutlines.js";
import { graphBands, graphRuns, canRemove } from "../src/lib/cubeGraph.js";
import { reprojectXY } from "../src/lib/reproject.js";

const B = 12, W = 30, H = 20, wl = [480, 560, 660, 860, 1380, 1650, 1850, 2100, 2200, 2250, 2300, 2350];
const at = (b, c, r) => 0.1 + b * 0.05 + c * 0.001 + r * 0.00003;
function tiff({ turned = false, w = W, h = H, change = null, epsg = 32609 } = {}) {
  const data = new Float32Array(w * h * B);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) for (let b = 0; b < B; b++) { const v = at(b, c, r); data[((turned ? h - 1 - r : r) * w + (turned ? w - 1 - c : c)) * B + b] = change ? change(b, c, r, v) : v; }
  const placed = turned ? { ModelTransformation: [-60, 0, 0, 500000 + w * 60, 0, 60, 0, 6000000 - h * 60, 0, 0, 0, 0, 0, 0, 0, 1] } : { ModelPixelScale: [60, 60, 0], ModelTiepoint: [0, 0, 0, 500000, 6000000, 0] };
  return new File([writeArrayBuffer(data, { width: w, height: h, SamplesPerPixel: B, BitsPerSample: Array(B).fill(32), SampleFormat: Array(B).fill(3), PlanarConfiguration: 1, PhotometricInterpretation: 1, GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: epsg, ...placed })], "cube.tif");
}
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} / ${b}`);

for (const turned of [false, true]) test(`a click is the file's own pixel${turned ? ", in a file that runs right to left and bottom up" : ""}`, async () => {
  const cube = await openCube(tiff({ turned }));
  assert.deepEqual(cube.info.bbox, [500000, 6000000 - H * 60, 500000 + W * 60, 6000000]);
  assert.equal(cube.info.epsg, 32609);
  for (const [c, r] of [[0, 0], [29, 0], [7, 13], [29, 19]]) { const { spectra, asked } = await cubePixels(cube, c, r); assert.equal(asked, 1); spectra[0].forEach((v, b) => near(v, at(b, c, r))); }
  const { mean, lo, hi } = spectraMean((await cubePixels(cube, 7, 13, 3)).spectra);
  near(mean[4], at(4, 7, 13)); near(lo[4], at(4, 6, 12)); near(hi[4], at(4, 8, 14));
  assert.deepEqual(pixelXY(cube.info, 7, 13), [500000 + 7.5 * 60, 6000000 - 13.5 * 60]);
});

test("3 x 3 at the picture's corner and beside a gap: the pixels that have data, and how many were asked for", async () => {
  const cube = await openCube(tiff({ change: (b, c, r, v) => (c === 10 ? -9999 : v) }));
  assert.equal((await cubePixels(cube, 0, 0, 3)).spectra.length, 4);
  const side = await cubePixels(cube, 11, 5, 3);
  assert.deepEqual([side.spectra.length, side.asked], [6, 9]);
  near(spectraMean(side.spectra).mean[0], at(0, 11.5, 5), 1e-6);
  assert.deepEqual((await cubePixels(cube, 10, 5)).spectra, []);
});

test("an empty band is a gap in the pixel's spectrum, so in the reference made from it", async () => {
  const cube = await openCube(tiff({ change: (b, c, r, v) => (b === 4 || b === 6 ? -0.01 : v) }));
  const { spectra } = await cubePixels(cube, 3, 3, 1, [4, 6]);
  assert.deepEqual([...spectra[0]].flatMap((v, b) => (Number.isNaN(v) ? [b] : [])), [4, 6]);
});

for (const turned of [false, true]) test(`the picture: both views from one pass, the brighter side where it is, clear where there is no data${turned ? " (turned file)" : ""}`, async () => {
  const cube = await openCube(tiff({ turned, change: (b, c, r, v) => (r === 2 && c < 3 ? -9999 : v) })), { natural: p, swir } = await cubePictures(cube, wl);
  assert.deepEqual([p.width, p.height, swir.width], [W, H, W]);
  const px = (c, r) => [...p.data.slice((r * W + c) * 4, (r * W + c) * 4 + 4)];
  assert.ok(px(0, 5)[0] < 10 && px(29, 5)[0] > 245 && px(0, 5)[3] === 255);
  assert.deepEqual([px(0, 2)[3], px(2, 2)[3], px(3, 2)[3]], [0, 0, 255]);
});

for (const turned of [false, true]) test(`a large file is thinned to the picture's size, block by block${turned ? " (turned file)" : ""}`, async () => {
  const cube = await openCube(tiff({ turned, w: 90, h: 200, change: (b, c, r, v) => (c >= 44 && c < 48 ? -9999 : v) })), rows = [];
  const { image } = cube;
  cube.image = { getTileHeight: () => 1, readRasters: (o) => { rows.push(o.window[3] - o.window[1]); return image.readRasters(o); } }; // as a file of one-row strips
  const { natural: p } = await cubePictures(cube, wl, [], 50);
  assert.deepEqual([p.width, p.height, p.step], [23, 50, 4]);
  assert.deepEqual(Array.from({ length: 23 }, (_, i) => i).filter((i) => !p.data[(7 * 23 + i) * 4 + 3]), [11], "columns 44 to 47 are the picture's twelfth");
  assert.ok(rows.length > 1 && Math.max(...rows) <= 64, rows.join());
  assert.equal([...p.data].filter((v, i) => i % 4 === 3 && v === 0).length, 50, "no line left out");
});

test("a view needs its bands: near enough and not empty", () => {
  assert.deepEqual(viewBands(wl, "natural"), [2, 1, 0]);
  assert.deepEqual(viewBands(wl, "swir"), [8, 5, 3]);
  assert.deepEqual(viewBands(wl, "swir", [8]), [9, 5, 3]);
  assert.equal(viewBands(wl.map((w) => w + 700), "natural"), null);
});

test("the reader in a worker: answers go to their own question; a worker that dies leaves the page to it; a closed one answers nothing", async () => {
  const log = { ended: 0 }, worker = (dies) => { let r = null; const w = { terminate: () => { log.ended++; }, postMessage: (d) => setTimeout(async () => { if (d.file) { r = cubeReader(d.file); if (dies) w.onerror({ message: "gone" }); return; } if (!dies) try { w.onmessage({ data: { id: d.id, res: structuredClone(await r[d.op](...d.args)) } }); } catch (e) { w.onmessage({ data: { id: d.id, error: e.message } }); } }, 0) }; return w; };
  for (const dies of [false, true]) {
    const c = cubeClient(tiff(), { makeWorker: () => worker(dies) }), info = await c.open();
    assert.equal(info.bands, B);
    const [a, b] = await Promise.all([c.pixels(1, 1, 1, []), c.pixels(20, 4, 1, [])]);
    near(a.spectra[0][0], at(0, 1, 1)); near(b.spectra[0][0], at(0, 20, 4));
    assert.ok((await c.pictures(wl, [])).natural);
    c.close();
  }
  assert.ok(log.ended >= 1);
  await assert.rejects(cubeClient(new File(["no"], "a.tif"), { makeWorker: () => worker(false) }).open());
});

const info = { width: W, height: H, bbox: [500000, 6000000 - H * 60, 500000 + W * 60, 6000000] };
const ring = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
const layer = (features, more = {}) => ({ geomType: "polygon", styleField: "unit", categories: [{ value: "Sericite" }, { value: "Hidden", visible: false }], features, ...more });
const unit = (name, r) => ({ attributes: { unit: name }, parts: [r] });

test("map units on the picture: in its pixels, the name under the outline or, where another unit lies there, inside it", () => {
  const place = cubePlace({ fileEpsg: 32609, epsg: 32609 }), box = ring(500300, 5999400, 500600, 5999700); // columns 5 to 10, rows 5 to 10
  const one = cubeOutlines([layer([unit("Sericite", box), unit("Hidden", box), unit("Far", ring(600000, 5999400, 600300, 5999700))])], info, place);
  assert.deepEqual(one.map((o) => o.name), ["Sericite"]);
  assert.deepEqual(one[0].rings[0].slice(0, 3), [[5, 10], [10, 10], [10, 5]]);
  assert.deepEqual([one[0].under, one[0].label], [true, [7.5, 10]]);
  const two = cubeOutlines([layer([unit("Sericite", box), unit("Tuff", ring(500000, 5998800, 501800, 5999400))])], info, place);
  assert.deepEqual([two[0].under, two[0].label], [false, [7.5, 7.5]]);
  assert.deepEqual(cubeOutlines([layer([unit("Sericite", box)], { visible: false }), { ...layer([unit("Sericite", box)]), geomType: "polyline" }], info, place), []);
});

test("another CRS and a tied mine grid: there and back within a centimetre; one that cannot be converted draws nothing", () => {
  const p = cubePlace({ fileEpsg: 32609, epsg: 32610 }), q = p.toProject(500450, 5999190), w = reprojectXY(500450, 5999190, 32609, 32610), b = p.toFile(...q);
  near(q[0], w.x, 0.01); near(q[1], w.y, 0.01); near(b[0], 500450, 0.01); near(b[1], 5999190, 0.01);
  const tie = { epsg: 32609, a: Math.cos(0.3), b: Math.sin(0.3), tx: 500000, ty: 5999000 }, t = cubePlace({ fileEpsg: 32609, tie }), l = t.toProject(500450, 5999190), k = t.toFile(...l);
  near(k[0], 500450, 0.01); near(k[1], 5999190, 0.01); near(Math.hypot(...l), Math.hypot(450, 190), 0.01);
  assert.equal(cubePlace({ fileEpsg: 32609, epsg: null }), null);
  assert.deepEqual(cubePlace({ fileEpsg: null, epsg: 32609 }).toFile(1, 2), [1, 2]);
  assert.deepEqual(cubeOutlines([layer([])], info, null), []);
});

test("the graph: bands in wavelength order, the shortwave part with the continuum removed, water vapour named only when it is that", () => {
  assert.deepEqual(graphBands([900, 400, 600], false), [1, 2, 0]);
  assert.deepEqual(graphBands(wl, true).map((i) => wl[i]), [2100, 2200, 2250, 2300, 2350]);
  assert.equal(canRemove(wl), true); assert.equal(canRemove(wl.slice(0, 9)), false);
  const fine = Array.from({ length: 285 }, (_, i) => 381 + i * 7.43), gaps = fine.flatMap((w, i) => ((w > 1320 && w < 1440) || (w > 1770 && w < 1970) ? [i] : []));
  const g = graphRuns(fine, gaps);
  assert.equal(g.runs.length, 2); assert.equal(g.water, true);
  assert.equal(graphRuns(fine, [...gaps, 40]).water, false);
  assert.deepEqual(graphRuns(fine, []), { runs: [], water: false });
});

test("the ⋯ list stays inside its dialog, not inside the side pane the dialog was opened from", async () => {
  const { buildSync } = await import("esbuild"), out = buildSync({ stdin: { contents: 'export { keepInside } from "./src/components/toolParts.jsx";', resolveDir: fileURLToPath(new URL("..", import.meta.url)), loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", packages: "external", logLevel: "silent" }).outputFiles[0].text;
  const file = fileURLToPath(new URL(`./.keepInside-${process.pid}.mjs`, import.meta.url)); fs.writeFileSync(file, out);
  try {
    const { keepInside } = await import(pathToFileURL(file).href), old = [globalThis.getComputedStyle, globalThis.innerWidth];
    globalThis.getComputedStyle = (p) => p.style; globalThis.innerWidth = 1366;
    const el = (left, right, style, parentElement = null) => ({ style: { overflow: "visible", position: "static", ...style }, parentElement, getBoundingClientRect: () => ({ left, right }) });
    const opened = (list, parent) => { const box = el(...list, {}); keepInside({ currentTarget: { open: true, lastChild: box, parentElement: parent } }); return box.style.transform; };
    const pane = el(0, 300, { overflow: "auto" }), overlay = el(0, 1366, { position: "fixed" }, pane), dialog = el(93, 1273, { overflow: "hidden" }, overlay);
    assert.equal(opened([738, 968], dialog), "", "a dialog over a pane");
    assert.equal(opened([1150, 1380], dialog), "translateX(-115px)", "still inside the dialog");
    assert.equal(opened([200, 430], pane), "translateX(-138px)", "one in the pane itself");
    [globalThis.getComputedStyle, globalThis.innerWidth] = old;
  } finally { fs.rmSync(file, { force: true }); }
});

test("the window: no mineral is named by itself; the dashed curve is the picked USGS mineral; the picture is worked by keyboard too", () => {
  const tab = fs.readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8"), pic = fs.readFileSync(new URL("../src/components/CubePicture.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(tab, /Likely|matchReading|No clear match/);
  assert.match(tab, /const library = useMemo\(\(\) => \(mode === "match" && kind !== "rx" && refKind === "usgs" && usgsRef && wl \?/);
  assert.match(tab, /useState\(3\)/);
  assert.match(tab, /value: here\.mean/);
  for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) assert.ok(pic.includes(k));
  assert.match(pic, /tabIndex=\{0\} role="application"/);
});
