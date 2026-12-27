// TASKS.csv #5288 (usability phase 3 sweep, after #5214) — Maps, Targeting and Mine Design: a run, read or export that threw no longer shows `e.message` alone. It shows
// what happened, how to go on, and the raw message (with the file, rows or sample ids) behind More (lib/failedNotice.js on describeError). A pane that keeps its message in
// a local `msg` draws it through PaneMsg (the notice's More fold). Source pins, as the other dialog tests do: the converted files hold no bare `.message`, and use failedNotice.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { buildSync } from "esbuild";
import { failedNotice } from "../src/lib/failedNotice.js";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { detailsText } from "../src/lib/noticeDetails.js";
// the details ride on the notice as a lazy element (describeError, #5214): the object is its prop
const detailsOf = (n) => n.more?.props?.children?.props?.details;

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => fs.readFileSync(path.join(here, "..", p), "utf8");

test("failedNotice: what happened, one shared way on, the raw message behind More, always an error", () => {
  const n = failedNotice("The pit run failed.", new Error("worker stopped at level 4"));
  assert.equal(noticeLevel(n), "error");
  assert.equal(noticeText(n), "The pit run failed. Check the input and try again.");
  assert.equal(detailsText(detailsOf(n)), "Message: worker stopped at level 4");
  const f = failedNotice("Couldn't read a.dxf.", new Error("bad group code"), { file: "a.dxf", rows: [3, 8] });
  const ft = detailsText(detailsOf(f));
  assert.ok(ft.includes("File: a.dxf") && ft.includes("Rows: 3, 8") && ft.includes("Message: bad group code"));
  assert.ok(noticeText(failedNotice("x.", "a thrown string")).startsWith("x. "), "a thrown string");
  assert.equal(failedNotice("x.", new Error("")).more, undefined, "no message, no More");
  assert.equal(failedNotice("x.", undefined).more, undefined);
  assert.equal(noticeText(failedNotice("x.", new Error("m"), { affected: "Nothing was added." })), "x. Nothing was added. Check the input and try again.");
});

test("PaneMsg: a string is drawn as it was; a failed notice shows its line and a closed More", async () => {
  const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-panemsg5288-"));
  mkdirSync(dir, { recursive: true });
  try {
    const abs = JSON.stringify(path.join(here, "..", "src/components/PaneMsg.jsx").replace(/\\/g, "/"));
    writeFileSync(path.join(dir, "e.jsx"), `import PaneMsg from ${abs}; export { PaneMsg };`);
    const out = path.join(dir, "e.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(dir, "e.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", packages: "external" }).outputFiles[0].text);
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const { PaneMsg } = await import(pathToFileURL(out).href);
    const draw = (msg) => renderToStaticMarkup(React.createElement(PaneMsg, { msg, style: { color: "red" } }));
    assert.equal(draw(null), "");
    assert.match(draw("Nothing to outline."), /^<div style="color:red">Nothing to outline\.<\/div>$/);
    const h = draw(failedNotice("The pit run failed.", new Error("boom")));
    assert.ok(h.includes("The pit run failed. Check the input and try again.") && h.includes("data-more-fold") && !/<details[^>]* open/.test(h));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// the files of each module and how many catch sites of each now use failedNotice
// (a file that keeps its message in a pane draws it with PaneMsg; one that pushes onto the notices needs none)
const MODULES = {
  "Mine Design": {
    "src/components/PitShellPane.jsx": 1, "src/components/PitDesignPane.jsx": 1, "src/components/DumpPane.jsx": 1, "src/components/StopesPane.jsx": 1,
    "src/components/DesignStringsPane.jsx": 3, "src/components/NestedPitsPane.jsx": 1, "src/components/MineGridPanel.jsx": 1,
  },
  "Targeting": {
    "src/components/PredictivePanel.jsx": 3 /* #5344: the range failed, the grade is kept */, "src/components/PlannedHoleParts.jsx": 1, "src/components/SurveyPlannerPanel.jsx": 1,
    "src/components/UndrilledZonesPane.jsx": 1, "src/components/CatchmentsPanel.jsx": 2,
  },
  "Maps": {
    "src/modules/RasterModule.jsx": 11, "src/modules/CartographyModule.jsx": 1, "src/components/MapsPlanView.jsx": 1, "src/components/AddWebLayerModal.jsx": 2,
    "src/components/GeoreferencerModal.jsx": 2, "src/components/MacrostratModal.jsx": 3,
  },
};
const NO_PANE = new Set(["src/components/PredictivePanel.jsx", "src/components/MapsPlanView.jsx"]);
// a `.message` that stays is a code the thrown error carries (e.message === "no-floors"), not text shown
const bare = (text) => text.split(/\r?\n/).map((l, i) => [i + 1, l]).filter(([, l]) => /\b(?:e|err|error|ex)\??\.message\b/.test(l) && !/\.message\s*===\s*"/.test(l) && !/\b(?:said|reply)\(|legendErr = e\.message|raw: String\(/.test(l)); // an AI app's reply keeps the raw message; Macrostrat's legend note is a partial success that already says what to do

for (const [mod, files] of Object.entries(MODULES)) {
  test(`#5288 ${mod}: no caught error is shown as its bare message; each says what happened and how to go on`, () => {
    for (const [file, n] of Object.entries(files)) {
      const s = src(file);
      assert.deepEqual(bare(s), [], `${file} still shows a bare .message`);
      assert.equal((s.match(/failed(?:Notice|Err)\(/g) || []).length, n, `${file}: failedNotice sites`);
      assert.ok(/import \{ failedNotice \} from "\.\.\/lib\/failedNotice\.js"/.test(s), `${file} imports it`);
    }
  });
}

test("#5288: a pane that keeps its message draws a failed notice through PaneMsg", () => {
  for (const files of Object.values(MODULES)) for (const f of Object.keys(files)) if (!NO_PANE.has(f)) assert.ok(/PaneMsg/.test(src(f)), `${f} uses PaneMsg`);
});

// the dialogs: a failed run is shown in StepDialog's error slot (under the step, over the primary), not in the middle of a step's inputs, and what was typed is kept
const DIALOG_ERRORS = {
  "src/components/AddWebLayerModal.jsx": [/<StepDialog [^\n]*error=\{dialogError\}/, /const dialogError = capsError \? <PaneMsg msg=\{capsError\} \/> : result\?\.notice \? <PaneMsg msg=\{result\.notice\} \/> : null;/],
  "src/components/MacrostratModal.jsx": [/<StepDialog [^\n]*error=\{msg\?\.notice \? <PaneMsg msg=\{msg\.notice\} \/> : null\}/],
  "src/components/CatchmentsPanel.jsx": [/<StepDialog [^\n]*steps=\{steps\}[^\n]*error=\{routeError\}/],
  "src/components/SurveyPlannerPanel.jsx": [/<StepDialog [^\n]*error=\{mode === "streams" && routeErr \? <PaneMsg msg=\{routeErr\} \/> : null\}/],
};
test("#5288 dialogs: a failed run goes to the StepDialog error slot", () => {
  for (const [file, res] of Object.entries(DIALOG_ERRORS)) for (const re of res) assert.ok(re.test(src(file)), `${file}: ${re}`);
  assert.ok(!/\{capsError && /.test(src("src/components/AddWebLayerModal.jsx")), "the layer-list error is not drawn inside the step as well");
  assert.ok(!/<PaneMsg msg=\{routeErr\} \/> : tr\("Routing the terrain/.test(src("src/components/SurveyPlannerPanel.jsx")), "the routing error is not drawn inside the step as well");
  assert.ok(!/const routed = [^\n]*<PaneMsg/.test(src("src/components/CatchmentsPanel.jsx")), "the routing error is not drawn as the hint as well");
});
