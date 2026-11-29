// TASKS.csv #4107 — the #4103 bug class: a component CALLS a prop optionally (`onBuild?.(...)`) and a place that uses the component does not pass it, so the button
// does nothing and nothing complains (Faults > Build lost its `addWorldMeshSurface` prop and built nothing from v0.2.9 to v0.2.15). This scanner finds those use sites.
// scanOptionalProps([{ rel, src }]) -> rows "file:line <Component> (defined file) does not pass: a, b". A use that spreads props ({...p}) is not judged.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

export function scanOptionalProps(files) {
  const { parse } = require("@babel/parser"), traverse = require("@babel/traverse").default;
  const comps = new Map(), used = [];
  for (const { rel, src } of files) {
    let ast; try { ast = parse(src, { sourceType: "module", plugins: ["jsx"], errorRecovery: true }); } catch { continue; }
    const visitFn = (name, path) => {
      if (!name || !/^[A-Z]/.test(name)) return;
      const fn = path.node, p0 = fn.params?.[0]; if (!p0 || p0.type !== "ObjectPattern") return;
      const local = new Map(); // local identifier -> the prop's name
      for (const pr of p0.properties) { if (pr.type !== "ObjectProperty" || pr.key.type !== "Identifier") continue; const v = pr.value.type === "AssignmentPattern" ? pr.value.left : pr.value; if (v.type === "Identifier") local.set(v.name, pr.key.name); }
      const opt = new Set();
      path.traverse({ OptionalCallExpression(pp) { const c = pp.node.callee; if (pp.node.optional && c.type === "Identifier" && local.has(c.name)) opt.add(local.get(c.name)); } });
      if (opt.size) comps.set(name, { rel, optCalled: opt });
    };
    traverse(ast, {
      FunctionDeclaration(pp) { visitFn(pp.node.id?.name, pp); },
      VariableDeclarator(pp) { const n = pp.node; if (n.id.type === "Identifier" && (n.init?.type === "ArrowFunctionExpression" || n.init?.type === "FunctionExpression")) visitFn(n.id.name, pp.get("init")); },
      JSXOpeningElement(pp) {
        const nm = pp.node.name; if (nm.type !== "JSXIdentifier" || !/^[A-Z]/.test(nm.name)) return;
        const props = new Set(); let spread = false;
        for (const a of pp.node.attributes) { if (a.type === "JSXSpreadAttribute") spread = true; else if (a.name?.name) props.add(a.name.name); }
        used.push({ name: nm.name, rel, props, spread, line: pp.node.loc?.start.line });
      },
    });
  }
  const rows = [];
  for (const u of used) {
    const c = comps.get(u.name); if (!c || u.spread) continue;
    const missing = [...c.optCalled].filter((p) => !u.props.has(p));
    if (missing.length) rows.push(`${u.rel}:${u.line} <${u.name}> (defined ${c.rel}) does not pass: ${missing.join(", ")}`);
  }
  return rows;
}
