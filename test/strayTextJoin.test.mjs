// A merge once left half of a code comment between two panes of Geophysics, where it was drawn as a line of text ("points above (and the terrain below); …").
// Every sentence the app draws goes through tr() or a text prop, so a sentence written straight between two tags is a leftover.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as espree from "espree";

const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith(".jsx") ? [path.join(d, e.name)] : []));
export function strayText(code) {
  const out = [], walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === "JSXText" && /^[a-z]+ [a-z(]+.* [a-z]+/.test(n.value.trim())) out.push(`${n.loc.start.line}: ${n.value.trim().slice(0, 80)}`);
    for (const k of Object.keys(n)) if (k !== "loc" && k !== "range") walk(n[k]);
  };
  walk(espree.parse(code, { ecmaVersion: "latest", sourceType: "module", ecmaFeatures: { jsx: true }, loc: true }));
  return out;
}

test("no part of a comment is drawn as text", () => {
  assert.equal(strayText("const a = <div><b/>\n points above (and the terrain below); results land here.\n</div>;").length, 1);
  assert.deepEqual(files("src").flatMap((f) => strayText(fs.readFileSync(f, "utf8")).map((t) => `${f}:${t}`)), []);
});
