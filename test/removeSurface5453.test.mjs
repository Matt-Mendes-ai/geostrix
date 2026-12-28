// TASKS.csv #5453 — the 3D View's row for an imported surface removed it at once, whatever was answered: the question is asynchronous and its
// Promise was read as a yes. Every question in src is awaited, returned or chained.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { parse } from "@babel/parser";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Cancel keeps the imported surface; OK removes it, after the answer", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5453-"));
  const out = path.join(dir, "rows.mjs");
  await build({ entryPoints: [path.join(root, "src", "modules", "viewer", "ImportedSurfaceRows.jsx")], bundle: true, outfile: out, format: "esm", platform: "node",
    jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", define: { "process.env.NODE_ENV": '"production"' },
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
  const { default: Rows } = await import(pathToFileURL(out).href);
  for (const yes of [false, true]) {
    const removed = [];
    let answer;
    const [row] = Rows({ surfaces: [{ id: "s1", type: "imported", name: "shell" }], meshesRef: { current: {} }, toggle() {}, zoom() {}, isOpen: () => true, flip: () => () => {},
      remove: (id) => removed.push(id), confirmRemove: () => new Promise((ok) => { answer = ok; }) });
    const bin = [row.props.children].flat().flatMap((c) => c?.props?.items || []).find((c) => /^Remove surface/.test(c.title || "")); // #5945: a button of the row's card
    bin.onClick();
    assert.deepEqual(removed, [], "nothing is removed while the question is up");
    answer(yes);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(removed, yes ? ["s1"] : []);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

// a question is one of these calls; its answer is a promise
const ASK = /^(askConfirm|askChoice|askAdoptCrs|confirm|confirmFn|confirm[A-Z]\w*)$/;
const ACTIONS = new Set(["confirmImportXYZ", "confirmBatchXYZ", "confirmStreamed"]); // "confirm the import": what a dialog's button does, not a question
const walk = (d, list = []) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, list); else if (/\.jsx?$/.test(n)) list.push(p); } return list; };
// true: the promise is waited for, or handed on to whoever does
function waited(node, parents) {
  let cur = node;
  for (let i = parents.length - 1; i >= 0; i--) {
    const p = parents[i];
    if (p.type === "AwaitExpression" || p.type === "ReturnStatement") return true;
    if (p.type === "ArrowFunctionExpression") return p.body === cur;
    if (p.type === "MemberExpression" && p.object === cur) return p.property.name === "then";
    if (!(p.type === "ConditionalExpression" && p.test !== cur) && p.type !== "LogicalExpression") return false;
    cur = p;
  }
  return false;
}

test("every question is awaited, returned or chained: none is read as a yes", () => {
  const bad = [];
  let seen = 0;
  for (const file of walk(path.join(root, "src"))) {
    const src = fs.readFileSync(file, "utf8");
    if (!/askConfirm|askChoice|askAdoptCrs|confirm/.test(src)) continue;
    const visit = (node, parents) => {
      if (!node || typeof node.type !== "string") return;
      const name = node.type === "CallExpression" && node.callee.type === "Identifier" ? node.callee.name : null;
      if (name && ASK.test(name) && !ACTIONS.has(name)) { seen++; if (!waited(node, parents)) bad.push(`${path.relative(root, file)}:${node.loc.start.line} ${name}`); }
      for (const k of Object.keys(node)) { const v = node[k]; if (Array.isArray(v)) for (const c of v) visit(c, [...parents, node]); else if (v && typeof v.type === "string") visit(v, [...parents, node]); }
    };
    visit(parse(src, { sourceType: "module", plugins: ["jsx"] }).program, []);
  }
  assert.ok(seen > 100, `only ${seen} questions found: the check is not reading the sources`);
  assert.deepEqual(bad, []);
});
