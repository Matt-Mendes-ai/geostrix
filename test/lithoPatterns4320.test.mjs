// TASKS.csv #4320 — the whole FGDC 600 / 700 chart, the grouped and searchable picker, more automatic rules (none changing an existing
// code's pattern), and the user's own patterns: a recipe (hatch, FGDC tile or imported SVG; colours; scale) saved in the legend, drawn as
// one <pattern> per recipe everywhere, and a pattern set file. Synthetic codes and tiles only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  FGDC_PATTERNS, ALL_FGDC, PATTERN_GROUPS, groupOfPattern, patternForUnit, lithoPatternMap, sanitizeTile, loadPatternTiles, patternDefs, patternFill,
  cleanCustom, registerCustom, isCustomKey, customRecipes, registerCustomRecipes, registerLegendPatterns, customTile, importSvgTile, patternKey,
  patternSetOf, readPatternSet, matchPatternSet, withSectionPatterns, patternSwatchUrl,
} from "../src/lib/lithoPatterns.js";
import { buildStripLogSvgMarkup } from "../src/lib/striplogSvg.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the whole 600 / 700 series ships (718 is missing upstream), every tile shapes only, each in one picker group", () => {
  const files = readdirSync(new URL("../public/patterns/fgdc/", import.meta.url)).filter((f) => f.endsWith(".svg")).map((f) => Number(f.slice(0, -4))).sort((a, b) => a - b);
  assert.equal(files.length, 116);
  assert.deepEqual(files, ALL_FGDC, "a name for every tile, a tile for every name");
  assert.ok(!files.includes(718));
  for (const c of [602, 606, 613, 635, 657, 664, 684, 701, 704, 712, 716, 722, 728, 730, 731]) assert.ok(FGDC_PATTERNS[c], `${c} named`);
  assert.equal(FGDC_PATTERNS[627], "Limestone", "the 29 names kept (their translations are keyed on them)");
  const groups = Object.fromEntries(PATTERN_GROUPS.map(([g]) => [g, ALL_FGDC.filter((c) => groupOfPattern(c) === g)]));
  assert.deepEqual(groups.Other, [681, 682, 683, 684, 685, 686, 732, 733]);
  assert.ok(groups.Sedimentary.includes(627) && groups.Metamorphic.includes(708) && groups.Igneous.includes(719) && groups.Volcanic.includes(711) && groups.Volcanic.includes(720));
  assert.equal(Object.values(groups).flat().length, 116);
  for (const c of [601, 661, 731]) { const s = read(`public/patterns/fgdc/${c}.svg`); assert.equal(sanitizeTile(s).inner, s.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")); }
  assert.match(read("public/patterns/fgdc/README.txt"), /all 116 tiles/);
});

test("new automatic rules fill codes that had none; a code that had a pattern keeps it", () => {
  // kept: the cases of #1995, and names / descriptions an old rule read before a new one could
  assert.equal(patternForUnit("LMST", "", ""), 627);
  assert.equal(patternForUnit("VANAB", "", "polymictic and. breccia wt/ varying degrees of alt"), 715);
  assert.equal(patternForUnit("META", "META — Meta-siltstone", ""), 616, "a new code (META) is read only when the name gave nothing");
  assert.equal(patternForUnit("HFS", "Hornfels", "limestone"), 627, "the description's old rule wins over the name's new one");
  assert.equal(patternForUnit("Q1", "Crystal tuff", ""), 711, "tuff stays 711 (not the new 712)");
  assert.equal(patternForUnit("Q2", "", "oolitic limestone"), 627);
  // new
  for (const [c, n, d, want] of [["HFS", "", "", 701], ["SKN", "", "", 701], ["AMPH", "", "", 701], ["KIMB", "", "", 723], ["LAMP", "", "", 721], ["CHK", "", "", 626],
    ["X1", "Skarn", "", 701], ["X2", "", "Calc-silicate hornfels, fg", 701], ["X3", "Gossan", "", 664], ["X4", "", "Vitrophyre, black", 731], ["X5", "Trachyte", "", 720],
    ["X6", "", "Lamprophyre dyke", 721], ["X7", "Marl", "", 623], ["X8", "Jasper", "", 649], ["X9", "Loess", "", 684]]) assert.equal(patternForUnit(c, n, d), want, `${c} ${n} ${d}`);
  for (const c of ["OB", "LAT", "LIM", "GW", "XYZ"]) assert.equal(patternForUnit(c, "", ""), null, `${c}: none`);
});

test("a recipe is cleaned: unknown kinds, empty patterns and bad numbers refused or clamped; an SVG recipe is sanitized again", () => {
  assert.equal(cleanCustom(null), null);
  assert.equal(cleanCustom({ base: "laser" }), null);
  assert.equal(cleanCustom({ base: "plain" }), null, "plain over the code's own colour draws nothing");
  assert.equal(cleanCustom({ base: "hatch", style: "none" }), null, "no lines and no dots");
  assert.equal(cleanCustom({ base: "fgdc", fgdc: 718 }), null, "not a shipped tile");
  const h = cleanCustom({ base: "hatch", angle: 999, spacing: 0.1, scale: 99, line: "red", bg: "#AABBCC", extra: "x" });
  assert.deepEqual(h, { base: "hatch", line: null, bg: "#aabbcc", scale: 4, angle: 180, spacing: 2, style: "solid", cross: false, dots: false });
  const s = cleanCustom({ base: "svg", svg: { viewBox: [0, 0, 10, 10], inner: '<script>alert(1)</script><rect x="0" y="0" width="5" height="5" onclick="x()"/><image href="a.png"/>' } });
  assert.doesNotMatch(s.svg.inner, /script|onclick|image|href/);
  assert.match(s.svg.inner, /<rect x="0" y="0" width="5" height="5"\/>/);
  assert.equal(cleanCustom({ base: "svg", svg: { viewBox: [0, 0, 0, 10], inner: "<rect/>" } }), null);
});

test("the same recipe is one key (one <pattern>) on any code; a changed recipe is a new key; the legend's choice maps to it", async () => {
  const r = { base: "hatch", angle: 30, spacing: 6, style: "dash", cross: true, dots: true, line: "#336699", bg: null, scale: 1 };
  const k = registerCustom(r);
  assert.ok(isCustomKey(k));
  assert.equal(registerCustom({ ...r }), k);
  assert.notEqual(registerCustom({ ...r, angle: 31 }), k);
  assert.equal(patternKey(k), k); assert.equal(patternKey("627"), 627); assert.equal(patternKey("x"), null);
  const rows = [{ value: "A1" }, { value: "B2" }, { value: "C3" }];
  const m = lithoPatternMap(rows, (v) => v, { A1: { pattern: r }, B2: { pattern: { ...r } }, C3: { pattern: 642 } });
  assert.deepEqual(m, { A1: k, B2: k, C3: 642 });
  const tiles = await loadPatternTiles([k, k]);
  assert.deepEqual(Object.keys(tiles), [k]);
  const defs = patternDefs(tiles);
  assert.equal((defs.match(/<pattern /g) || []).length, 2, "the pattern and its white twin");
  assert.match(defs, new RegExp(`<pattern id="fgdc-${k}" patternUnits="userSpaceOnUse" width="6" height="6" viewBox="0 0 10 10" patternTransform="rotate\\(-30\\)">`));
  assert.match(defs, /stroke:#336699/);
  assert.doesNotMatch(defs, /#ffffff/, "a colour of its own: no white lines on a dark code");
  assert.match(defs, /<circle /, "dots");
  assert.match(defs, /x2="6" y2="5"/, "dashes");
});

test("hatch, FGDC base, own SVG and plain tiles: size, scale, colours and background", () => {
  const h = customTile(cleanCustom({ base: "hatch", angle: 0, spacing: 10, scale: 2 }));
  assert.equal(h.px, 20); assert.equal(h.transform, null); assert.equal(h.k, 1);
  const base = sanitizeTile(read("public/patterns/fgdc/627.svg"));
  const f = customTile(cleanCustom({ base: "fgdc", fgdc: 627, bg: "#112233", scale: 0.5 }), base);
  assert.equal(f.px, 20); assert.ok(f.inner.startsWith('<rect style="fill:#112233;stroke:none;"'));
  assert.equal(f.fixed, undefined, "automatic lines: black, white over a dark background");
  const k = registerCustom({ base: "fgdc", fgdc: 627, bg: "#112233" });
  assert.equal(patternFill(k, "#ffffff"), `url(#fgdc-${k}-w)`, "judged on its own dark background, not the code's colour");
  const masked = customTile(cleanCustom({ base: "svg", line: "#00aa00", svg: { viewBox: [0, 0, 10, 10], inner: '<rect style="fill:#FFFFFF;" x="0" y="0" width="4" height="4"/><line style="stroke:#000000;" x1="0" y1="0" x2="9" y2="9"/>' } }));
  assert.match(masked.inner, /fill:#FFFFFF/, "a white mask stays white"); assert.match(masked.inner, /stroke:#00aa00/);
  assert.equal(customTile(cleanCustom({ base: "plain", bg: "#ff0000" })).inner, '<rect style="fill:#ff0000;stroke:none;" x="0" y="0" width="10" height="10"/>');
  // a tile with white masks (FGDC 659): its white twin swaps them, so the mask still hides lines on a dark colour
  const d = patternDefs({ 659: { viewBox: [0, 0, 10, 10], inner: '<rect style="fill:#FFFFFF;"/><line style="stroke:#000000;"/>' } });
  assert.match(d, /<pattern id="fgdc-659-w"[^>]*><rect style="fill:#000000;"\/><line style="stroke:#ffffff;"\/>/);
  assert.match(patternSwatchUrl(h, registerCustom({ base: "hatch", angle: 0, spacing: 10, scale: 2 }), "#cccccc"), /^data:image\/svg\+xml,/);
});

test("an imported SVG keeps its shapes and colours (attributes moved into style), loses everything else; a size-only SVG gets a viewBox", () => {
  const t = importSvgTile(`<?xml version="1.0"?><!-- made by hand --><svg xmlns="http://www.w3.org/2000/svg" width="20px" height="10"><sodipodi:namedview id="n"/>
    <defs><linearGradient id="g"/></defs><script>alert(1)</script><text x="1" y="1">hi</text><image href="x.png"/>
    <g fill='#cc0000'><circle cx="5" cy="5" r="2" stroke="#000" stroke-width="0.5" onload="x()"/><path d="M0 0L20 10" style="stroke:blue"/></g></svg>`);
  assert.deepEqual(t.viewBox, [0, 0, 20, 10]);
  assert.doesNotMatch(t.inner, /script|text|image|href|onload|Gradient|namedview|hi</);
  assert.match(t.inner, /<g style="fill:#cc0000;">/);
  assert.match(t.inner, /<circle cx="5" cy="5" r="2" style="stroke:#000;stroke-width:0.5;"\/>/);
  assert.match(t.inner, /<path d="M0 0L20 10" style="stroke:blue"\/>/);
  assert.equal(importSvgTile('<svg viewBox="0 0 10 10"><text>no shapes</text></svg>'), null);
  assert.equal(importSvgTile('<svg viewBox="0 0 9 9">\n  <text>lead</text>\n<rect width="9" height="9"/>\n<text>tail</text>\n</svg>').inner, '<rect width="9" height="9"/>', "no loose text at either end");
  assert.equal(importSvgTile("not svg"), null);
  assert.deepEqual(importSvgTile('<svg viewBox="0,0,8,8"><rect width="8" height="8"/></svg>').viewBox, [0, 0, 8, 8]);
});

test("one <pattern> per recipe in a strip log of many intervals (as #3660: not one per interval)", async () => {
  const r = { base: "hatch", angle: 45, spacing: 8, style: "solid", dots: true };
  const layers = { litho: Array.from({ length: 200 }, (_, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, value: i % 2 ? "S1" : "S2" })) };
  const byCode = lithoPatternMap(layers.litho, (v) => v, { S1: { pattern: r }, S2: { pattern: { ...r } } });
  const tiles = await loadPatternTiles(Object.values(byCode));
  const svg = buildStripLogSvgMarkup({ holeId: "DH-23-001", collars: [{ hole_id: "DH-23-001", length: 200 }], layers, lithoPatterns: { byCode, tiles } }).svg;
  assert.equal((svg.match(/<pattern /g) || []).length, 2);
  assert.ok((svg.match(new RegExp(`url\\(#fgdc-${byCode.S1}(-w)?\\)`, "g")) || []).length >= 1);
});

test("a section window gets the recipes it draws; a reopened project's legend registers its own (Layout's swatches)", () => {
  const r = { base: "hatch", angle: 10, spacing: 5 };
  const k = registerCustom(r);
  const payload = { intervals: [{ hole_id: "A", from: 0, to: 5, color: "#888888", label: "Lithology: Unit A", layer: "litho", code: "UA" }], legendItems: [["Lithology: Unit A", "#888888"]] };
  const out = withSectionPatterns(payload, { UA: k });
  assert.equal(out.intervals[0].pat, k);
  assert.deepEqual(Object.keys(out.patternRecipes), [k]);
  assert.deepEqual(customRecipes([k, 627]), { [k]: cleanCustom(r) });
  registerCustomRecipes(JSON.parse(JSON.stringify(out.patternRecipes))); // through the window's message: plain JSON
  assert.equal(registerCustom(out.patternRecipes[k]), k, "the same key on the other side");
  assert.equal(withSectionPatterns(payload, { UA: 627 }).patternRecipes, undefined, "FGDC only: nothing extra sent");
  registerLegendPatterns({ UA: { pattern: { base: "hatch", angle: 11, spacing: 5 } }, UB: { pattern: 627 }, UC: null });
  assert.ok(customRecipes([registerCustom({ base: "hatch", angle: 11, spacing: 5 })]));
});

test("a pattern set file: written, read back, checked as a project is, applied to this project's codes (same code in other case too)", () => {
  const r = { base: "hatch", angle: 45, spacing: 8 };
  const set = patternSetOf({ AND: { pattern: 717, label: "Andesite" }, OB: { pattern: "" }, Q: { pattern: r }, X: { label: "only a label" }, BAD: { pattern: { base: "laser" } } });
  assert.deepEqual(Object.keys(set.patterns), ["AND", "OB", "Q"]);
  assert.equal(set.format, "geostrix-pattern-set");
  const back = readPatternSet(JSON.stringify(set));
  assert.deepEqual(back.patterns, { AND: 717, OB: "", Q: cleanCustom(r) });
  assert.equal(readPatternSet("{"), null); assert.equal(readPatternSet('{"format":"other","patterns":{}}'), null);
  const evil = readPatternSet(JSON.stringify({ format: "geostrix-pattern-set", version: 1, patterns: { Z: { base: "svg", svg: { viewBox: [0, 0, 4, 4], inner: '<rect width="4" height="4"/><script>x()</script>' } }, Y: 999 } }));
  assert.doesNotMatch(evil.patterns.Z.svg.inner, /script/); assert.equal(evil.patterns.Y, undefined);
  const { apply, missing } = matchPatternSet(back, ["and", "OB", "SST"]);
  assert.deepEqual(apply, { and: 717, OB: "" }); assert.deepEqual(missing, ["Q"]);
});

test("wired: the strip log's panel (grouped, searchable, maker, set file), section window, fence and Layout swatch", () => {
  const s = read("src/components/StripLog.jsx");
  assert.match(s, /import StripLogPatterns from "\.\/StripLogPatterns\.jsx"/);
  assert.match(s, /<StripLogPatterns style=/);
  const p = read("src/components/StripLogPatterns.jsx");
  for (const re of [/<details /, /type="search"/, /PATTERN_GROUPS\.map/, /importSvgTile/, /readPatternSet/, /patternSetOf/, /FGDC patterns \(public domain, davenquinn\/geologic-patterns\)/, /role="listbox"/]) assert.match(p, re);
  assert.match(read("src/components/SectionWindow.jsx"), /registerCustomRecipes\(rawData\?\.patternRecipes\)/);
  assert.match(read("src/components/FenceDiagramModal.jsx"), /fencePatternCodes\.split\(","\)\.map\(patternKey\)/);
  assert.match(read("src/components/PatternSwatch.jsx"), /registerLegendPatterns\(legendLitho\)/);
  // the 116 tiles stay out of the bundle: fetched by URL only
  assert.doesNotMatch(read("src/lib/lithoPatterns.js"), /import[^;]*\.svg/);
});
