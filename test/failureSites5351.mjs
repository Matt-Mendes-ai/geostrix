// The messages that say something the user asked for did not happen, or that part of it is missing (TASKS.csv #5351), found by their
// English key in the source. A site is marked when it stands inside asFailure(...) or errorNotice(...).
import fs from "node:fs";
import { parse } from "@babel/parser";

export const SITES = JSON.parse(fs.readFileSync(new URL("./failureSites5351.json", import.meta.url), "utf8"));

const literals = (n) => (!n ? [] : n.type === "StringLiteral" ? [n.value] : n.type === "ConditionalExpression" ? [...literals(n.consequent), ...literals(n.alternate)] : []);

// -> [{ key, start, end, name, marked }] for one file's source, one entry per notice(...) / tr(...) call that holds a listed key
export function findSites(source, keys) {
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const out = [];
  const walk = (n, marked) => {
    if (!n || typeof n.type !== "string") return;
    let inside = marked;
    if (n.type === "CallExpression") {
      const name = n.callee.name;
      if (name === "asFailure" || name === "errorNotice") inside = true;
      if (name === "notice" || name === "tr") {
        const texts = literals(n.arguments[0]);
        const key = keys.find((k) => texts.some((s) => s.startsWith(k)));
        if (key) out.push({ key, start: n.start, end: n.end, name, marked: inside });
      }
    }
    for (const k in n) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => walk(c, inside));
      else if (v && typeof v.type === "string") walk(v, inside);
    }
  };
  walk(ast.program, false);
  return out;
}
