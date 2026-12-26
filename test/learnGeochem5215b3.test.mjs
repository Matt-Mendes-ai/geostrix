// TASKS.csv #5215 B3 (usability phase 4) — learning path 3, "geochemical analysis", taught on the bundled WA lode gold sample (CC BY 4.0). Plain data in src/lib/learn/geochem.js:
// Import assays, QAQC, Distribution, Cut-offs, Best intercepts, Look in 3D. Every label is a tool's own label, the Help pages it opens carry when / needs / result, the
// manual tutorials it points to exist, no BC sample is used, and an empty project asks before the sample opens (the credit word for word).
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
import { RIBBON_COMMANDS } from "../src/lib/commandList.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";
import { WA_CREDIT } from "../src/lib/learn/credits.js";
import { creditOf } from "../src/lib/learn/lazy.js";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-learn5215b3-"));
const abs = (p) => JSON.stringify(path.join(here, "..", p).replace(/\\/g, "/"));
writeFileSync(path.join(dir, "bar.entry.jsx"), `import LearnBar from ${abs("src/components/LearnBar.jsx")}; export { LearnBar };`);
const out = path.join(dir, "bar.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(dir, "bar.entry.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" }, define: { "import.meta.env": "{}" }, logLevel: "silent" }).outputFiles[0].text);
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { LearnBar } = await import(pathToFileURL(out).href);

const geo = learnPath("geochem");
const LABELS = ["Import assays", "QAQC", "Distribution", "Cut-offs", "Best intercepts", "Look in 3D"];

test("path 3 is plain data on WA lode gold: six steps named by the tools' own labels, each with a real action, a Help page and a manual tutorial", () => {
  assert.ok(geo && LEARN_PATHS.includes(geo));
  assert.equal(geo.title, "Geochemical analysis");
  assert.deepEqual(geo.steps.map((s) => s.label), LABELS);
  assert.equal(new Set(geo.steps.map((s) => s.id)).size, geo.steps.length, "step ids are unique");
  const ids = new Set(TUTORIALS.map((t) => t.id)), tools = new Set(RIBBON_COMMANDS.map(([n, tab]) => `${tab}:${n}`));
  for (const s of geo.steps) {
    assert.ok(pageById(s.help), `${s.id}: Help page ${s.help}`);
    assert.ok(ids.has(s.tutorial), `${s.id}: tutorial ${s.tutorial}`);
    assert.ok(Array.isArray(s.act) || (s.act && s.act.tool) || s.act === null, `${s.id}: act`);
    if (s.act?.tool) assert.ok(tools.has(s.act.tool.join(":")), `${s.id}: ribbon button ${s.act.tool.join(" > ")} exists`);
  }
  assert.deepEqual(geo.steps.filter((s) => s.act?.tool).map((s) => s.act.tool), [["geochem", "QAQC"], ["geochem", "Grade stats"], ["geochem", "Grade stats"], ["geochem", "Best intercepts"]]);
  assert.deepEqual(geo.task, ["geochem"]); assert.equal(pathForTask("geochem"), geo); assert.equal(pathForTask("import")?.id, "first");
});
test("the sample is WA lode gold, bundled and open (CC BY 4.0), with its credit word for word; no BC sample anywhere in the path or its tutorials", () => {
  assert.equal(geo.sample.id, "wa_gold"); assert.ok(SAMPLE_RANK.includes("wa_gold")); assert.equal(creditOf(geo.sample.id), WA_CREDIT);
  assert.match(WA_CREDIT, /Creative Commons Attribution 4\.0/); assert.match(WA_CREDIT, /WAMEX/);
  const t = readSrc("scripts/manual/tutorials.js");
  assert.ok(/import \{[^}]*\bWA_CREDIT\b[^}]*\} from "\.\.\/\.\.\/src\/lib\/learn\/credits\.js"/.test(t) && !/const WA_CREDIT =/.test(t), "the manual and the bar share one credit line");
  const src = readSrc("src/lib/learn/geochem.js");
  assert.ok(!/harry|silvertip|perk|woodjam/i.test(src), "no BC sample");
  for (const s of geo.steps) assert.ok(!/harry|silvertip|perk|woodjam/i.test(JSON.stringify(TUTORIALS.find((x) => x.id === s.tutorial))), `${s.tutorial}: no BC sample`);
});
test("learnStatus: assays imported is read from the project; the other steps count once passed; one step is next", () => {
  const none = learnStatus(geo, {}, new Set());
  assert.equal(none.at, 0); assert.equal(none.steps[0].state, "next"); assert.ok(none.steps.slice(1).every((s) => s.state === "waiting"));
  const held = learnStatus(geo, { collars: [{ hole_id: "A" }], assayElements: ["Au"] }, new Set());
  assert.equal(held.steps[0].state, "done"); assert.equal(held.at, 1); assert.equal(held.steps[1].state, "next");
  assert.equal(learnStatus(geo, { collars: [{}] }, new Set()).steps[0].state, "next", "holes alone are not assays");
  const seen = learnStatus(geo, { assayElements: ["Au"] }, new Set(["qaqc", "distribution"]));
  assert.deepEqual(seen.steps.map((s) => s.state), ["done", "done", "done", "next", "waiting", "waiting"]);
  assert.equal(learnStatus(geo, { assayElements: ["Au"] }, new Set(geo.steps.map((s) => s.id))).allDone, true);
  assert.equal(needsSample({}), true); assert.equal(needsSample({ assayElements: ["Au"] }), false);
});
const bar = (p = {}) => renderToStaticMarkup(React.createElement(LearnBar, { path: geo, status: learnStatus(geo, { assayElements: ["Au"] }, new Set()), at: 1, onOpen() {}, onBack() {}, onNext() {}, onClose() {}, onHelp() {}, onSample() {}, ...p }));
test("the bar draws the path: step 2 of 6 is QAQC; an empty project asks before the sample opens, with the credit word for word", () => {
  const h = bar();
  assert.match(h, /data-learn="geochem"/); assert.match(h, /Step 2 of 6/); assert.match(h, /QAQC/); assert.ok(h.includes('data-learn-open=""'));
  const ask = bar({ ask: true, credit: WA_CREDIT });
  assert.match(ask, /data-learn-ask=""/); assert.ok(ask.includes('data-learn-sample=""')); assert.ok(ask.replace(/&#x27;/g, "'").replace(/&amp;/g, "&").includes(WA_CREDIT.replace(/&/g, "&")), "the credit is shown word for word");
  assert.ok(!ask.includes('data-learn-open=""'));
});
test("Help carries when / needs / result for every page the path opens", () => {
  for (const id of new Set(geo.steps.map((s) => s.help))) { const p = pageById(id); for (const k of ["when", "needs", "result"]) assert.ok(typeof p[k] === "string" && p[k].length > 20, `${id}.${k}`); }
  assert.deepEqual([...new Set(geo.steps.map((s) => s.help))], ["import-assays", "qaqc", "grade-statistics", "best-intercepts", "colour-filter-holes"]);
});
test("the title and the credit are in every language; the path is listed once, lazily", () => {
  assert.deepEqual(localeMissing(["Geochemical analysis", ...LABELS]), []);
  assert.equal(LEARN_PATHS.filter((p) => p.id === "geochem").length, 1);
  assert.ok(/from "\.\/geochem\.js"/.test(readSrc("src/lib/learn/paths.js")));
  assert.ok(!/learn\/geochem/.test(readSrc("src/App.jsx")), "App.jsx imports nothing of the path");
});
