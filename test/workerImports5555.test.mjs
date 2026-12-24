// TASKS.csv #5555 — Vite builds each worker on its own: one that reaches a .jsx file or React parses the interface again (seven took every Lucide icon in through metreUnits.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const src = fileURLToPath(new URL("../src", import.meta.url));
const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;'"]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']/g;
const files = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.jsx?$/.test(f)).map((f) => path.join(src, f));
const workers = new Set(files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/new Worker\(\s*new URL\(\s*"([^"]+)"/g)].map((m) => path.resolve(path.dirname(f), m[1]))));

test("no worker's imports reach the interface", () => {
  assert.ok(workers.size >= 30, `${workers.size} workers found`);
  const bad = [];
  for (const w of workers) {
    const seen = new Map([[w, null]]), todo = [w];
    const trail = (f) => (f ? [...trail(seen.get(f)), path.relative(src, f)] : []);
    while (todo.length) {
      const f = todo.pop();
      for (const m of readFileSync(f, "utf8").matchAll(IMPORT)) {
        const spec = (m[1] || m[2] || m[3]).split("?")[0];
        if (/^(react|react-dom|lucide-react)(\/|$)/.test(spec) || spec.endsWith(".jsx")) { bad.push(`${trail(f).join(" > ")} > ${spec}`); continue; }
        if (!spec.startsWith(".") || spec.endsWith(".json")) continue;
        const base = path.resolve(path.dirname(f), spec), to = [base, `${base}.js`].find((p) => existsSync(p) && statSync(p).isFile());
        if (to && !seen.has(to)) { seen.set(to, f); todo.push(to); }
      }
    }
  }
  assert.deepEqual(bad, []);
});
