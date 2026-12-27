// TASKS.csv #4300 (Kendal review, #4292 item 6; design note docs/ideas/layout-sheet-fitting.md 1.3) — an Atlas template with no {hole_id} text gave pages that differed only by their
// name: the pages now get a heading with the hole id (a tick in the dialog, on when the template has none). Synthetic data.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { generateAtlasPages, holeIdHeading, HOLE_HEADING } from "../src/lib/atlas.js";
import { atlasNotes } from "../src/lib/atlasChoice.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const page = { w: 1123, h: 794 };
const collars = [{ hole_id: "H-1", x: 1, y: 2, z: 3, azimuth: 90, dip: -60, length: 100 }, { hole_id: "H-2", x: 5, y: 6, z: 3, azimuth: 90, dip: -60, length: 120 }];
const run = (templateElements, holeHeading) => generateAtlasPages({ mode: "hole", items: ["H-1", "H-2"], templateElements, collars, layers: {}, includeStripLog: false, page, holeHeading });

test("the heading goes to the first clear spot from the top-left margin, and nowhere when none is clear", () => {
  const h = holeIdHeading([], page);
  assert.deepEqual([h.x, h.y, h.w, h.type, h.text, h.bold], [40, 40, HOLE_HEADING.w, "text", "{hole_id}", true]);
  // a title at the top left: the heading moves clear of it
  const t = [{ id: "title", type: "title", x: 40, y: 30, w: 600, h: 50, text: "Report" }];
  const h2 = holeIdHeading(t, page);
  assert.ok(h2 && (h2.y >= 80 || h2.x >= 640), JSON.stringify(h2));
  // a template that fills the page leaves no clear spot
  assert.equal(holeIdHeading([{ id: "map", type: "viewport", x: 0, y: 0, w: 1123, h: 794 }], page), null);
});

test("a token-less template gets each page's own hole id as a heading; with the tick off, or a token present, nothing is added", async () => {
  const template = [{ id: "title", type: "title", x: 40, y: 30, w: 600, h: 50, text: "Drill report" }];
  const on = await run(template, true);
  assert.equal(on.length, 2);
  for (const [i, id] of ["H-1", "H-2"].entries()) {
    const added = on[i].elements.filter((e) => e.id === "hole_id");
    assert.equal(added.length, 1);
    assert.equal(added[0].text, id); // substituted: the page prints its own hole
    assert.equal(on[i].noHeading, false);
    assert.equal(on[i].elements.length, template.length + 1);
  }
  const off = await run(template, false);
  assert.ok(off.every((p) => p.elements.length === template.length && !p.noHeading));
});

test("a full template is left as it was and the page says it had no room", async () => {
  const full = [{ id: "map", type: "viewport", x: 0, y: 0, w: 1123, h: 794 }];
  const r = await run(full, true);
  assert.ok(r.every((p) => p.noHeading === true && p.elements.length === 1));
});

test("the dialog: a switch for holes replaces the orange line, which stays for sections", () => {
  const m = read("src/components/GenerateAtlasModal.jsx");
  assert.match(m, /const holeHeading = mode === "hole" && !hasPlaceholders && printId;/);
  assert.match(m, /\{!hasPlaceholders && <SwitchLine label=\{tr\("Hole id printed"\)\} checked=\{printId\} onChange=\{setPrintId\} \/>\}/);
  assert.ok(atlasNotes({ mode: "section" }, { ids: ["s"], hasTokens: false }).some((n) => n.key === "noToken"));
  assert.ok(!atlasNotes({ mode: "hole", tracks: { assay: [], custom: [] } }, { ids: ["a"], hasTokens: false }).some((n) => n.key === "noToken"));
  assert.equal((m.match(/holeHeading \}\);/g) || []).length, 2); // both generateAtlasPages calls
  assert.equal(m.includes("and its strip log image"), false);
  assert.match(m, /tr\("\{n\} page\(s\) had no room for the hole id\.", \{ n: noHeadPages \}\)/);
});
