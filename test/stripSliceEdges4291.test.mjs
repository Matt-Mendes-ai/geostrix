// TASKS.csv #4291 (Kendal review, a regression of part of #3856) — a strip log split over pages: the last page ran 1.1 m past the hole (the captions
// under the tracks had grown to 34 px, #3900, while the split said 30, and colour keys sit under them), each continuation page cut its tracks' range
// captions ('0–1') at the header strip, and the new pages were named for the page ('Page 7 (2)'), not the hole. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripLogGeometry, splitStripLog, PAD_TOP, PAD_BOTTOM, HEAD_PX } from "../src/lib/stripLogPages.js";

// SYNTHETIC: a 604.72 m hole at 3.78 px/m, an 84 px band on top, the captions (34 px) and two rows of colour keys (32 px) under the last metre
function logEl({ depth = 604.72, ppm = 3.78, band = 84, foot = 34 + 32, width = 540, withFoot = true } = {}) {
  const total = band + PAD_TOP + depth * ppm + foot;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-band} ${width} ${total}" width="${width}" height="${total}"><rect width="10" height="10"/></svg>`;
  return { id: "log1", type: "image", label: "Strip log — DH-23-002", src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, naturalW: width, naturalH: total, depthHeightAtCaptureM: total / ppm, x: 40, y: 40, w: 300, h: 300 * (total / width), aspect: width / total, ...(withFoot ? { stripFootPx: foot } : {}) };
}

test("#4291 the last page ends at the hole's last metre, whatever the window drew under it", () => {
  const g = stripLogGeometry(logEl());
  assert.ok(Math.abs(g.d1 - 604.72) < 1e-6, String(g.d1));
  const r = splitStripLog(logEl(), { pageW: 794, pageH: 1123, denom: 1000 });
  assert.ok(r.pages.length >= 3, String(r.pages.length));
  assert.ok(Math.abs(r.pages.at(-1).to - 604.72) < 1e-6, String(r.pages.at(-1).to));
  // every continuation page copies the whole caption band from under the last depth label (#5705: 4 px below the last metre; the captions' tops are 5 px or more below it)
  for (const p of r.pages.slice(0, -1)) assert.deepEqual(p.parts.at(-1), [g.naturalH - 62, g.naturalH]);
  // a picture sent before the field existed: the window's 34 px
  assert.equal(PAD_BOTTOM, 34);
  assert.ok(Math.abs(stripLogGeometry(logEl({ foot: 34, withFoot: false })).d1 - 604.72) < 1e-6);
});

test("#4291 the header strip a continuation page copies holds the tracks' range captions whole and none of the first depth label", () => {
  const sl = readFileSync(new URL("../src/components/StripLog.jsx", import.meta.url), "utf8");
  // the caption: 10 px text on a baseline 5 px above the header line (its glyphs end there); the 0 m label: 10 px text on a baseline 3.5 px under it,
  // so its digits reach about 3.8 px above the line
  assert.match(sl, /y=\{PAD_TOP - 5\}[^>]*fontSize="10" textAnchor="middle" fill="#65717e">\{barCaption\(t\)\}/);
  assert.match(sl, /<text x=\{DEPTH_COL_W - 7\} y=\{sy\(d\) \+ 3\.5\} fontSize="10" textAnchor="end"/);
  assert.ok(HEAD_PX >= PAD_TOP - 5 + 0.3, "the caption's baseline is inside the strip");
  assert.ok(HEAD_PX <= PAD_TOP + 3.5 - 0.73 * 10 - 0.3, "the first depth label's top is outside it");
  const r = splitStripLog(logEl(), { pageW: 794, pageH: 1123, denom: 1000 });
  assert.deepEqual(r.pages[1].parts[0], [84, 84 + HEAD_PX]);
  assert.match(sl, /stripFootPx: H \+ keyH - sy\(d1\)/);
});

test("#4291 wiring: the picture's caption band travels with it to Layout, and the new pages are named for the hole", () => {
  const l = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.equal((l.match(/\.\.\.\(img\.stripFootPx > 0 \? \{ stripFootPx: img\.stripFootPx \} : \{\}\)/g) || []).length, 2, "a new picture and a replaced one");
  assert.match(l, /name: `\$\{hole\} \(\$\{j \+ 2\}\)`/);
});
