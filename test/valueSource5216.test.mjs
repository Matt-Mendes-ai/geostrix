// TASKS.csv #5216 (usability phase 5, slice 4) — one vocabulary for where a value came from: Default (the app's, until told otherwise), Suggested (computed from this project) and
// Yours (typed or chosen). A tag only says where a value came from, never that it is right. First uses: the Model guide's route cards and the anomaly-threshold dialog.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("ValueSource draws one tag per state, in the three words, with the reason as a tooltip and no other behaviour", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
  const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-vs5216-"));
  try {
    const out = path.join(dir, "vs.mjs");
    buildSync({ entryPoints: [path.join(here, "..", "src", "components", "ValueSource.jsx")], outfile: out, bundle: true, format: "esm", platform: "node", loader: { ".jsx": "jsx" }, jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], logLevel: "silent" });
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const VS = (await import(pathToFileURL(out).href)).default;
    const html = (p) => renderToStaticMarkup(React.createElement(VS, p));
    assert.match(html({ source: "default" }), /data-value-source="default"[^>]*>Default</);
    assert.match(html({ source: "suggested", reason: "Logs in 3 holes" }), /data-value-source="suggested"[^>]*title="Logs in 3 holes"[^>]*>Suggested</);
    assert.match(html({ source: "yours" }), /data-value-source="yours"[^>]*>Yours</);
    assert.equal(html({ source: "nonsense" }), "", "an unknown state draws nothing rather than a wrong tag");
    assert.equal(html({}), "");
    assert.doesNotMatch(html({ source: "yours" }), /onclick|button|tabindex/i, "a tag is text: no action, no focus stop");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the Model guide marks the suggested route with the tag, and a chosen route that is not the suggestion as Yours", () => {
  const src = read("src/modules/viewer/guided/GuideSteps.jsx");
  assert.match(src, /import ValueSource from "\.\.\/\.\.\/\.\.\/components\/ValueSource\.jsx"/);
  assert.match(src, /r === sug\.route && <ValueSource source="suggested" reason=\{sug\.reason\} \/>/);
  assert.match(src, /r === chosen && r !== sug\.route && <ValueSource source="yours" \/>/);
  assert.doesNotMatch(src, /marginInlineStart: 8 \}\}>\{tr\("Suggested"\)/, "the old hand-made span is gone");
});

test("the threshold dialog tags a saved rule Yours and the preselected one Default", () => {
  const src = read("src/components/ThresholdToolkit.jsx");
  assert.match(src, /import ValueSource from "\.\/ValueSource\.jsx"/);
  assert.match(src, /<ValueSource source="yours" \/>/);
  assert.match(src, /<ValueSource source=\{mine \? "yours" : "default"\} \/>/, "a rule the person clicked is Yours; the one it opens on is Default");
  assert.match(src, /pick = \(id\) => \{ setMethod\(id\); setMine\(true\); \}/);
  assert.equal((src.match(/pick\(m\.id\)/g) || []).length, 2, "the column and the radio both mark it");
  assert.match(src, /saved \? \(|saved && \(/);
});

test("the words Default and Yours are translated in es, pt, fr and ar (Suggested already is)", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`src/locales/${lang}.json`));
    for (const k of ["Default", "Yours", "Suggested"]) assert.ok(typeof d[k] === "string" && d[k].length > 0, `${lang}: ${k}`);
  }
});

test("the tag is a small component loaded with the dialogs that use it, never startup JavaScript", () => {
  for (const f of ["src/App.jsx", "src/main.jsx", "src/modules/viewer/ModellingSidebar.jsx", "src/modules/viewer/ModellingToolPart.jsx", "src/modules/viewer/ModellingModelPart.jsx", "src/modules/ViewerModule.jsx", "src/modules/GeochemModule.jsx"]) assert.doesNotMatch(read(f), /ValueSource/, f);
});
