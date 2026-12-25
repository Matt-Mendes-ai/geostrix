// TASKS.csv #5215 B2 (usability phase 4) — path 2, "geological model", on WA lode gold: the Model guide's seven steps as a lesson, each step's real tool, its Help page (purpose,
// when to use it, what it needs, what you get) and its manual tutorial, and a Block Diagram of a rock-layer stack (measured contacts filled, inferred between holes dashed and labelled).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { LEARN_PATHS, learnPath, pathForTask, learnStatus, needsSample } from "../src/lib/learn/paths.js";
import { GUIDE_STEPS } from "../src/lib/guide/guideSteps.js";
import { pageById } from "../src/help/content.js";
import { SAMPLE_RANK } from "../src/lib/sampleCards.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";
import { WA_CREDIT } from "../src/lib/learn/credits.js";
import { creditOf } from "../src/lib/learn/lazy.js";
import { READ } from "../src/lib/learn/read.js";
import { layerStack } from "../src/help/diagrams/figureBlock.js";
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

const model = learnPath("model");
test("path 2: the Model guide's seven steps, WA lode gold, each with a real tool, a Help page and a tutorial", () => {
  assert.ok(model && LEARN_PATHS.includes(model)); assert.deepEqual(model.task, ["model"]); assert.equal(pathForTask("model"), model);
  assert.deepEqual(model.steps.map((s) => s.label), GUIDE_STEPS.map((s) => s.title), "the guide's own step names: no new labels");
  assert.deepEqual(model.steps.map((s) => s.id), GUIDE_STEPS.map((s) => s.id));
  const ids = new Set(TUTORIALS.map((t) => t.id));
  for (const s of model.steps) { assert.ok(pageById(s.help), `${s.id}: ${s.help}`); assert.ok(ids.has(s.tutorial), `${s.id}: ${s.tutorial}`); assert.ok(Array.isArray(s.act) || s.act?.tool, `${s.id}: act`); assert.ok(s.done === null || typeof s.done === "function", `${s.id}: done`); }
  assert.equal(model.sample.id, "wa_gold"); assert.ok(SAMPLE_RANK.includes("wa_gold")); assert.equal(creditOf(model.sample.id), WA_CREDIT);
  assert.match(readSrc("scripts/manual/tutorials.js"), /import \{[^}]*WA_CREDIT[^}]*\} from "\.\.\/\.\.\/src\/lib\/learn\/credits\.js"/, "one credit line for the app and the manual");
});
test("every learning path's Help pages say when to use it, what it needs and what you get", () => {
  for (const p of LEARN_PATHS) for (const s of p.steps) for (const k of ["when", "needs", "result"]) assert.ok(String(pageById(s.help)?.[k] || "").length > 20, `${p.id}/${s.id}: ${s.help}.${k}`);
});
test("done is read from the guide's status; the lesson asks for the sample when the project has no logs", () => {
  const st = learnStatus(model, {}, new Set());
  assert.equal(st.steps.length, 7); assert.equal(st.at, 0); assert.ok(st.steps.every((s) => typeof s.state === "string"));
  assert.equal(needsSample({}, model), true); assert.equal(needsSample({ collars: [{}] }, model), true, "holes but no logs: the lesson needs logs");
  assert.equal(needsSample({ collars: [{}], layers: { litho: [{ hole_id: "A" }] } }, model), false);
  assert.equal(needsSample({}, learnPath("first")), true); assert.equal(needsSample({ collars: [{}] }, learnPath("first")), false, "path 1 is unchanged");
});
test("the bar asks with the path's own words and its sample's credit", () => {
  const h = renderToStaticMarkup(React.createElement(LearnBar, { path: model, credit: WA_CREDIT, status: learnStatus(model, {}, new Set()), at: 0, ask: true, onOpen() {}, onBack() {}, onNext() {}, onClose() {}, onHelp() {}, onSample() {}, onGo() {} }));
  assert.match(h, /No logs/); assert.ok(h.replace(/&#x27;/g, "'").includes(WA_CREDIT));
});
test("the layer-stack Block Diagram: contacts sit on their surfaces inside the box, holes cross every surface, and the figure carries Schematic, a key and no raw colour", () => {
  const g = layerStack();
  assert.ok(g.surfaces.length >= 2 && g.holes.length >= 2);
  for (const c of g.contacts) { const s = g.surfaces[c.surface]; assert.ok(Math.abs(c.pt[1] - (s.y0 + s.slope * c.pt[0])) < 1e-9, "on its surface"); assert.ok(c.pt[0] >= 0 && c.pt[0] <= g.w && c.pt[1] >= 0 && c.pt[1] <= g.h && c.pt[2] >= 0 && c.pt[2] <= g.d, "inside the box"); }
  assert.equal(g.contacts.length, g.holes.length * g.surfaces.length);
  const h = renderToStaticMarkup(React.createElement(DIAGRAMS.layerStackBlock));
  assert.match(h, /Schematic/); assert.match(h, /Measured.*contact/); assert.match(h, /Inferred/); assert.match(h, /stroke-dasharray/); assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(h), "tokens only");
  const p = pageById("stratigraphic-stack"), fig = [].concat(p.figure || []).find((f) => f.diagram === "layerStackBlock");
  assert.ok(fig && fig.alt.length > 30, "on the stack's page, with an alt");
});
test("new words are keys in every language", () => assert.deepEqual(localeMissing(["Geological model", "Measured contact", "Inferred"]), []));
test("path files load nothing heavy at startup: credits and the guide reader come with the lazy host", () => {
  for (const f of ["src/lib/learn/paths.js", "src/lib/learn/first.js", "src/lib/learn/geochem.js", "src/lib/learn/model.js", "src/lib/learn/map.js"]) assert.ok(!/from "\.\.?\/(\.\.\/)?(guide|sampleCredits|credits)/.test(readSrc(f)), `${f} imports nothing heavy`);
  assert.match(readSrc("src/components/LearnHost.jsx"), /lib\/learn\/lazy\.js/);
  assert.equal(typeof READ.guide, "function", "lazy.js installs the guide's reader");
  assert.equal(learnStatus(model, { layers: {} }, new Set()).steps[0].state, "next", "an empty project: the first step is next");
});
test("Open on a step whose tool changes nothing in the store still moves the bar: onOpen always sets state after marking the step seen", () => {
  const src = readSrc("src/components/LearnHost.jsx"), open = src.match(/onOpen=\{\(\) => \{([^}]*(?:\}[^}]*)?)\}\}/);
  assert.ok(open, "onOpen found");
  const body = open[1], i = body.indexOf("pass()"), j = body.indexOf("setSt(", i);
  assert.ok(i >= 0 && j > i, "setSt runs after pass(), unconditionally (a ref write alone renders nothing)");
  assert.ok(!/if \(st\.ask\) setSt/.test(body), "not only in the ask state");
});
