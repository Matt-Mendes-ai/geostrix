// TASKS.csv #5215 B1 (usability phase 4) — the guided-learning frame and path 1, "first drilling project". A path is plain data (src/lib/learn/): steps whose
// "done" is read from the project, the real action each step runs, its Help page and its manual tutorial. The bar (LearnBar.jsx) draws one step, lazily; nothing is eager.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { LEARN_PATHS, learnPath, pathForTask, learnStatus, needsSample } from "../src/lib/learn/paths.js";
import { FIRST_STEPS } from "../src/help/guide.js";
import { pageById } from "../src/help/content.js";
import { SAMPLE_RANK } from "../src/lib/sampleCards.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";
import { MACPASS_CREDIT } from "../src/lib/sampleCredits.js";
import { creditOf } from "../src/lib/learn/lazy.js";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-learn5215-"));
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
writeFileSync(path.join(dir, "bar.entry.jsx"), `import LearnBar from ${abs("src/components/LearnBar.jsx")}; export { LearnBar };`);
const out = path.join(dir, "bar.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(dir, "bar.entry.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" }, define: { "import.meta.env": "{}" }, logLevel: "silent" }).outputFiles[0].text);
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { LearnBar } = await import(pathToFileURL(out).href);

const first = learnPath("first");
test("path 1 is plain data: the First steps screens as steps, each with a real action, a Help page and a manual tutorial", () => {
  assert.ok(first && LEARN_PATHS.includes(first));
  assert.deepEqual(first.steps.map((s) => s.label), FIRST_STEPS.map((s) => s.title), "the same six words as First steps: no new labels");
  const ids = new Set(TUTORIALS.map((t) => t.id));
  for (const s of first.steps) {
    assert.ok(pageById(s.help), `${s.id}: Help page ${s.help}`);
    assert.ok(ids.has(s.tutorial), `${s.id}: tutorial ${s.tutorial}`);
    assert.ok(Array.isArray(s.act) || (s.act && s.act.tool) || s.act === null, `${s.id}: act`);
  }
  assert.deepEqual(first.task, ["import", "view", "sections"]);
  assert.equal(first.sample.id, "yk_macpass"); assert.ok(SAMPLE_RANK.includes("yk_macpass")); assert.equal(creditOf(first.sample.id), MACPASS_CREDIT);
  assert.equal(pathForTask("sections"), first); assert.equal(pathForTask("export"), learnPath("map"), "Export is the publication map's (#5215 B5)");
});
test("learnStatus: done is read from the project; a step with no check is done once passed; one step is next", () => {
  const none = learnStatus(first, {}, new Set());
  assert.equal(none.at, 0); assert.equal(none.steps[0].state, "next"); assert.ok(none.steps.slice(1).every((s) => s.state === "waiting"));
  const held = learnStatus(first, { collars: [{ hole_id: "A" }] }, new Set());
  assert.equal(held.steps[0].state, "done"); assert.equal(held.at, 1); assert.equal(held.steps[1].state, "next");
  const seen = learnStatus(first, { collars: [{}], sections: [{ id: 1 }] }, new Set(["check", "look"]));
  assert.deepEqual(seen.steps.map((s) => s.state), ["done", "done", "done", "done", "next", "waiting"]);
  assert.equal(learnStatus(first, { collars: [{}], sections: [{}] }, new Set(first.steps.map((s) => s.id))).allDone, true);
});
test("needsSample: a project with no holes, assays or surface samples is empty", () => {
  assert.equal(needsSample({}), true); assert.equal(needsSample({ collars: [], assayElements: [] }), true);
  assert.equal(needsSample({ collars: [{}] }), false); assert.equal(needsSample({ assayElements: ["Au"] }), false); assert.equal(needsSample({ surfaceSamples: [{}] }), false);
});
const bar = (p = {}) => renderToStaticMarkup(React.createElement(LearnBar, { path: first, credit: MACPASS_CREDIT, status: learnStatus(first, { collars: [{}] }, new Set()), at: 1, onOpen() {}, onBack() {}, onNext() {}, onClose() {}, onHelp() {}, onSample() {}, ...p }));
test("the bar: step n of m, the step's name, Open / Help / Back / Next / Close, keyboard-operable, dismissable, with the dots' state in words", () => {
  const h = bar();
  assert.match(h, /data-learn="first"/); assert.match(h, /Step 2 of 6/); assert.match(h, /Check it/);
  for (const a of ["open", "help", "back", "next", "close"]) assert.ok(h.includes(`data-learn-${a}=""`), a);
  assert.match(h, /role="status"/); assert.match(h, /aria-current="step"/); assert.match(h, /Done/);
  assert.ok(!/data-learn-back=""[^>]*disabled/.test(h)); assert.match(bar({ at: 0 }), /data-learn-back=""[^>]*disabled/);
  const helpOnly = { ...first, steps: first.steps.map((s) => ({ ...s, act: null })) };
  assert.match(bar({ path: helpOnly, status: learnStatus(helpOnly, { collars: [{}] }, new Set()) }), /^(?!.*data-learn-open="")/s, "a help-only step has no Open");
});
test("an empty project asks before the sample opens, with the credit word for word; Escape closes", () => {
  const h = bar({ ask: true });
  assert.match(h, /data-learn-ask=""/); assert.ok(h.includes("data-learn-sample=\"\"")); assert.ok(h.replace(/&#x27;/g, "'").includes(MACPASS_CREDIT));
  assert.ok(!h.includes('data-learn-open=""'));
  assert.match(readSrc("src/components/LearnBar.jsx"), /key === "Escape"/);
});
test("everything is lazy: App.jsx and the host door know nothing of learning paths; the Tasks host mounts the bar when Guide me asked", () => {
  assert.ok(!/learn/i.test(readSrc("src/App.jsx").replace(/\/\/.*|learned/gi, "")) || !/from "\.\/(lib\/learn|components\/Learn)/.test(readSrc("src/App.jsx")), "App.jsx imports nothing of the frame");
  assert.ok(!/learn/i.test(readSrc("src/components/StartDialogsHost.jsx")));
  const t = readSrc("src/components/StartDialogsTasks.jsx");
  assert.ok(/import\("\.\/LearnHost\.jsx"\)/.test(t) && /learnWanted/.test(t) && /<Learn \/>/.test(t));
  assert.ok(/detail: "tasks"/.test(readSrc("src/lib/learn/paths.js")));
});
test("hooks: Tasks chip 'Guide me', First steps button, Find entry; the bar's keys are in every language", () => {
  assert.ok(/pathForTask/.test(readSrc("src/components/StartDialogsTasks.jsx")) && /data-task-guide/.test(readSrc("src/components/StartDialogsTasks.jsx")));
  assert.ok(/data-guide-act="learn:first"|learn:first/.test(readSrc("src/help/FirstSteps.jsx")));
  assert.ok(/kind: "guide"/.test(readSrc("src/lib/startChecklistFind.js")));
  assert.deepEqual(localeMissing(["Step {i} of {n}", "Guide me", "First drilling project"]), []);
});
test("Help carries when / needs / result for the pages path 1 opens, and the app, the manual and the search show them", () => {
  for (const s of first.steps) { const p = pageById(s.help); for (const k of ["when", "needs", "result"]) assert.ok(typeof p[k] === "string" && p[k].length > 20, `${s.help}.${k}`); }
  assert.ok(/\["when", "When to use it"\]/.test(readSrc("src/help/CardPage.jsx")) && /p\.when/.test(readSrc("scripts/manual/site.jsx")) && /p\.when/.test(readSrc("src/help/content.js")));
  assert.deepEqual(localeMissing(["When to use it", "Needs", "You get"]), []);
});
