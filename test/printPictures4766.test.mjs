// TASKS.csv #4766 (audit GS-128) — a layout picture that failed to decode was passed over, the file was saved without it and the export said
// it was done. The print sheets' pictures are now read back: tried again, a viewport's 300 dpi image giving way to its page image, and what
// still fails is named and asked about before anything is saved, for PDF and PNG alike.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { decodePrintImages } from "../src/lib/layoutPrintPass.js";

// a print root as the function sees it: sheets of pictures, each under its element. readable: which sources decode, and how many reads fail first
function root(sheets, readable) {
  const tries = {};
  const make = ([id, src]) => {
    const node = {
      src,
      getAttribute: (n) => (n === "src" ? node.src ?? null : null),
      closest: () => ({ getAttribute: () => id }),
      decode: () => { tries[node.src] = (tries[node.src] || 0) + 1; return readable(node.src, tries[node.src]) ? Promise.resolve() : Promise.reject(new Error("EncodingError")); },
    };
    return node;
  };
  const built = sheets.map((list) => { const imgs = list.map(make); return { imgs, querySelectorAll: () => imgs }; });
  return { root: { querySelectorAll: (s) => (s === ".ge-print-page" ? built : built.flatMap((b) => b.imgs)) }, sheets: built, tries };
}
const pages = [
  { id: "p1", name: "Plan", elements: [{ id: "v", type: "viewport", src: "page200" }, { id: "logo", type: "logo", src: "logo" }] },
  { id: "p2", name: "Log", elements: [{ id: "s", type: "image", src: "strip", label: "Hole 1" }, { id: "gone", type: "logo" }] },
];
const sheets = [[["v", "print300"], ["logo", "logo"]], [["s", "strip"], ["s", "strip"], ["gone", undefined]]];
const named = (r) => r.missing.map((m) => `${m.page.name}/${m.el.id}`);

test("every picture reads: nothing to say", async () => {
  const f = root(sheets.map((s) => s.filter(([id]) => id !== "gone")), () => true);
  assert.deepEqual(await decodePrintImages(f.root, pages), { missing: [], fromPage: 0 });
});

test("what cannot be read is named once per element, with its page", async () => {
  const f = root(sheets, (src) => src === "print300" || src === "page200");
  const r = await decodePrintImages(f.root, pages);
  assert.deepEqual(named(r), ["Plan/logo", "Log/s", "Log/gone"], "the split strip log's two parts are one element; a picture with no source too");
});

test("a picture that reads on the second try is not reported", async () => {
  const f = root([[["logo", "logo"]]], (src, n) => n > 1);
  assert.deepEqual(await decodePrintImages(f.root, pages), { missing: [], fromPage: 0 });
  assert.equal(f.tries.logo, 2);
});

test("a viewport whose print image cannot be read prints its page image, and is counted", async () => {
  const f = root([[["v", "print300"]]], (src) => src === "page200");
  assert.deepEqual(await decodePrintImages(f.root, pages), { missing: [], fromPage: 1 });
  assert.equal(f.sheets[0].imgs[0].src, "page200", "that is what prints");
  const both = root([[["v", "print300"]]], () => false);
  assert.deepEqual([named(await decodePrintImages(both.root, pages)), both.sheets[0].imgs[0].src], [["Plan/v"], "page200"]);
});

test("the export asks before either a PNG or a PDF is made, and a No saves nothing", () => {
  const src = fs.readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  const from = src.indexOf("if (!printing) return;"), run = src.slice(from, src.indexOf("}, [printing]);", from)); // #5483: another effect on it comes first
  assert.doesNotMatch(run, /decode\(\)\.catch\(\(\) => null\)/, "a failure is not passed over");
  const read = run.indexOf("decodePrintImages("), ask = run.indexOf("askConfirm("), png = run.indexOf('printing.kind === "png") {'), pdf = run.indexOf("savePDF(");
  assert.ok(read > 0 && ask > read && png > ask && pdf > png, "read, asked, then the two kinds");
});
