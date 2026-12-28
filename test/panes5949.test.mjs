// TASKS.csv #5949 — the last old panels of 3D Modelling and Geochem in style A: Faults, geoML, Calc. element, Isocon and Thresholds. The parts that show results are rendered; the
// windows are one page each, and what was inline or loaded at startup in Geochem comes with its first opening.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(path.join(here, "..", "src", f), "utf8").replace(/\r\n/g, "\n");

async function withPart(file, use) {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "p5949-"));
  try {
    const out = path.join(dir, "b.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", file)], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"],
      banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(import.meta.url)});` } }).outputFiles[0].contents);
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const mod = await import(pathToFileURL(out).href);
    await use((C, props) => renderToStaticMarkup(React.createElement(C, props)), mod);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("Faults: the built faults are rows with their miss, a guess is said, Check's answer stands under its fault, and the worst miss is the largest of all", async () => {
  await withPart("modules/viewer/FaultParts.jsx", (html, { BuiltFaults }) => {
    const built = [
      { id: "a", name: "Fault: North", params: { faultEvidence: {}, contactFit: { points: 9, typicalMissM: 2, worstMissM: 7 } } },
      { id: "b", name: "Fault: South", params: { faultEvidence: { guess: true }, contactFit: { points: 1, typicalMissM: 3, worstMissM: 31 } } },
      { id: "c", name: "Fault: East", params: { faultEvidence: {} } },
    ];
    const h = html(BuiltFaults, { built, checks: { a: { over: 2, n: 9, at: 5 } }, checkN: 5, setCheckN() {}, check() {}, inStack: (s) => s.id === "b", addToStack() {} });
    assert.equal((h.match(/data-fault-surface=/g) || []).length, 3);
    const t = words(h);
    assert.match(t, /Worst miss 31 m/);
    assert.match(t, /South a guess/);
    assert.match(t, /2 of 9 points over 5 m off\./);
    assert.match(h, /aria-label="Check: Fault: North"/);
    assert.match(h, /aria-label="In the stack: Fault: South" aria-disabled="true"/, "a fault already in the stack says so");
    assert.match(h, /aria-label="Use in the stack: Fault: East"/);
    const none = html(BuiltFaults, { built: [built[2]], checks: {}, checkN: 5, setCheckN() {}, check() {}, inStack: () => false, addToStack() {} });
    assert.match(words(none), /Worst miss —/, "no fit, no number");
  });
});

test("geoML: the last run is figures and text, an unseen-hole test and the reached intercepts among them, and the runs before it are folds", async () => {
  await withPart("modules/viewer/PredictiveRuns.jsx", (html, { default: GeomlRuns }) => {
    const run = (label, more = {}) => ({ label, at: "10:00", secs: 12, note: `${label}: the whole note`, brief: `${label}: the rest`, fit: { in_unit: 0.82, other: 0.95 }, fitSaid: "said", ...more });
    const one = html(GeomlRuns, { runs: [run("Second", { held: { in_unit: 0.4, other: 0.9, nearest_trained_m: 60 }, heldSaid: "held", intercepts: { reached: 3, logged: 4, untestable: 1, missed: [] } })], onFix() {} });
    const t = words(one);
    assert.match(t, /Unit inside 82% training points/);
    assert.match(t, /Unseen holes 40% \/ 90%/);
    assert.match(t, /Intercepts reached 3 \/ 4/);
    assert.match(t, /1 intercept off its trace: untested\./);
    assert.match(t, /Second: the rest/);
    assert.doesNotMatch(t, /This session/);
    const two = html(GeomlRuns, { runs: [run("Second"), run("First", { advice: { weak: true, counts: {}, causes: [], fixes: [] } })], onFix() {} });
    assert.match(words(two), /This session/);
    assert.equal((two.match(/<details/g) || []).length >= 1, true);
    assert.match(words(two), /First · 10:00 A weak fit to the logs\./, "an earlier run's weak fit is said while its fold is closed");
  });
});

test("Isocon and Thresholds are one page each, and Geochem loads Isocon and the Calc. element card with their first opening", () => {
  const g = src("modules/GeochemModule.jsx");
  for (const f of ["IsoconTool", "GeochemCalcElement", "ThresholdToolkit"]) {
    assert.match(g, new RegExp(`const ${f} = retryLazy\\(\\(\\) => import\\("\\.\\./components/${f}\\.jsx"\\)\\)`), f);
    assert.doesNotMatch(g, new RegExp(`^import ${f} `, "m"), f);
  }
  for (const f of ["components/IsoconTool.jsx", "components/ThresholdToolkit.jsx"]) {
    const s = src(f);
    assert.match(s, /steps=\{steps\} at=\{0\} onAt=\{\(\) => \{\}\} inlineHint cancelLabel=\{tr\("Close"\)\}/, f);
  }
});

test("geoML: its heading is the other panes' before the add-on is installed too (the header's rule looks for data-tiles beside it)", () => {
  assert.match(src("components/PredictivePanel.jsx"), /<div data-tiles="">\n      \{!st \?/);
});
