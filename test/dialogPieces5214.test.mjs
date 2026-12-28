// TASKS.csv #5214 step 3 (usability phase 3) — the shared pieces for errors and dialogs. describeError: what happened and what it touched, how to go on, and the details
// (file, rows, sample ids, the raw message) behind More. AdvancedFold: "Advanced · N changed" with which, so a choice that changes the result is never hidden.
// StepDialog's optional slots in the standard order: purpose, inputs, Advanced, Preview (tagged Approximate; a stale one can be cancelled), the hint / error, the named primary.
// An error never clears what was typed. Two flows are converted as the pattern: the assay-table read error (Geochem) and Downhole compositing (Advanced).
import { moved } from "./helpers/panelSource.mjs";
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { describeError } from "../src/lib/describeError.js";
import { detailsText } from "../src/lib/noticeDetails.js";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-pieces5214-"));
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
writeFileSync(path.join(dir, "toy.entry.jsx"), `import React from "react";
import StepDialog from ${abs("src/components/StepDialog.jsx")};
import AdvancedFold, { changedOf } from ${abs("src/components/AdvancedFold.jsx")};
export { AdvancedFold, changedOf };
export function Toy({ error = null, stale = false, changes = [] }) {
  const steps = [{ key: "one", label: "One", purpose: "Make a thing.", render: () => <input data-in="" defaultValue="12" />,
    advanced: <AdvancedFold changes={changes}><div data-adv-body="">more</div></AdvancedFold>, preview: { node: <div data-prev-body="">p</div>, stale, onCancel() {} },
    hint: "Pick one.", primary: { label: "Make it" } }];
  return <StepDialog title="Toy" onClose={() => {}} steps={steps} at={0} onAt={() => {}} error={error} />;
}
`);
const out = path.join(dir, "toy.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(dir, "toy.entry.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"] }).outputFiles[0].text);
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { Toy, AdvancedFold, changedOf } = await import(pathToFileURL(out).href);
const html = (props) => renderToStaticMarkup(React.createElement(Toy, props));
const at = (s, re) => { const m = s.search(re); assert.ok(m >= 0, String(re)); return m; };

test("describeError: what + affected + next in the text, the details behind More, always an error", () => {
  const n = describeError({ what: "Couldn't read a.csv.", affected: "No rows were added.", next: "Check the file and try again.", details: { file: "a.csv", rows: [4, 9, 31], ids: ["S1", "S2"], message: "bad quote at 4" } });
  assert.equal(noticeLevel(n), "error");
  assert.equal(noticeText(n), "Couldn't read a.csv. No rows were added. Check the file and try again.");
  const more = detailsText({ file: "a.csv", rows: [4, 9, 31], ids: ["S1", "S2"], message: "bad quote at 4" });
  assert.ok(n.more, "the details ride on the notice, formatted lazily");
  for (const s of ["a.csv", "4, 9, 31", "S1, S2", "bad quote at 4"]) assert.ok(more.includes(s), s);
  assert.deepEqual(Object.keys(describeError({ what: "x." })).sort(), ["level", "text"], "no details, no More");
  assert.equal(noticeText(describeError({ what: "x.", next: "y." })), "x. y.");
});

test("describeError: a long row list is cut, not dumped", () => {
  const more = detailsText({ rows: Array.from({ length: 200 }, (_, i) => i + 1) });
  assert.ok(more.includes("1, 2, 3") && !more.includes("150") && /\+\d+/.test(more) && more.length < 120);
});

test("AdvancedFold: closed it says how many choices differ from the usual and which", () => {
  assert.deepEqual(changedOf([["Min coverage", 0.5, 0.5], ["Short end piece", "drop", "keep"], ["Weight", "density", "length"]]), ["Short end piece", "Weight"]);
  const none = renderToStaticMarkup(React.createElement(AdvancedFold, { changes: [] }, "body"));
  assert.ok(/Advanced/.test(none) && !/ changed/.test(none) && /<details/.test(none) && !/<details[^>]* open/.test(none));
  const two = renderToStaticMarkup(React.createElement(AdvancedFold, { changes: ["Weight", "Short end piece"] }, "body"));
  assert.ok(/Advanced · 2 changed/.test(two) && two.includes("Weight, Short end piece") && /data-advanced-changed="2"/.test(two));
});

test("StepDialog slots come in the standard order: purpose, inputs, Advanced, Preview, hint / error, the named primary", () => {
  const h = html({ error: "It failed.", changes: ["A"] });
  const order = [/data-step-purpose/, /data-in=""/, /data-advanced-fold/, /data-step-preview/, /role="status"/, /role="alert"/, /gs-btn--primary/].map((re) => at(h, re));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(h.includes("Make a thing.") && h.includes("Make it") && h.includes("Approximate"));
});

test("the Preview says Approximate and offers Cancel only while it is stale", () => {
  assert.ok(!/data-preview-cancel/.test(html({})));
  assert.ok(/data-preview-cancel/.test(html({ stale: true })));
});

test("an error under the dialog leaves what was typed in place", () => {
  const h = html({ error: "It failed." });
  assert.ok(/data-in="" value="12"|value="12"[^>]*data-in=""/.test(h) && h.includes("It failed."));
});

test("a dialog with no slots is as it was (no purpose, Advanced or Preview drawn)", () => {
  const src = readSrc("src/components/StepDialog.jsx");
  assert.ok(src.includes("step.purpose &&") && src.includes("step.advanced &&") && src.includes("step.preview &&"));
});

test("#5289 sweep: StrixViewer read failures and the Geophysics terrain read are one shared readFailure; the DC / IP Fine-tune folds count what changed", () => {
  for (const f of ["src/modules/viewer/importPipelineImpl.js", "src/modules/GeophysicsModule.jsx", "src/components/DcipPanel.jsx"]) assert.ok(readSrc(f).includes('readFailure(') && readSrc(f).includes('lib/importErrors.js'), f);
  assert.ok(!readSrc("src/lib/describeError.js").includes("fileProblem"), "one shared read-failure path");
  for (const f of ["DcipPanel", "Dcip3dPanel", "Dcip3dArrayPanel"]) assert.ok(/data-fine-tune="[a-z0-9-]+" changes=\{/.test(readSrc(`src/components/${f}.jsx`)), f);
  assert.ok(readSrc("src/components/AdvancedFold.jsx").includes("summary,") && (readSrc("src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule")).includes("<PaneNotice n={terrainError} />"));
});

test("#5289 more of the sweep: Inversion, TEM, terrain folds count what changed; every Geophysics read failure is readFailure (no bare 'Could not read/parse {name}: {message}')", () => {
  for (const [f, k] of [["InversionPanel", "inversion"], ["TemInvertPanel", "tem-invert"]]) assert.ok(new RegExp(`<AdvancedFold summary=\\{tr\\("Fine-tune…"\\)\\} data-fine-tune="${k}"[^\\n]* changes=`).test(readSrc(`src/components/${f}.jsx`)), f);
  assert.ok(/data-fine-tune="terrain" changes=/.test((readSrc("src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule"))));
  for (const f of ["src/modules/GeophysicsModule.jsx", "src/components/DcipPanel.jsx"]) assert.ok(!/Could not (read|parse) \{name\}: \{message\}/.test(readSrc(f)), f);
  assert.ok(readSrc("src/components/DcipPanel.jsx").includes("msg.more"));
});

test("#5289 Maps-tab panes: terrain / raster / OMF / voxel failures, the Boundaries / Claims / point-survey file lists and the Macrostrat messages use failedNotice / readFailure with More; no bare err.message", () => {
  const g = (readSrc("src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule"));
  assert.ok(!/text: err\.message/.test(g) && !/failed\.push\(`/.test(g) && !g.includes("{v}Failed: {failed}") && !g.includes('tr("Problems: {failed}"'));
  assert.ok(g.includes("failedNotice(FAILED[kind](), err)") && g.includes("withFailures(msg, failed,") && g.includes("notice={claimMsg}") && g.includes("notice={boundaryError}") && /PaneNotice = [^\n]*<MoreFold/.test(g));
  for (const f of ["LayerInspector", "RasterLegend"]) { const s = readSrc(`src/components/${f}.jsx`); assert.ok(s.includes("failedNotice(") && s.includes("PaneMsg") && !s.includes('tr("Macrostrat: {message}"'), f); }
});

test("#5289 last Geophysics file lists: base stations, .inv models, SGrid and UBC model lists go through readFailure / withFailures (no 'Not used' / 'Not imported' / 'Could not read' joins)", () => {
  const g = (readSrc("src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule"));
  for (const s of ['tr("Not used: {v}"', 'tr("Not imported: {list}"', 'tr("Could not read: {list}."', 'invFailed.push(tr(']) assert.ok(!g.includes(s), s);
  assert.ok(g.includes("readFailure(failed, { affected: null })") && g.includes("withFailures(invNotes.join(\" \"), invFailed, true)") && g.includes("withFailures(infoNotes.join(\" \"), failed, true)"));
});
