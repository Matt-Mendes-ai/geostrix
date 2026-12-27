// TASKS.csv #5779 (group 15) — Alteration from AI / CCPI on one screen.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs, { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { FITTED_PROTOLITH } from "../src/lib/geochemDiagrams.js";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5779 AI / CCPI: one screen, both cautions in view, and why Classify waits beside it", () => {
  const s = read("AlterationBoxModal");
  assert.match(s, /const why = !valid \? tr\("Each box needs min below max\."\) : /);
  assert.match(s, /disabled: !!why \}, hint: why,/);
  assert.ok(s.includes("{altCodes.length > 0 && (\n          <div data-trend-codes"), "the AI-up trend only with an alteration log");
});

test("#5779 AI / CCPI: with nothing to classify, Classify is off and says why (a run emptied the layer it writes)", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-altwindow5779-"));
  try {
    const out = path.join(dir, "m.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src/components/AlterationBoxModal.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "silent" }).outputFiles[0].text);
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: Modal } = await import(pathToFileURL(out));
    const draw = (p) => { const s = renderToStaticMarkup(React.createElement(Modal, { lithoCodes: ["RY", "ZQ"], altCodes: ["SER", "CHL"], onRun() {}, onCancel() {}, ...p })); return { s, off: /<button[^>]*gs-btn--primary[^>]*disabled=""/.test(s) || /<button[^>]*disabled=""[^>]*gs-btn--primary/.test(s) }; };
    const none = draw({ lithoCodes: [] });
    assert.ok(none.off && none.s.split(">No lithology logged on the assayed holes").length === 2, "none logged: off, the reason seen once, beside the button");
    const unmapped = draw({ saved: { source: "logged", map: { RY: null, ZQ: null } } });
    assert.ok(unmapped.off && unmapped.s.includes("Map at least one code."), "no code mapped");
    const mapped = draw({ saved: { source: "logged", map: { RY: "rhyolite", ZQ: null } } });
    assert.ok(!mapped.off && !mapped.s.includes("Map at least one code."), "one code is enough");
    const fitted = draw({ saved: { source: FITTED_PROTOLITH, fitCodes: [] } });
    assert.ok(fitted.off && fitted.s.includes("Tick at least one code."), "the fitted box without a code");
    assert.ok(!draw({ lithoCodes: [], saved: { source: "andesite" } }).off, "one rock type for every sample needs no log");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
