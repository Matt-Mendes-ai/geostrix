// TASKS.csv #5703 — the 2D DC / IP section PNG's caption line was wider than the 1600 px image and was cut off at its right end. It now
// wraps, the plot moving down to make room. Canvas stand-in: a letter is half its font size wide, about what Exo 2 measures.
import test from "node:test";
import assert from "node:assert/strict";
import { renderDcipSectionPng } from "../src/lib/dcipSectionImage.js";
import { sectionHeaderLine } from "../src/lib/blockModelExport.js";

function draw(args) {
  const texts = [], frames = [];
  const size = (font) => Number(/([\d.]+)px/.exec(font)[1]);
  const state = { font: "10px x", textAlign: "left", textBaseline: "alphabetic" };
  const saved = [];
  const g = new Proxy(state, { get: (t, k) => (k === "save" ? () => saved.push({ ...t }) : k === "restore" ? () => Object.assign(t, saved.pop()) : k === "measureText" ? (s) => ({ width: s.length * size(t.font) * 0.5 })
    : k === "fillText" ? (s, x, y) => texts.push({ s, x, y, px: size(t.font), w: s.length * size(t.font) * 0.5, align: t.textAlign })
      : k === "strokeRect" ? (x, y, w, h) => frames.push({ x, y, w, h })
        : k === "createPattern" ? () => "hatch" : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const was = globalThis.document;
  const canvas = { getContext: () => g, toDataURL: () => "data:image/png;base64,AA" };
  let made = 0;
  globalThis.document = { createElement: () => (made++ ? { getContext: () => g } : canvas) }; // the hatch tile is a canvas of its own
  try { return { img: renderDcipSectionPng(args), texts, frames, canvas }; } finally { globalThis.document = was; }
}

// every part the caption can have at once: azimuth, a large misfit, the hatch's rule and the DOI line
const cells = { s: [], z: [], ds: [], dz: [], resistivity: [], support: [], doi: [], chargeability: [] };
for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) {
  cells.s.push(25 + i * 50); cells.z.push(-25 - j * 50); cells.ds.push(50); cells.dz.push(50);
  cells.resistivity.push(100 + i); cells.support.push(1); cells.doi.push(j < 2 ? 0.1 : 0.5); cells.chargeability.push(5 + j);
}
const result = { cells, electrodes: [[0, 0], [250, 0], [500, 0]], phi_d: 12345, target: 30, ip: { phi_d: 12345, target: 30 }, doiMethod: { threshold: 0.2, misfitOfEachRun: [1, 1.1] } };

for (const field of ["resistivity", "chargeability"]) {
  test(`#5703: the longest ${field} caption is all on the image, above the section`, () => {
    const { img, texts, frames, canvas } = draw({ result, name: "L1", field, cutoff: 0.02, azimuth: 360, outline: [[0, 0], [500, 0]] });
    const title = texts.find((t) => / DC\/IP line /.test(t.s));
    const caption = texts.filter((t) => t.y < frames[0].y && t.align === "left" && t.px < title.px).filter((t) => !/^[NSEW]{1,2}$/.test(t.s));
    assert.equal(caption.map((t) => t.s).join(" ").replace(/ · /g, " ").replace(/ ·(?= |$)/g, ""),
      "2.5D SimPEG inversion azimuth 360° (grid) misfit " + /misfit (\S+)×/.exec(caption.map((t) => t.s).join(" "))[1] + "× the target vertical exaggeration " + img.verticalExaggeration.toFixed(1)
      + "× hatched = below the depth the data see (no cell at or beneath it reaches support 0.02) dashed = DOI index 0.2 (Oldenburg & Li, median over 5 columns)", "nothing of it is lost");
    for (const t of caption) assert.ok(t.x + t.w <= img.width, `${Math.round(t.x + t.w)} px of ${img.width}: ${t.s}`);
    const compass = texts.find((t) => /^[NSEW]{1,2}$/.test(t.s));
    assert.ok(caption.length > 1 && caption.every((t, i) => !i || t.y >= caption[i - 1].y + t.px), "lines one under the other");
    assert.ok(caption.at(-1).y + caption.at(-1).px * 0.25 <= compass.y - compass.px, "clear of the compass names over the plot");
    assert.equal(canvas.height, img.height);
    assert.ok(frames[0].y + frames[0].h < img.height);
  });
}

// TASKS.csv #5772 — the title said "line" before the line's name: a line from line.csv read "DC/IP line line"
test("#5772 the title leaves 'line' out when the name begins with it", () => {
  for (const [name, said] of [["line", "DC/IP line"], ["Line 100N", "DC/IP Line 100N"], ["LINE_5", "DC/IP LINE_5"], ["L1", "DC/IP line L1"], ["Lineament", "DC/IP line Lineament"]]) {
    const { texts } = draw({ result, name, field: "resistivity", cutoff: 0.02, azimuth: 90, outline: [[0, 0], [500, 0]] });
    assert.ok(texts.some((t) => t.s === `Resistivity — ${said}`), `${name}: ${texts.find((t) => / DC\/IP /.test(t.s))?.s}`);
    const head = sectionHeaderLine({ section: { line: name, widthM: 50, azimuthDeg: 90 } });
    assert.ok(head.startsWith(`2D section of ${said}: `), head);
  }
});
