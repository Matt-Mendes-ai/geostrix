// TASKS.csv #5779 (group 18) — going through an element's settings without changing one writes nothing: a box left as it was, Enter in it, the chosen button pressed again.
// The box shows a rounded number (10.6 mm for 10.583), so leaving it moved the element, enlarged its text, and took a north arrow's link to its view away.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const src = (f) => JSON.stringify(path.join(root, "src", f));

const parts = async (dir) => {
  const entry = path.join(dir, "e.jsx"), out = path.join(dir, "m.mjs");
  writeFileSync(entry, `export { default as NumberInput } from ${src("components/NumberInput.jsx")}; export { Segmented } from ${src("components/toolParts.jsx")}; export { TypeRow, FrameFields } from ${src("components/layoutPanelParts.jsx")}; export { Untouched } from ${src("lib/untouched.js")};`);
  writeFileSync(out, buildSync({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" }, logLevel: "error", banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } }).outputFiles[0].contents);
  return import(pathToFileURL(out));
};

test("#5779 Layout's panel: a setting passed through is not written; one that is typed or chosen is", async () => {
  mkdirSync(cache, { recursive: true }); const dir = mkTemp(path.join(cache, "gs-untouched5779-"));
  try {
    const { NumberInput, Segmented, TypeRow, FrameFields, Untouched } = await parts(dir), h = React.createElement;
    const draw = (node, kept = true) => { let r; act(() => { r = TestRenderer.create(h(Untouched.Provider, { value: kept }, node)); }); return r.root; };
    const box = (r, i = 0) => r.findAll((n) => n.type === "input" && n.props.type === "text")[i];
    const leave = (b) => act(() => b.props.onBlur({ target: { value: b.props.value } })), enter = (b) => act(() => b.props.onKeyDown({ key: "Enter", preventDefault() {}, currentTarget: { value: b.props.value } }));
    const type = (r, v, i = 0) => { act(() => box(r, i).props.onChange({ target: { value: v } })); leave(box(r, i)); };

    const got = [], n = draw(h(NumberInput, { value: 10.6, onChange: (v) => got.push(v) }));
    leave(box(n)); enter(box(n)); assert.deepEqual(got, [], "left as it was");
    type(n, "12"); assert.deepEqual(got, [12]);
    type(n, "10.6"); assert.deepEqual(got, [12, 10.6], "a number typed is written, also the one that was shown");
    act(() => box(n).props.onKeyDown({ key: "ArrowUp", preventDefault() {} })); assert.equal(got.length, 3, "the arrow keys write");

    const kept = []; const other = draw(h(NumberInput, { value: 10.6, onChange: (v) => kept.push(v) }), false);
    leave(box(other)); assert.deepEqual(kept, [10.6], "outside Layout's panel the box is as it was");

    const chose = [], s = draw(h(Segmented, { label: "Labels", value: "all", onChange: (v) => chose.push(v), options: [["all", "Every hole"], ["none", "None"]] }));
    const [on, off] = s.findAllByType("button"); act(() => on.props.onClick()); assert.deepEqual(chose, []); act(() => off.props.onClick()); assert.deepEqual(chose, ["none"]);

    const wrote = [], up = (p) => wrote.push(p), t = draw(h("div", null, h(TypeRow, { sel: { type: "text" }, pt: 8.5, onPt: (v) => up({ pt: v }), ink: "#000000", updateSelected: up }), h(FrameFields, { sel: { type: "text" }, ink: "#000000", updateSelected: up })));
    leave(box(t, 0)); leave(box(t, 1)); const icon = (k) => t.findAllByType("button").find((b) => b.props["aria-label"] === k);
    act(() => icon("Align left").props.onClick()); assert.deepEqual(wrote, []);
    act(() => icon("Align right").props.onClick()); assert.deepEqual(wrote, [{ align: "right" }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("#5779 Layout's whole panel is under it, and the legend's columns pressed again write nothing", () => {
  const s = readFileSync(path.join(root, "src/modules/LayoutModule.jsx"), "utf8").replace(/\r\n/g, "\n");
  const from = s.indexOf("<Untouched.Provider value>"), to = s.indexOf("</Untouched.Provider>");
  assert.ok(from > 0 && from < s.indexOf('<div className="ge-panel-outer"') && to > s.indexOf("<PanelFoot"));
  assert.match(s, /const was = isLegendBox\(el\);\n\s+if \(\(el\.legendCols \?\? undefined\) === v\) return;/);
});
