// TASKS.csv #5374 — what is changed while a click tool is on counts for the next click. A Buffer typed during Draw section was ignored: onSectionClick
// is memoised and called the launchSection of the render the tool went on in, with that render's buffer, layers and visibility. React's own
// dependency rule (off for the whole app: many deliberate omissions) is run here on the handlers of the 3D view's click.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Linter } from "eslint";
import reactHooks from "eslint-plugin-react-hooks";

const src = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const lines = src.split("\n");
const click = lines.find((l) => l.includes('aria-label={tr("3D view")}'));
const handlers = [...click.matchAll(/\b(on[A-Z]\w*Click)\(e\)/g)].map((m) => m[1]);

// the lines of `const name = useCallback(…, [deps]);`
function span(name) {
  const from = lines.findIndex((l) => l.startsWith(`  const ${name} = useCallback(`));
  const to = lines.findIndex((l, i) => i > from && /^ {2}\}, \[.*\]\);/.test(l));
  return from < 0 || to < 0 ? null : [from + 1, to + 1];
}

const config = [{
  files: ["**/*.jsx"],
  languageOptions: { ecmaVersion: "latest", sourceType: "module", parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { "react-hooks": reactHooks },
  rules: { "react-hooks/exhaustive-deps": "error" },
}];

test("no click tool of the 3D view keeps a value from when it went on", () => {
  assert.ok(handlers.length >= 6, `the view's click calls ${handlers.join(", ")}`);
  const messages = new Linter().verify(src, config, { filename: "ViewerModule.jsx" });
  assert.deepEqual(messages.filter((m) => m.fatal), []);
  const stale = [];
  for (const name of handlers) {
    const s = span(name);
    assert.ok(s, `${name} is a useCallback`);
    for (const m of messages) {
      if (m.ruleId !== "react-hooks/exhaustive-deps" || m.line < s[0] || m.line > s[1] || !/missing dependenc/.test(m.message)) continue;
      // a ref and a state setter are the same object on every render
      for (const [, value] of m.message.matchAll(/'([^']+)'/g)) if (!/Ref$|^set[A-Z]/.test(value)) stale.push(`${name}: ${value}`);
    }
  }
  assert.deepEqual(stale, []);
});

test("a drawn section is made by the launcher of the latest render, and the first click stays", () => {
  const [from, to] = span("onSectionClick"), body = lines.slice(from - 1, to).join("\n");
  assert.match(body, /launchSectionRef\.current\(\)/);
  assert.match(src, /\n  launchSectionRef\.current = launchSection;/, "set on every render");
  // the handler is not made again when the buffer changes: the first point waits in a ref
  assert.doesNotMatch(lines[to - 1], /sectionCorridor/);
  assert.match(body, /sectionPts\.current\.push\(world\)/);
});
