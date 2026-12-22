// TASKS.csv #5217 (usability phase 6, B5) — a scripted walkthrough in a running test Electron (a fresh profile, English): Next on a project with a target, on an
// empty one, after a survey import and after gridding; then the gravity lesson end to end on the bundled Blake River sample. All other data is synthetic.
//   node scripts/walkthroughs/geophys5217b5.mjs --make <scratch>/target.geostrix.json     (then start the app with that file as scripts/drive-electron.mjs says)
//   CDP_PORT=9474 node scripts/walkthroughs/geophys5217b5.mjs --dir <scratch folder>      (writes stations.csv and the screenshots there; exit 1 on a failed check)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
if (arg("--make")) { // three synthetic holes and one Undrilled zones shell (no planned hole)
  const collars = [0, 100, 200].map((dx, i) => ({ hole_id: `SYN-${i + 1}`, x: 500000 + dx, y: 5300000, z: 300, azimuth: 0, dip: -90, length: 100 }));
  const shell = { id: "impl_1_1_undrilled", name: "Synthetic shell", visible: true, vertexCount: 4, faceCount: 4, type: "unit_volume", relationships: [], closure: "closed", params: {},
    vertices: [500000, 5300000, 250, 500050, 5300000, 250, 500000, 5300050, 250, 500000, 5300000, 200], indices: [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3] };
  fs.writeFileSync(arg("--make"), JSON.stringify({ version: 36, project: { name: "Target synthetic", epsg: 26917, crsSet: true }, collars, survey: [], generatedSurfaces: [shell] }));
  process.exit(0);
}
const DIR = arg("--dir") || ".";
const run = (cmd, ...a) => spawnSync(process.execPath, ["scripts/drive-electron.mjs", cmd, ...a], { encoding: "utf8", env: { ...process.env, CDP_TIMEOUT_MS: "90000" } });
const HELPERS = `const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s) => document.querySelector(s), text = (s) => q(s)?.innerText.replace(/\\s+/g, " ").trim() || "";
  const button = (label, root = document) => [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === label && b.offsetParent !== null);
  const until = async (f, ms = 60000) => { for (let t = 0; t < ms; t += 250) { const v = f(); if (v) return v; await sl(250); } return null; };
  const menu = (a) => window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: a }));
  const esc = async () => { for (let i = 0; i < 3; i++) { document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sl(150); } };
  const tasks = async () => { if (!q("[data-tasks]")) q("[data-tasks-btn]").click(); await until(() => q("[data-tasks]")); await sl(400);
    return { next: text("[data-next]"), geophys: text("[data-task=geophys]"), plan: text("[data-task=plan]") }; };
  const closeTasks = async () => { q("[data-tasks]")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await sl(300); };
  const fresh = async () => { await esc(); await closeTasks(); menu("new-project"); await sl(1500);
    const d = [...document.querySelectorAll("[role=dialog], [role=alertdialog]")].pop(); if (d) (button("OK", d) || button("Discard", d) || button("New", d))?.click(); await sl(1500); await esc(); };`;
const page = (body) => {
  const r = run("eval", `(async () => { ${HELPERS} ${body} })()`);
  try { return JSON.parse(r.stdout.trim()); } catch { return { error: (r.stdout || r.stderr || "").slice(0, 300) }; }
};
const shot = (name) => run("shot", path.join(DIR, `${name}.png`));
let failed = 0;
const check = (name, ok, got) => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}  ${JSON.stringify(got)}`); };

// 1. a project with holes and a value shell, no planned hole: the other suggestions are set aside until the target one shows
let r = page(`window.__errors = []; addEventListener("error", (e) => window.__errors.push(String(e.message))); addEventListener("unhandledrejection", (e) => window.__errors.push(String(e.reason)));
  const log = console.error; console.error = (...a) => { window.__errors.push(a.map(String).join(" ").slice(0, 200)); log(...a); };
  await sl(3000); await esc(); const seen = []; let t = await tasks();
  for (let i = 0; i < 10 && t.next && !/Plan drilling/.test(t.next.split("Not now")[0]); i++) { seen.push(t.next.slice(0, 40)); q("[data-next-later]")?.click(); await sl(500); t = await tasks(); }
  return { seen, ...t };`);
check("target with no planned hole", /Next: Plan drilling/.test(r.next) && /1 target/.test(r.next), r);
shot("1-target");
r = page(`q("[data-next-go]")?.click(); const ok = await until(() => /Planned drillholes/.test(document.body.innerText), 30000); return { pane: !!ok, at: q('.ge-tool-btn[aria-current="page"]')?.textContent.trim() };`);
check("its button opens Planned holes", r.pane && r.at === "Targeting", r);

// 2. an empty project: nothing about geophysics or targets
r = page(`await fresh(); return await tasks();`);
check("empty: no geophysics or target suggestion", !/Grid a survey|Plan drilling|Project CRS/.test(r.next) && /No survey/.test(r.geophys), r);
shot("2-empty");

// 3. a synthetic station file imported in Geophysics
const csv = ["x,y,z,bouguer", ...Array.from({ length: 144 }, (_, i) => { const a = i % 12, b = Math.floor(i / 12); return `${500000 + a * 100},${5300000 + b * 100},300,${(-50 + Math.sin(a / 3) + Math.cos(b / 3)).toFixed(3)}`; })];
fs.writeFileSync(path.join(DIR, "stations.csv"), csv.join("\n"));
page(`await closeTasks(); menu("module-geophysics"); await until(() => q('input[accept=".csv,.dat,.txt"]')); await sl(800); return {};`);
run("file", 'input[accept=".csv,.dat,.txt"]', path.resolve(DIR, "stations.csv"));
r = page(`await sl(4000); const notice = document.body.innerText.includes("stations.csv"); return { notice, ...(await tasks()) };`);
check("after the import: Grid a survey", /Next: Grid a survey/.test(r.next) && /1 survey · No grid/.test(r.next) && /1 survey/.test(r.geophys), r);
shot("3-imported");

// 4. its button lands on the Grid step; gridding answers it
r = page(`q("[data-next-go]")?.click(); const b = await until(() => button("Generate raster"), 30000); if (!b) return { button: false }; b.click(); await sl(5000); return { button: true, ...(await tasks()) };`);
check("after gridding: no grid suggestion", r.button && !/Grid a survey/.test(r.next) && /1 survey/.test(r.geophys), r);
shot("4-gridded");

// 5. the gravity lesson, from Find, on the bundled sample
r = page(`await fresh(); await closeTasks(); button("Find").click(); const input = await until(() => q("[role=combobox]"));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "gravity survey"); input.dispatchEvent(new Event("input", { bubbles: true })); await sl(600);
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await until(() => q("[data-learn]"), 30000);
  return { ask: !!q("[data-learn-ask]"), credit: text("[data-learn-credit]") };`);
check("the lesson asks before opening the sample, with its credit", r.ask && /Open Government Licence/.test(r.credit), r);
shot("5-ask");
const bar = `const bar = () => ({ bar: text("[data-learn]"), dots: [...document.querySelectorAll("[data-learn-dot]")].map((d) => d.getAttribute("data-learn-dot")).join(" ") });`;
r = page(`${bar} q("[data-learn-sample]").click(); await until(() => /Step 2 of 4/.test(text("[data-learn]")), 90000); await sl(2000); const t = await tasks(); await closeTasks(); return { ...bar(), ...t };`);
check("sample open: step 2, Grid; the published grid keeps Next quiet about gridding", /Step 2 of 4 Grid/.test(r.bar) && !/Grid a survey/.test(r.next), r);
shot("6-sample");
r = page(`${bar} q("[data-learn-open]").click(); const b = await until(() => button("Generate raster"), 30000); if (!b) return { button: false }; b.click(); await until(() => /Step 3 of 4/.test(text("[data-learn]")), 90000); return { button: true, ...bar() };`);
check("Grid: the pane's Grid step, then step 3", r.button && /Step 3 of 4 Filter/.test(r.bar), r);
shot("7-gridded");
r = page(`${bar} q("[data-learn-open]").click(); const sel = await until(() => [...document.querySelectorAll("select")].find((s) => s.offsetParent && [...s.options].some((o) => o.value === "vd1")), 30000); if (!sel) return { select: false };
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, "vd1"); sel.dispatchEvent(new Event("change", { bubbles: true })); await sl(500);
  const b = button("Compute the filtered grid"); if (!b || b.disabled) return { select: true, button: false }; b.click(); await until(() => /Step 4 of 4/.test(text("[data-learn]")), 90000); return { select: true, button: true, ...bar() };`);
check("Filter: the Maps filter step, then step 4", /Step 4 of 4 Look in 3D/.test(r.bar || ""), r);
shot("8-filtered");
r = page(`${bar} q("[data-learn-open]").click(); await sl(2500); return { at: q('.ge-tool-btn[aria-current="page"]')?.textContent.trim(), ...bar() };`);
check("Look in 3D opens StrixViewer", r.at === "StrixViewer", r);
shot("9-3d");
// 6. the lesson from the Tasks goal: on an empty project the sample loads there; on a project with work it opens beside it, and the guide stays
const fromTasks = `const tabs = () => [...document.querySelectorAll(".ge-tab-switch")].map((b) => b.getAttribute("aria-label"));
  const guide = async () => { await tasks(); q("[data-task=geophys] button").click(); (await until(() => q("[data-task-guide]"), 30000))?.click(); await until(() => q("[data-learn-ask]"), 30000); };
  const sample = async () => { q("[data-learn-sample]")?.click(); await until(() => /Step 2 of 4/.test(text("[data-learn]")), 90000); await sl(2000); };`;
r = page(`${fromTasks} await fresh(); q("[data-learn-close]")?.click(); await sl(500); const before = tabs(); await guide(); const ask = !!q("[data-learn-ask]"); await sample(); return { ask, before: before.length, after: tabs().length, bar: text("[data-learn]") };`);
check("empty project: the sample loads in it, no new tab", r.ask && r.after === r.before && /Step 2 of 4/.test(r.bar), r);
shot("10-tasks-empty");
r = page(`${fromTasks} q("[data-learn-close]")?.click(); await closeTasks(); await sl(500); document.querySelectorAll(".ge-tab-switch")[0].click(); await sl(3000); const before = tabs();
  await guide(); const ask = !!q("[data-learn-ask]"); await sample(); const after = tabs(), bar = text("[data-learn]");
  document.querySelectorAll(".ge-tab-switch")[0].click(); await sl(3000); const t = await tasks(); return { ask, before: before.length, after: after.length, names: after, bar, kept: t.plan, barAfterSwitch: !!q("[data-learn]") };`);
check("a project with work: the sample opens in a new tab, the guide stays, the work is untouched", r.ask && r.after === r.before + 1 && /Step 2 of 4/.test(r.bar) && /3 holes/.test(r.kept), r);
check("switching to another project still ends the guide", r.barAfterSwitch === false, r);
shot("11-tasks-work");

r = page(`return { errors: window.__errors };`);
check("no page or console error", Array.isArray(r.errors) && r.errors.length === 0, r);
console.log(`\n${failed ? `${failed} check(s) failed` : "every check passed"}`);
process.exit(failed ? 1 : 0);
