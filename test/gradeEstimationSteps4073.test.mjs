// TASKS.csv #4073, #5779 (Matt's yes, 2026-12-26) — Grade estimation in one window on the shared StepDialog (it had four steps). Pinned: every setting the steps had is still
// there, on the row of choices, in its Fine-tune group or in Also; the gold button is Run, then Add as block model, which asks the name; a changed setting greys the result and
// nothing of it can be added; the figures come first, then the cautions, the strongest four in view; "Not a resource estimate." stands beside the buttons, its reasons in the
// Help card, and the AI app access reads the sentences it reports whether they are in view or not.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { build, stop } from "esbuild";
import path from "node:path";
import { rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const m = read("src/components/GradeEstimationModal.jsx");
const between = (a, b) => { const i = m.indexOf(a), j = m.indexOf(b, i); assert.ok(i > 0 && j > i, `${a} … ${b}`); return m.slice(i, j); };
const group = (name) => { const t = between("const fineTune = (", "const gridLine = "), i = t.indexOf(`<TuneGroup title={tr("${name}")}>`); assert.ok(i > 0, name); return t.slice(i, t.indexOf("</TuneGroup>", i)); };

test("every setting of the four steps is in the window, where it belongs", () => {
  const row = between("const choices = (", "const cell = {"), also = between("const also = ", "const compNum");
  for (const t of ["setSourceKey(", "switchElement(e.target.value)" /* #4216 */, "setMethod(", "setCap}", "setSearchRadius(", "setCellSize("]) assert.ok(row.includes(t), `the row: ${t}`);
  for (const t of ["setSetPicked(", "setMemberMethods(", "setMemberCaps("]) assert.ok(also.includes(t), `Also: ${t}`);
  const WHERE = {
    Samples: ["setCompositeLength(", "setUseComposites(", "setMinCoverage(", "<UnsampledColumn", "setFloorModes(", "setSamplesFrom(", "setLogValues", "setIncludeQAQC", "<GeochemCompositingNote"],
    Domain: ["setDomainKey(", "setRestrictToDomain", "setNoCodeAsDomain", "<DomainCaps", "setShellId(", "setBelowGround"],
    Search: ["setMinSamples(", "setMaxSamples(", "setMinHoles(", "setMaxPerHole(", "setFlatReach(", "chooseHeights(", "setHgMin(", "setHgFactor(", "setMaterialHoles", "<AlongField" /* #5990: in place of the plane's tick */],
    Blocks: ["setCellHeight(", "setPadding(", "setGridMode(", 'tr("Origin {axis}"', "setBlockBudget(", "setClassifySupport"],
    Variogram: ["setVgModel(", "setDrift(", "setVgNugget", "setVgSill", "setVgRange"],
  };
  for (const [name, tokens] of Object.entries(WHERE)) for (const t of tokens) assert.ok(group(name).includes(t), `${t} should be in ${name}`);
});

test("on the shared shell: one step, Run then Add as the one primary; a stale result is greyed and cannot be added or opened", () => {
  assert.ok(m.includes('<StepDialog title={tr("Grade estimation")}') && /steps=\{steps\} at=\{0\}/.test(m) && m.includes("help={helpCard}"));
  assert.equal(between("const steps = [{", "}];").split("key: ").length - 1, 1, "one step");
  assert.match(m, /const canAdd = fresh && result\.blocksEstimated > 0;/); assert.match(m, /fresh = !!result && !stale && !running/);
  assert.match(m, /primary: canAdd \? \{ label: added \? tr\("Added ✓"\) : addLabel, onClick: askName, disabled: added \} : \{ label: runLabel, onClick: run, disabled: !canRun \|\| !!weakFitAsk/);
  assert.ok(m.includes("!bounds || overLimit || reachPending || running || alongPending || (mayFollow && along.gone) /* #5990 */ || !symbol || !uns.ready /* #2417 */"), "Run is held back as before");
  assert.match(m, /\{canAdd && \(result\.supportCounts \|\| result\.variogram\) && <MoreMenu/, "the other models: only of the result shown");
  const panel = between("const resultPanel = result && (", "const menu = ");
  assert.match(panel, /opacity: stale \? 0\.45 : 1/); assert.equal((panel.match(/disabled=\{stale\}/g) || []).length, 4, "the check, the hole-out check, its button and Grade-tonnage");
  assert.equal((m.match(/gs-btn--primary/g) || []).length, 1, "the shell's; the one left is the weak-fit question, which holds the gold button while it is asked");
  assert.match(m, /useEffect\(\(\) => \{ setWeakFitAsk\(null\); \}, \[settingsSig\]\);/, "a changed setting takes the question away, and the gold button is free again");
  assert.ok(!m.includes("useFocusTrap") && !m.includes("useEscapeKey") && !m.includes("overlay"), "the shell owns Esc, focus and the overlay");
});

test("the figures first, then the cautions with four in view; Not a resource estimate. in the footer, its reasons in the Help card", () => {
  const panel = between("const resultPanel = result && (", "const menu = ");
  assert.ok(panel.indexOf("<EstimateCheck") < panel.indexOf("<Figures") && panel.indexOf("<Figures") < panel.indexOf("<Cautions list={cautions} did={did} show={4} />"));
  assert.ok(m.includes("aside: <NotAnEstimate />"));
  const help = between("const helpCard = (", "const adv = ");
  assert.ok(help.includes("<details open>") && help.includes('data-mcp="estimate-not-resource"') && help.includes("{notResourceText()}"));
  assert.ok(m.includes("Nothing it produces is a Mineral Resource under NI 43-101 or JORC"));
  assert.ok(m.includes("its variance measures the samples' layout, not the grade's uncertainty") && help.includes("Nearest-neighbour, inverse-distance, moving-least-squares or ordinary-kriging interpolation"));
});

test("AI app access: the cautions and what the run did are given as sentences, from the result, not read off the page", () => {
  assert.match(m, /mcpLines\.current = result \? \[\.\.\.cautions\.map\(\(c\) => c\.short\), \.\.\.did\] : \[\];/);
  assert.match(m, /lines: \(\) => mcpLines\.current, notResource: notResourceText/);
  const h = read("src/components/useMcpEstimate.js");
  assert.match(h, /s\.lines/); assert.match(h, /s\.notResource/);
});

test("the figures' notes: over, under and level with nearest neighbour, clustered drilling; the volumes line above a shell's cut-off", async () => {
  const dir = mkTemp(path.join(import.meta.dirname, "..", "node_modules", ".cache", "gs-est4073-")), out = path.join(dir, "b.mjs");
  try {
    await build({ stdin: { contents: 'export { checkNotes } from "./src/components/EstimateCheck.jsx"; export { volumeLines } from "./src/components/GradeEstimationVolumes.jsx";', resolveDir: path.join(import.meta.dirname, ".."), loader: "js" }, bundle: true, format: "esm", platform: "node", outfile: out, jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent",
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
    await stop();
    const { checkNotes, volumeLines } = await import(pathToFileURL(out).href);
    const up = checkNotes({ departPct: 12.34, nnVsCompositesPct: 1 });
    assert.equal(up.mean.note, "12.3 % over nearest neighbour"); assert.equal(up.mean.far, true); assert.match(up.mean.full, /12\.3% above[\s\S]*10% or more/); assert.equal(up.composites.note, null);
    const down = checkNotes({ departPct: -4, nnVsCompositesPct: -28 });
    assert.equal(down.mean.note, "4.0 % under nearest neighbour"); assert.equal(down.mean.far, false); assert.equal(down.composites.note, "clustered drilling");
    assert.equal(checkNotes({ departPct: 0.2 }).mean.note, "matches nearest neighbour"); assert.deepEqual(checkNotes({ departPct: null }).mean, {});
    assert.deepEqual(volumeLines(null, "Zn", "%"), []);
    const v = volumeLines({ cutoff: 1, wholeM3: 5e6, insideM3: 2e6, farShare: 0.4, spacingM: 50, limited: false }, "Zn", "%");
    assert.ok(v.length >= 1 && v.every((l) => typeof l.text === "string" && !/undefined|NaN|\{/.test(l.text)), JSON.stringify(v));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a question's Escape closes the question, not the window that asked it", () => {
  const p = read("src/components/PromptModal.jsx");
  assert.match(p, /useEscapeKey\(onCancel\);/); assert.doesNotMatch(p, /e\.key === "Escape"/);
});

test("its words are in every language", () => {
  const keys = [...m.matchAll(/\btr\("((?:[^"\\]|\\.)*)"/g)].map((x) => JSON.parse(`"${x[1]}"`)).filter((k) => k.trim());
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`src/locales/${l}.json`)); assert.deepEqual([...new Set(keys)].filter((k) => !d[k]), [], l); }
});

test("#5779 Far from samples counts only the blocks at a grade shell's cut-off when the project has one: the tile gives that cut-off, not for a second element (every block)", () => {
  const s = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8"), at = s.indexOf('[tr("Far from samples")');
  assert.match(s.slice(at, at + 260), /!one && result\.volumes\.cutoff != null \? `\\u2068≥ \$\{result\.volumes\.cutoff\}/);
  assert.match(s, /farShares\(est\.cells, beforeShell, spacingM, gradeShell \? cutoff : -Infinity\), far = inShell \? null : shares\?\.above/);
});
