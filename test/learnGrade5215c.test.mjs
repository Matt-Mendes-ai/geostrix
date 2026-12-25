// TASKS.csv #5215 B4 (usability phase 4) — path 2, "geological model", on WA lode gold: the Model guide's seven steps as a lesson, each step's real tool, its Help page (purpose,
// when to use it, what it needs, what you get) and its manual tutorial, and a Block Diagram of a rock-layer stack (measured contacts filled, inferred between holes dashed and labelled).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { LEARN_PATHS, learnPath, pathForTask, learnStatus, needsSample } from "../src/lib/learn/paths.js";
import { pageById } from "../src/help/content.js";
import { SAMPLE_RANK } from "../src/lib/sampleCards.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";
import { WA_CREDIT } from "../src/lib/learn/credits.js";
import { creditOf } from "../src/lib/learn/lazy.js";
import { READ } from "../src/lib/learn/read.js";
import { readFileSync } from "node:fs";
const readSrc = (p) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", p), "utf8");
const localeMissing = (keys) => ["es", "pt", "fr", "ar"].flatMap((l) => { const d = JSON.parse(readSrc(`src/locales/${l}.json`)); return keys.filter((k) => !(k in d)).map((k) => `${l}: ${k}`); });

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-learn5215b-"));
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
writeFileSync(path.join(dir, "e.entry.jsx"), `import LearnBar from ${abs("src/components/LearnBar.jsx")}; import { DIAGRAMS } from ${abs("src/help/diagrams/index.jsx")}; export { LearnBar, DIAGRAMS };`);
const out = path.join(dir, "e.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(dir, "e.entry.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" }, define: { "import.meta.env": "{}" }, logLevel: "silent" }).outputFiles[0].text);
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { LearnBar, DIAGRAMS } = await import(pathToFileURL(out).href);

const grade = learnPath("grade");
test("path 4: the grade estimation exercise on WA lode gold, six steps each with a real tool, Help page and manual tutorial", () => {
  assert.ok(grade && LEARN_PATHS.includes(grade)); assert.deepEqual(grade.task, ["grade"]); assert.equal(pathForTask("grade"), grade);
  assert.equal(grade.title, "Grade estimation exercise"); assert.equal(grade.sample.id, "wa_gold"); assert.equal(creditOf("wa_gold"), WA_CREDIT);
  assert.deepEqual(grade.steps.map((s) => s.label), ["Compositing", "Grade stats", "Variogram", "Search", "Blocks", "Run"], "each a tool's or the dialog's own label");
  const ids = new Set(TUTORIALS.map((t) => t.id));
  for (const s of grade.steps) { assert.ok(pageById(s.help), `${s.id}: ${s.help}`); assert.ok(ids.has(s.tutorial), `${s.id}: ${s.tutorial}`); assert.ok(s.act?.tool, `${s.id}: act`); for (const k of ["when", "needs", "result"]) assert.ok(String(pageById(s.help)[k] || "").length > 20, `${s.id}: ${s.help}.${k}`); }
  assert.equal(grade.needs({ layers: {} }), true, "no assays: asks first"); assert.equal(grade.needs({ assayElements: ["Au"], assays: [{}] }), false);
});
test("Run is done by an estimate block model; the rest count once passed", () => {
  const run = grade.steps.at(-1);
  assert.equal(run.done({ voxelModels: [{ source: "grid" }] }), false); assert.equal(run.done({ voxelModels: [{ source: "estimate-idw" }] }), true);
  assert.ok(grade.steps.slice(0, -1).every((s) => s.done === null));
});
test("the fixed end card: shown on the last step only, with Matt's words; never on the first steps", () => {
  assert.equal(grade.endCard, "An exercise, not a resource"); assert.equal(grade.endNote, "Resource estimates need a qualified person and a reporting standard.");
  const mk = (at) => renderToStaticMarkup(React.createElement(LearnBar, { path: grade, status: learnStatus(grade, {}, new Set(grade.steps.slice(0, at).map((s) => s.id))), at, onOpen() {}, onBack() {}, onNext() {}, onClose() {}, onHelp() {}, onSample() {}, onGo() {} }));
  const last = mk(5), first = mk(0);
  assert.match(last, /data-learn-end=""/); assert.match(last, /An exercise, not a resource/); assert.match(last, /qualified person/);
  assert.ok(!first.includes("data-learn-end"));
  assert.ok(!renderToStaticMarkup(React.createElement(LearnBar, { path: learnPath("first"), status: learnStatus(learnPath("first"), {}, new Set()), at: 5, onOpen() {}, onBack() {}, onNext() {}, onClose() {}, onHelp() {}, onSample() {}, onGo() {} })).includes("data-learn-end"), "other paths have none");
  assert.deepEqual(localeMissing(["Grade estimation exercise", "An exercise, not a resource", "Resource estimates need a qualified person and a reporting standard."]), []);
});
test("the exercise page shows every choice as default, suggested (with the reason) or yours, and says it is not a resource", () => {
  const p = pageById("grade-exercise");
  assert.ok(p, "page"); assert.ok(p.cautions.some((c) => /not a resource estimate/i.test(c)), "the caution"); assert.match(p.summary, /yours/i);
  assert.deepEqual(p.fields.map((f) => f.name), ["Composite length", "Top cut", "Variogram", "Search radius", "Block size", "Method"]);
  for (const f of p.fields) { assert.match(f.what, /Default: .{8,}\. Suggested: .{8,}\./, f.name); assert.match(f.choose, /^Why: .{8,}/, f.name); }
  assert.equal(grade.steps.at(-1).help, "grade-estimation"); assert.equal(grade.endHelp, "grade-exercise", "the end card opens the exercise page"); for (const k of ["when", "needs", "result"]) assert.ok(p[k].length > 20, k);
  assert.match(readSrc("src/lib/help.js"), /"Estimation exercise": "grade-exercise"/, "the card is listed with the pane titles");
});
test("startup stays flat: the path file imports nothing heavy; locale keys exist", () => {
  assert.ok(!/from "\.\.?\/(\.\.\/)?(guide|sampleCredits|credits)/.test(readSrc("src/lib/learn/grade.js")));
  assert.match(readSrc("src/lib/learn/paths.js"), /import grade from "\.\/grade\.js"/);
});
