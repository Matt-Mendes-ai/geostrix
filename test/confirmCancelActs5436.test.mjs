// TASKS.csv #5436 — a question taken down (another project is shown) answers null. Where Cancel stops, that is enough; where Cancel DOES something,
// the caller must stop on null. Every askConfirm / askChoice / confirm call in src is read: unless its shape can only stop on a falsy answer
// (if (!ok) return; if (ok) { … } with nothing after), it is listed below with what stops it. A new call of another shape fails here until listed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@babel/parser";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const walk = (d, out = []) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, out); else if (/\.jsx?$/.test(n)) out.push(p); } return out; };
const ASK = /^(askConfirm|askChoice|confirm|confirmDestructive|confirmFn)$/;

const endsInExit = (s) => !!s && (s.type === "ReturnStatement" || s.type === "ThrowStatement"
  || (s.type === "BlockStatement" && s.body.length > 0 && endsInExit(s.body[s.body.length - 1]) && s.body.slice(0, -1).every((x) => x.type === "ExpressionStatement")));
const returnsACall = (s) => { const last = s.type === "BlockStatement" ? s.body[s.body.length - 1] : s; return last.type === "ReturnStatement" && /Call|Await/.test(last.argument?.type || ""); };
// true: a falsy answer can only stop
function onlyStops(call, parents) {
  let i = parents.length - 1, cur = call, negated = false;
  while (i >= 0 && (parents[i].type === "AwaitExpression" || (parents[i].type === "UnaryExpression" && parents[i].operator === "!"))) { if (parents[i].type === "UnaryExpression") negated = !negated; cur = parents[i]; i--; }
  while (i >= 0 && parents[i].type === "LogicalExpression") { cur = parents[i]; i--; }
  const q = parents[i];
  if (q?.type !== "IfStatement" || q.test !== cur) return false;
  if (negated) return endsInExit(q.consequent) && !returnsACall(q.consequent);
  const block = parents[i - 1];
  return !q.alternate && block?.type === "BlockStatement" && block.body.indexOf(q) === block.body.length - 1;
}

function sites() {
  const found = [];
  for (const file of walk(path.join(root, "src"))) {
    const src = fs.readFileSync(file, "utf8");
    if (!/askConfirm|askChoice|confirm/.test(src)) continue;
    const rel = path.relative(root, file).replace(/\\/g, "/"), lines = src.split(/\r?\n/);
    const visit = (node, parents) => {
      if (!node || typeof node.type !== "string") return;
      if (node.type === "CallExpression" && node.callee.type === "Identifier" && ASK.test(node.callee.name) && !onlyStops(node, parents)) {
        const at = node.loc.start.line - 1;
        found.push({ rel, line: at + 1, text: lines[at], after: lines.slice(at, at + 16).join("\n") });
      }
      for (const k of Object.keys(node)) { const v = node[k]; if (Array.isArray(v)) for (const x of v) visit(x, [...parents, node]); else if (v && typeof v.type === "string") visit(v, [...parents, node]); }
    };
    visit(parse(src, { sourceType: "module", plugins: ["jsx"] }).program, []);
  }
  return found;
}

// [file, a part of the call's line, what stops on null: a pattern in the lines from the call on, or [another file, a pattern in it] for a
// wrapper whose caller decides]
const LISTED = [
  // the dialog itself, and the shared wrapper (its callers are read as calls of confirmDestructive)
  ["src/components/ConfirmHost.jsx", "askChoice", /./],
  ["src/lib/confirmDestructive.js", "return askConfirm(", /return askConfirm/],
  ["src/lib/leaveGuard.js", "await askChoice(message()", /answer === "save" \|\| answer === "discard" \? close\(\) : false/],
  ["src/lib/leaveGuard.js", "await askChoice(", /!== "discard"/],
  // Cancel does something: null is told apart
  ["src/lib/adoptCrs.js", "askAdoptCrs(", /a === null \? undefined/],
  ["src/lib/adoptCrs.js", "await confirm(text)", /a === null \? undefined/],
  ["src/components/PlannedHoleParts.jsx", "Every dip in {f} is positive", /flip === null\) return/],
  ["src/components/PlannedHoleParts.jsx", "Are the azimuths in {f}", /fromRef === null\) return/],
  ["src/modules/GeochemModule.jsx", "const ok = await askConfirm(", /ok === null\) return/],
  ["src/modules/GeochemModule.jsx", "const update = await askConfirm(", /update === null\) return/],
  ["src/modules/GeochemModule.jsx", "anyway? They sit on samples", /nothing was added/],
  ["src/modules/GeophysicsModule.jsx", "const replace = await askConfirm(", /replace === null\) return/],
  ["src/modules/GeophysicsModule.jsx", "const relabel = () => askConfirm(", /while \(relabelOk === null\)/],
  ["src/modules/viewer/modellingRuns.js", "const cake = await askConfirm(", /cake === null\) return/],
  ["src/modules/ViewerModule.jsx", "const withOpen =", /withOpen === null\) return/],
  ["src/modules/viewer/importPipelineImpl.js", "overwriteExisting = await askConfirm(", /overwriteExisting === null\) return/],
  ["src/modules/viewer/importPipelineImpl.js", "const replace = !edited.length", /if \(gone\(\)\) return/],
  ["src/modules/viewer/importSolid.js", "viaTie = await askConfirm(", /viaTie === null\) return/],
  ["src/modules/MapsModule.jsx", "!await askConfirm(", /if \(gone\(\)\) return/],
  // Cancel only stops; the shape is not one read above
  ["src/lib/store.jsx", "const answer = await askChoice(", /else if \(answer === "save"/],
  ["src/modules/GeochemModule.jsx", "const how = await askChoice(", /how == null\) return/],
  ["src/modules/viewer/modellingRuns.js", "const answer = await askChoice(", /answer !== "asis" && answer !== "holes"/],
  ["src/modules/viewer/modellingRuns.js", "if (!(await askConfirm(`${msg}", /throw stop/],
  ["src/lib/SaveRecoveredText.js", "No backup of {file}", /return saveAs\(\); return; \}/],
  ["src/modules/ViewerModule.jsx", "? await confirmDestructive(", ["src/modules/viewer/ModellingSidebar.jsx", /if \(await confirmRemoveSurface\(s\)\) removeImplicitSurface/]],
  ["src/modules/ViewerModule.jsx", ": await confirmDestructive(", ["src/modules/viewer/ImportedSurfaceRows.jsx", /if \(await confirmRemove\(s\)\) remove\(s\.id\)/]],
  // wrappers: the caller stops on a falsy answer
  ["src/components/ProbableGradePanel.jsx", "confirmWeak:", ["src/lib/drillPlanner/prepareCache.js", /!\(await confirmWeak\(hit\.value\.model\)\)\) return null/]],
  ["src/lib/headerUnits.js", "askElevationUnit", ["src/modules/GeophysicsModule.jsx", /if \(!parsed\) return; \/\/ #5400/]],
  ["src/lib/projectKmzExport.js", "confirm = (m) => askConfirm(m)", ["src/lib/projectKmzExport.js", /!\(await confirm\(/]],
  ["src/lib/SaveRecoveredText.js", "Permanently delete the recovered work", ["src/App.jsx", /confirmDiscard/]],
  ["src/lib/tabular.js", "confirm = typeof window", ["src/lib/tabular.js", /if \(!ok\) throw/]],
  ["src/lib/tabular.js", "return confirm(tr(", ["src/lib/tabular.js", /if \(!ok\) throw/]],
  ["src/lib/terrainReplace.js", "confirmFn = (q) => askConfirm(q)", ["src/lib/terrainReplace.js", /!!\(await confirmFn\(q\)\)/]],
  ["src/lib/terrainReplace.js", "await confirmFn(q)", /!!\(await confirmFn/],
  ["src/modules/viewer/omfImport.js", "confirm = (m) => askConfirm(m)", ["src/modules/viewer/omfImport.js", /!\(await confirm\(/]],
];

test("every question whose answer is not simply a stop is listed, with what stops it when taken down", () => {
  const used = new Set(), problems = [];
  for (const s of sites()) {
    const i = LISTED.findIndex(([file, part], k) => !used.has(k) && file === s.rel && s.text.includes(part));
    if (i < 0) { problems.push(`not listed: ${s.rel}:${s.line} ${s.text.trim().slice(0, 120)}`); continue; }
    used.add(i);
    const stop = LISTED[i][2];
    const where = Array.isArray(stop) ? fs.readFileSync(path.join(root, stop[0]), "utf8") : s.after;
    if (!(Array.isArray(stop) ? stop[1] : stop).test(where)) problems.push(`nothing stops it: ${s.rel}:${s.line} ${s.text.trim().slice(0, 120)}`);
  }
  LISTED.forEach(([file, part], k) => { if (!used.has(k)) problems.push(`listed but not found: ${file} ${part}`); });
  assert.deepEqual(problems, []);
});

// A question is asynchronous: read without await, its Promise is a yes. That removed an imported surface before anyone answered.
test("no question is used as a yes / no without await", () => {
  const bad = [];
  for (const file of walk(path.join(root, "src"))) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/(?:\bif \(!?|&& !?|\|\| !?)(askConfirm|askChoice|confirm(?:[A-Z]\w*)?)\(/g)) bad.push(`${path.relative(root, file)}: ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});
