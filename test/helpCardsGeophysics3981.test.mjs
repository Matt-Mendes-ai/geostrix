// TASKS.csv #3981 (batch C3 of #3967's plan) — the Geophysics Help pages as cards, on the pilots' pattern (src/help/CardPage.jsx). Point survey was a pilot (#3973).
// The generic limits (one line of at most 15 words, a picture, 2-4 key settings with gists, every sentence still found) are helpCards3973's, which loops over
// every card page; this file pins what is specific to these fourteen: the cautions in view, the routes, the pictures and the words seen first.
import test from "node:test";
import assert from "node:assert/strict";
import { wordsOf, countHelpPage } from "../scripts/word-count.mjs";

const { pageById, PAGES } = await import("../src/help/content.js");
const GEO = ["downhole-logs", "mt-soundings", "fdem-1d", "block-models", "mag-grav-inversion", "dcip", "terrain", "cell-budget", "omf", "magnetics", "gravity", "radiometrics", "em-surveys", "tem-lines"];
const MOVED = new Set(["block-models", "cell-budget", "omf"]); // TASKS.csv #5944: their group is in 3D Modelling
const cautions = (id) => (pageById(id).cautions || []).join(" | ").toLowerCase();

test("every Geophysics page is a card (with the pilot, Point survey), each with a strip of 3-4 short steps (none on the own-file pages); the full walk-through stays folded", () => {
  const OWN_FILE = new Set(["radiometrics", "fdem-1d", "mt-soundings", "block-models", "cell-budget", "omf"]); // Main: their steps only say "load your own file"; the figure carries them
  for (const id of [...GEO, "point-survey"]) { const p = pageById(id); assert.ok(p.line, `${id} is a card page`); assert.equal(p.area, id === "terrain" ? "Maps" : MOVED.has(id) ? "3D Modelling" : "Geophysics", id); } // #4419: Terrain opens from Maps
  for (const id of GEO) {
    const p = pageById(id);
    if (OWN_FILE.has(id)) assert.equal(p.strip, undefined, `${id}: no strip on an own-file page`);
    else assert.ok(p.strip?.length >= 3 && p.strip.length <= 4 && p.strip.every((s) => s.split(" ").length <= 4), `${id}: a strip of 3-4 steps, 4 words at most (#4324)`);
    assert.ok(p.howto.folded, `${id}: the walk-through is folded, so it stays behind More`);
  }
  assert.equal(PAGES.filter((p) => p.area === "Geophysics" && !p.line).length, 0);
});

test("#4419 the area in the ribbon's order: Surveys, then Drillholes (#5944: the models are in 3D Modelling)", () => {
  assert.deepEqual(PAGES.filter((p) => p.area === "Geophysics").map((p) => p.id), ["point-survey", "magnetics", "gravity", "radiometrics", "dcip", "em-surveys", "tem-lines", "borehole-em",
    "fdem-1d", "mt-soundings", "mag-grav-inversion", "downhole-logs"]);
});

test("#4404 a walk-through whose button Basic tools hides starts with All tools; none says Advanced mode", () => {
  for (const id of ["mag-grav-inversion", "omf"] /* #5956: the cell budget is in Block models, which Basic tools shows */) { assert.match(pageById(id).howto.steps[0], /^Press All tools/, id); assert.match(pageById(id).strip?.[0] || pageById(id).line, /All tools/, id); } // on the card: the strip, or the line where there is no strip
  for (const p of PAGES.filter((x) => x.area === "Geophysics")) assert.doesNotMatch(JSON.stringify(p), /Advanced mode/, p.id);
});

test("the protective cautions are in view (1D depths, one model of many, depth of investigation, regional, no tonnage, canopy, the ground)", () => {
  assert.match(cautions("mt-soundings"), /1d: under a 3d body they are wrong/);
  assert.match(cautions("fdem-1d"), /1d model is wrong under a 3d conductor/);
  assert.match(cautions("fdem-1d"), /below the depth of investigation the model is not data/);
  assert.match(cautions("block-models"), /one model of many that fit/);
  assert.match(cautions("mag-grav-inversion"), /one model of many that fit/);
  assert.match(cautions("mag-grav-inversion"), /invert an anomaly, never a derivative or rtp/);
  assert.match(cautions("mag-grav-inversion"), /no tonnage comes from the model/);
  assert.match(cautions("dcip"), /one model of many that fit/);
  assert.match(cautions("dcip"), /depth of investigation: extrapolated, not data/); // PROTECTIVE: DcipPanel
  assert.match(cautions("dcip"), /2\.5d: the ground is assumed not to change across the line/);
  assert.match(cautions("tem-lines"), /wrong under a 3d conductor/);
  assert.match(cautions("tem-lines"), /below the depth of investigation: a guess, not data/);
  assert.match(cautions("tem-lines"), /presets are approximate, not the real waveform/);
  assert.match(cautions("terrain"), /in forest it reads the canopy top/);
  assert.match(cautions("terrain"), /do not move the collars/);
  assert.equal(cautions("em-surveys"), "", "#4608: the chooser inverts nothing; the 1D caution is on TEM line data and FDEM 1D"); assert.match(cautions("fdem-1d"), /1d/);
  assert.match(cautions("gravity"), /observed gravity is not an anomaly yet/);
  assert.match(cautions("radiometrics"), /a surface signal, not a rock map/);
  assert.match(cautions("omf"), /omf v2 files are not read/);
  assert.match(pageById("point-survey").cautions[0], /not for resource estimation/);
});

test("pages with no warning of their own show their routes instead: Downhole logs, Magnetics; Cell budget's one caution is a caution, not a chip (#4571)", () => {
  assert.deepEqual(pageById("cell-budget").cautions, ["Applies when a model is read: import it again."]);
  assert.equal(pageById("cell-budget").instead, undefined);
  for (const id of ["downhole-logs", "magnetics"]) { assert.equal(pageById(id).cautions, undefined, id); assert.ok(pageById(id).instead.length >= 1, id); }
  assert.deepEqual(pageById("downhole-logs").instead.map((x) => x.page), ["grade-estimation"]);
});

test("'Use instead' chips: the plan's routes, each a link to a page that exists where it names one", () => {
  const to = (id) => (pageById(id).instead || []).map((x) => x.page);
  assert.deepEqual(to("block-models"), ["point-survey", "mag-grav-inversion", "omf"]);
  assert.deepEqual(to("mag-grav-inversion"), ["block-models", "downhole-logs"], "#4571: the downhole log chip is a link");
  assert.deepEqual(to("dcip"), ["block-models"]);
  assert.deepEqual(to("em-surveys"), ["tem-lines", "borehole-em", "fdem-1d", "point-survey"], "#4608: the chooser, its four buttons, each a link");
  assert.deepEqual(to("omf"), ["block-models"]);
  assert.deepEqual(to("mt-soundings"), ["block-models"]);
  for (const id of GEO) for (const x of pageById(id).instead || []) if (x.page) assert.ok(pageById(x.page), `${id}: ${x.page}`);
});

test("#4405 pictures: each tool its own labelled drawing (no picture on more than two tools); the lands-here picture beside OMF's message", async () => {
  const want = { "point-survey": "geoWhichButton", "mag-grav-inversion": "geoInvRun", "block-models": "geoModelFiles", dcip: "geoDcipLine", terrain: "geoTerrainCanopy", "tem-lines": "geoTemDecay", "borehole-em": "geoBoreholeEm",
    "mt-soundings": "geoMtViews", "fdem-1d": "geoFdemSection", "cell-budget": "geoCellMerge", omf: "geoOmfRoutes", magnetics: "geoMagProfile", radiometrics: "geoRadioCover", "em-surveys": "geoEmChooser", gravity: "geoMethods" }; // #4568: the methods table
  const fs = await import("node:fs"); // plain Node does not load .jsx
  const src = ["geophysics.jsx", "geophysicsB.jsx"].map((f) => fs.readFileSync(new URL(`../src/help/diagrams/${f}`, import.meta.url), "utf8")).join(" "); // #4554-#4558: the second half of the figures
  for (const [id, d] of Object.entries(want)) { assert.equal(pageById(id).picture.diagram, d, id); assert.ok(src.includes(` ${d}: `), `${d} is registered`); }
  assert.deepEqual(pageById("downhole-logs").picture.drop, ["log", "plot"]);
  const uses = {};
  for (const p of PAGES.filter((x) => x.area === "Geophysics")) { const k = JSON.stringify({ ...p.picture, alt: undefined }); uses[k] = (uses[k] || 0) + 1; }
  for (const [k, n] of Object.entries(uses)) assert.ok(n <= 2, `${k} on ${n} tools`);
  assert.equal(pageById("omf").figure.help, "lands");
  for (const id of GEO) assert.ok(pageById(id).picture.alt.length > 20, `${id}: an alt sentence`);
});

test("words seen first: each page well under the old count, the fourteen about 79 % less", () => {
  const first = (p) => { let n = 0; countHelpPage(p, (_k, text, more) => { if (!more) n += wordsOf(text); }); return n; };
  const before = { "downhole-logs": 153, "mt-soundings": 245, "fdem-1d": 325, "block-models": 393, "mag-grav-inversion": 621, dcip: 524, terrain: 493, "cell-budget": 210, omf: 309, magnetics: 88, gravity: 94, radiometrics: 97, "em-surveys": 98, "tem-lines": 333 }; // #3967's plan, the counts before
  let was = 0, now = 0;
  for (const id of GEO) { const n = first(pageById(id)); assert.ok(n < 110 && n < before[id] * 0.7, `${id}: ${n} words seen first (was ${before[id]})`); was += before[id]; now += n; }
  assert.ok(now < was * 0.3, `${now} of ${was}`);
});
