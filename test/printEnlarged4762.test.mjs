// TASKS.csv #4762 — a frame enlarged and not captured again shows its picture scaled up to cover it: the export's scale, bar, caption and grid say so. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { printPassItems, pagesWithPrintSrcs, PRINT_DPI } from "../src/lib/layoutPrintPass.js";
import { viewportScaleText, pageScaleText, worldToVp, coverScale, capturedSize } from "../src/lib/layoutGeometry.js";
import { withLiveScaleBars } from "../src/lib/layoutLinks.js";

// 400 x 400 px showing 400 x 400 m, the frame then dragged to 800 x 400
const cap = (more) => ({ id: "v", type: "viewport", src: "data:a", trueScale: true, planView: true, w: 800, h: 400, capW: 400, capH: 400, worldHeightAtTarget: 400, targetWorld: { x: 1000, y: 2000 }, cameraAzimuthDeg: 0, ...more });
const bar = { id: "b", type: "scale", boundTo: "v", meters: 100, pxPerMeter: 1, x: 0, y: 0 };
const printed = (el, srcs) => pagesWithPrintSrcs([{ id: "p", elements: [el, bar] }], srcs || {})[0].elements;

test("#4762 100 m on an enlarged free-scale frame prints 200 px long, captioned to match", () => {
  const [vp, b] = withLiveScaleBars(printed(cap()));
  assert.equal(b.meters * b.pxPerMeter, 200);
  assert.equal(viewportScaleText(vp), "1 : 1,890");
  assert.equal(pageScaleText([vp]), "1 : 1,890");
});

test("#4762 an enlarged fixed-scale frame: half the denominator, and the picture's points stay where the cover puts them", () => {
  const before = cap({ fixedScale: 5000, capturedFixedScale: 5000, worldHeightAtTarget: 5000 * 400 * 0.0254 / 96 });
  const [vp] = printed(before);
  assert.equal(viewportScaleText(vp), "1 : 2,500");
  assert.equal(pageScaleText([vp]), "1 : 2,500");
  const size = capturedSize(vp);
  assert.equal(coverScale(vp.w, vp.h, size.w, size.h), 1); // drawn at its own size: the same picture on the sheet
  assert.deepEqual([size.w, size.h], [800, 800]);
  const at = { x: 1100, y: 2000 };
  assert.deepEqual(worldToVp(vp, at.x, at.y), worldToVp(before, at.x, at.y).map((d) => d * 2));
});

test("#4762 the print pass renders the same ground, at 300 dpi of the size it prints", () => {
  const [it] = printPassItems([{ id: "p", elements: [cap()] }]);
  assert.deepEqual([it.elementW, it.elementH, it.mPerPx, it.dpi], [400, 400, 1, PRINT_DPI * 2]);
  assert.equal(printed(cap(), { "p/v": "data:print" })[0].src, "data:print");
});

test("#4762 a cropped or unchanged frame is left as it is", () => {
  for (const el of [cap({ w: 300, h: 200 }), cap({ w: 400 })]) {
    const pages = [{ id: "p", elements: [el] }];
    assert.equal(pagesWithPrintSrcs(pages, {}), pages);
    assert.equal(printPassItems(pages)[0].dpi, PRINT_DPI);
  }
});
