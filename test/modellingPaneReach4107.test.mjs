// TASKS.csv #4107 — a 3D Modelling pane's Build button reads its action (runVeinModel, addVoxelModel, ...) from its props; a name its mount does not
// pass is undefined, and the button runs and adds nothing, silently: eslint cannot see it, and #991 checks only the first hop (ViewerModule ->
// ModellingPanes). The Faults pane's Build made nothing from v0.2.9 to v0.2.15 that way (#4103: a name read through the pass-through `props`). Every
// hop is checked here: each pane's parameters against what ModellingPanes passes at its mount, and the names the Faults builder reads through
// `props` against what ViewerModule passes to ModellingPanes.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// the names of a destructuring list ("a, b: c, d = 1, ...rest"): { name (the prop's name), def (has a default), rest }
function names(list) {
  const out = []; let depth = 0, cur = "";
  list = list.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/.*$/gm, " "); // comments first: they hold commas
  for (const ch of list) {
    if ("{[(".includes(ch)) depth++; else if ("}])".includes(ch)) depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").trim()).filter(Boolean)
    .map((s) => ({ name: s.replace(/^\.\.\./, "").split(/[:=]/)[0].trim(), def: /=/.test(s.replace(/^[^:]*:/, "")) || /^[^:]+=/.test(s), rest: s.startsWith("...") }));
}
// the text inside the brace that opens at `open`
function inside(src, open) {
  let d = 0;
  for (let i = open; i < src.length; i++) { if (src[i] === "{") d++; else if (src[i] === "}") { d--; if (!d) return src.slice(open + 1, i); } }
  throw new Error("unbalanced braces");
}
// ModellingPanes' mounts: {toolPane === "x" && <XPane {...{ a, b }} />} -> [{ id, comp, passed: Set }]
const mountsOf = (src) => [...src.matchAll(/toolPane === "(\w+)" && <(\w+) \{\.\.\.\{/g)].map((m) => ({ id: m[1], comp: m[2], passed: new Set(names(inside(src, m.index + m[0].length - 1)).map((n) => n.name)) }));
// a pane's own parameters: export default function XPane({ a, b = 1 })
const paramsOf = (src) => { const m = src.match(/export default function \w+\(\s*\{/); return m ? names(inside(src, m.index + m[0].length - 1)) : null; };
const notPassed = (params, passed) => params.filter((p) => !p.rest && !p.def && !passed.has(p.name)).map((p) => p.name);

test("#4107 the check itself finds a name a pane reads that its mount does not pass", () => {
  const mp = 'x {toolPane === "vein" && <VeinPane {...{ paneHeader, toolPane /* a comment, b */, veinBusy }} />} y';
  const [m] = mountsOf(mp);
  assert.equal(m.comp, "VeinPane"); assert.deepEqual([...m.passed], ["paneHeader", "toolPane", "veinBusy"]);
  const pane = "export default function VeinPane({ paneHeader, runVeinModel, toolPane, veinBusy = false, setVeinTarget: setT, ...rest }) {}";
  assert.deepEqual(notPassed(paramsOf(pane).filter((p) => !p.rest), m.passed), ["runVeinModel", "setVeinTarget"]);
});

test("#4107 every 3D Modelling pane is passed every name it reads (its Build button cannot be handed an undefined action)", () => {
  const mp = read("src/modules/viewer/ModellingPanes.jsx");
  const files = Object.fromEntries([...mp.matchAll(/import (\w+) from "\.\/(panes\/\w+\.jsx)"/g)].map((m) => [m[1], m[2]]));
  const mounts = mountsOf(mp).filter((m) => files[m.comp]);
  assert.ok(mounts.length >= 14, `only ${mounts.length} pane mounts found: the mount pattern changed, update this test`);
  const problems = [];
  for (const m of mounts) {
    const params = paramsOf(read(`src/modules/viewer/${files[m.comp]}`));
    assert.ok(params, `${files[m.comp]}: no destructured parameters found`);
    const miss = notPassed(params, m.passed);
    if (miss.length) problems.push(`${m.id} (${files[m.comp]}): ${miss.join(", ")}`);
  }
  assert.deepEqual(problems, [], "names a pane reads that its mount in ModellingPanes does not pass");
});

test("#4107 the Faults builder's names, read through the pass-through props, all reach ModellingPanes from ViewerModule", () => {
  const vm = viewerWithSidebar();
  const at = vm.indexOf("<ModellingPanes {...{");
  assert.ok(at > 0, "ViewerModule's mount of ModellingPanes not found");
  const passed = new Set(names(inside(vm, at + "<ModellingPanes {...".length)).map((n) => n.name));
  assert.match(read("src/modules/viewer/panes/FaultsPane.jsx"), /<FaultsPanel \{\.\.\.props\}/);
  assert.match(read("src/modules/viewer/FaultsPanel.jsx"), /<FaultBuilder key=\{activeTabId\} \{\.\.\.props\}/);
  const fb = read("src/modules/viewer/FaultBuilder.jsx").match(/export default function FaultBuilder\(props\) \{\s*const \{([^}]*)\} = props;/);
  assert.ok(fb, "FaultBuilder no longer destructures its props in one line: update this test");
  const own = new Set(["fineTune", "pBtn"]); // FaultsPanel / FaultsPane add these themselves
  const miss = names(fb[1]).map((n) => n.name).filter((n) => !own.has(n) && !passed.has(n));
  assert.deepEqual(miss, [], "names FaultBuilder reads that ViewerModule does not pass to ModellingPanes");
  assert.ok(passed.has("addWorldMeshSurface"), "#4103: the Build button's sink");
});
