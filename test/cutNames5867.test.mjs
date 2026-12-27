// TASKS.csv #5867 — in Arabic a long English name lost its start ("… axes (CGM 71)" for "Fold axes (CGM 71)"). One rule in app.css reaches every place that cuts a text with
// "…"; these tests keep a new place inside it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CUT_NAMES, staysRtl } from "../src/lib/ltrNumbers.js";

const css = fs.readFileSync("src/styles/app.css", "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith(".jsx") ? [path.join(d, e.name)] : []));
const lines = files("src").flatMap((f) => fs.readFileSync(f, "utf8").split(/\r?\n/).map((text, i) => ({ at: `${f}:${i + 1}`, text }))).filter((l) => /textOverflow: "ellipsis"/.test(l.text));

test("the rule: right to left, a cut text and an option take the direction of their first letter and stand on the right", () => {
  const list = CUT_NAMES.replace('[style*="ellipsis"], ', "");
  assert.ok(css.includes(`:is([style*="ellipsis"], ${list}):dir(rtl):not([data-stays-rtl]) { unicode-bidi: plaintext; }`), "app.css and ltrNumbers.js name the same places");
  assert.ok(css.includes(`:is([style*="ellipsis"]:not(button), ${list}):dir(rtl) { text-align: right; }`));
  assert.ok(css.includes("option:dir(rtl):not([data-stays-rtl]) { unicode-bidi: plaintext; }"));
  assert.ok(css.includes(":dir(rtl) > [data-middle-name]:dir(ltr) { justify-content: flex-end; }") && /dir="auto" data-middle-name=""/.test(fs.readFileSync("src/components/MiddleName.jsx", "utf8")));
  for (const m of css.matchAll(/([^{}]+)\{[^}]*unicode-bidi: plaintext/g)) assert.match(m[1], /:dir\(rtl\)/, "nothing changes left to right");
});

test("every class that cuts a text with an ellipsis is in the rule", () => {
  const own = [".ge-tab-label", ".sp-two > span" /* dir="auto" where they are used */, ".tl-source", ".tl-box select" /* lists: the option's direction */];
  const known = CUT_NAMES.split(", ").concat(own), missed = [];
  for (const m of css.matchAll(/([^{}]+)\{[^}]*text-overflow: ellipsis/g)) for (const one of m[1].split(",")) if (!known.some((k) => one.replace(/:not\([^)]*\)/g, "").trim().endsWith(k))) missed.push(one.trim());
  assert.deepEqual(missed, []);
});

test("a name is not cut inside a sentence", () => {
  assert.ok(lines.length > 90);
  assert.deepEqual(lines.filter((l) => /textOverflow: "ellipsis"[^<>]*>\{tr\("[^"]*\{(name|label|image|layer)\}/.test(l.text)).map((l) => l.at), [], "use NameInSentence.jsx");
});

test("an Arabic text that begins with a Latin word stays an Arabic text", () => {
  assert.equal(staysRtl("Pearson على قيم log10"), true);
  assert.equal(staysRtl("(2Ca+Na+K)/Al المولي"), true);
  assert.equal(staysRtl("Fold axes (CGM 71)"), false);
  assert.equal(staysRtl("طيات CGM 71"), false);
  assert.equal(staysRtl("طيات CGM 71", true), true); // in a <bdi>
  assert.equal(staysRtl("Fold axes", true), false);
  assert.equal(staysRtl("2024-11-03"), false);
});

test("NameInSentence: left to right the one text it was; right to left the name is cut by itself, between the words around it", async () => {
  const { buildSync } = await import("esbuild"), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  const code = buildSync({ entryPoints: ["src/components/NameInSentence.jsx"], bundle: true, write: false, format: "cjs", platform: "node", external: ["react"] }).outputFiles[0].text, mod = { exports: {} };
  new Function("module", "exports", "require", code)(mod, mod.exports, () => React);
  const { default: NameInSentence, NAME_HERE } = mod.exports, had = globalThis.document;
  const html = (dir, text) => { globalThis.document = { documentElement: { dir } }; try { return renderToStaticMarkup(React.createElement(NameInSentence, { text, name: "Fold axes (CGM 71)", title: "t" })); } finally { globalThis.document = had; } };
  assert.match(html("ltr", `Terrain: ${NAME_HERE}`), /^<span title="t" style="[^"]*text-overflow:ellipsis[^"]*">Terrain: Fold axes \(CGM 71\)<\/span>$/);
  const rtl = html("rtl", `الخط 1 على ${NAME_HERE} · 5 نقاط`);
  assert.match(rtl, /flex-shrink:0">الخط 1 على <\/span><span style="[^"]*text-overflow:ellipsis[^"]*">Fold axes \(CGM 71\)<\/span><span style="flex-shrink:0"> · 5 نقاط<\/span>/);
});
