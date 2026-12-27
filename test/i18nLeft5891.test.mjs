// TASKS.csv #5891 — English left in a translated window. i18n786 finds a tr("…") whose key is missing; these find the text that never got that far:
// a ribbon text (RibbonButton translates it, so the code shows no tr) with no translation, a list drawn by its label with a row missing, and a
// plain English word in one branch of a choice whose other branch is translated ("yes" beside tr("no …"), as Compare model versions had it).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { TARGET_SCHEMAS } from "../src/lib/layersImport.js";
import { LAYER_META, PALETTES, paletteShortName } from "../src/lib/layers.js";
import { SHAPES } from "../src/lib/layerStyle.js";
import { numericSourceChoices, sourceLabel } from "../src/lib/numericSources.js";
import { diffParams } from "../src/lib/surfaceVersions.js";
import { t, useDictionary } from "../src/lib/i18n.js";

const { parse } = createRequire(import.meta.url)("@babel/parser");
const DICTS = ["es", "pt", "fr", "ar"].map((c) => [c, JSON.parse(fs.readFileSync(new URL(`../src/locales/${c}.json`, import.meta.url), "utf8"))]);
const ROOT = new URL("../src/", import.meta.url);
const files = (d) => fs.readdirSync(new URL(d, ROOT), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (["locales", "help"].includes(e.name) ? [] : files(`${d}${e.name}/`)) : /\.jsx?$/.test(e.name) ? [`${d}${e.name}`] : []));
const cache = new Map();
const ast = (f) => cache.get(f) || cache.set(f, parse(fs.readFileSync(new URL(f, ROOT), "utf8"), { sourceType: "module", plugins: ["jsx"] }).program).get(f);
const walk = (n, fn, up = null) => { if (!n || typeof n.type !== "string") return; fn(n, up); for (const k in n) if (k !== "loc" && !/Comments$/.test(k)) { const v = n[k]; if (Array.isArray(v)) v.forEach((c) => c && walk(c, fn, n)); else if (v && typeof v.type === "string") walk(v, fn, n); } };
const untranslated = (texts) => texts.flatMap(([where, k]) => DICTS.filter(([, d]) => !d[k]).map(([c]) => `${c}: ${k} (${where})`));

test("every title, label and reason of a ribbon button is translated", () => {
  const seen = [];
  const texts = (x) => (!x ? [] : x.type === "StringLiteral" ? [x.value] : x.type === "JSXExpressionContainer" ? texts(x.expression) : x.type === "ConditionalExpression" ? [...texts(x.consequent), ...texts(x.alternate)]
    : x.type === "LogicalExpression" ? texts(x.right) : x.type === "TemplateLiteral" ? [x.quasis.map((q) => q.value.cooked).join("{}")] : []);
  for (const f of files("").filter((x) => x.endsWith(".jsx"))) walk(ast(f), (n) => {
    if (n.type !== "JSXOpeningElement" || !/^Ribbon|^TaskPaneHeader$/.test(n.name.name || "")) return;
    for (const a of n.attributes) if (["title", "label", "disabledReason", "ariaLabel"].includes(a.name?.name)) for (const s of texts(a.value)) if (/[A-Za-z]{2}/.test(s)) seen.push([`${path.basename(f)}:${n.loc.start.line}`, s]);
  });
  assert.ok(seen.length > 150, `the scan reads the ribbons (${seen.length})`);
  assert.deepEqual(untranslated(seen), []);
});

// a list in a component file: the strings under the named properties (all: every string of it) of `const NAME = …`
const listOf = (f, name, props) => {
  const out = [];
  walk(ast(f), (n) => { if (n.type === "VariableDeclarator" && n.id.name === name) walk(n.init, (m, up) => { if (m.type === "StringLiteral" && (!props || (up?.type === "ObjectProperty" && up.value === m && props.includes(up.key.name)))) out.push([`${name}, ${path.basename(f)}`, m.value]); }); });
  assert.ok(out.length > 2, `${name} is in ${f}`);
  return out;
};
test("every row of the lists drawn by their label is translated", () => {
  const chord = (s) => /^(Ctrl|Shift)[/+\w=. -]*$|^F\d+$/.test(s) && !/\bor\b/.test(s), id = (s) => /^[a-z]+$/.test(s);
  assert.deepEqual(untranslated([
    ...listOf("modules/ViewerModule.jsx", "RELATION_TYPES", ["label"]), ...listOf("modules/viewer/ModelCardParts.jsx", "SURFACE_TYPES", ["label"]),
    ...listOf("components/ShortcutsModal.jsx", "SHORTCUT_GROUPS").filter(([, s]) => !chord(s) && !id(s)), ...listOf("components/ShortcutsModal.jsx", "PY_STATUS_TEXT"),
    ...listOf("components/SurfaceImportModal.jsx", "SURFACE_MEDIA"),
    ...Object.values(LAYER_META).map((m) => ["LAYER_META", m.label]), ...Object.values(PALETTES).map((p) => ["PALETTES", p.label]), ...Object.values(SHAPES).flat().map((s) => ["SHAPES", s.label]),
    ...Object.values(TARGET_SCHEMAS).flatMap((s) => [s.label, ...s.fields.map((f) => f.label)]).map((l) => ["TARGET_SCHEMAS", l]),
  ]), []);
});

test("no plain English word in one branch of a choice whose other branch is translated", () => {
  const isTr = (n) => n?.type === "CallExpression" && ["tr", "t", "tx"].includes(n.callee.name);
  const words = (n) => (n?.type === "StringLiteral" ? n.value : n?.type === "TemplateLiteral" ? n.quasis.map((q) => q.value.cooked).join(" ") : "");
  const left = [], ribbon = new Set(); // a ribbon button translates its own texts (the first test)
  for (const f of files("").filter((x) => x.endsWith(".jsx"))) walk(ast(f), (n) => {
    if (n.type === "JSXOpeningElement" && /^Ribbon/.test(n.name.name || "")) for (const a of n.attributes) if (["title", "label"].includes(a.name?.name)) walk(a, (m) => ribbon.add(m));
    if (n.type !== "ConditionalExpression" || ribbon.has(n)) return;
    for (const [a, b] of [[n.consequent, n.alternate], [n.alternate, n.consequent]]) if (isTr(a)) { const w = words(b); if (/(^|[\s(])[A-Za-z]?[a-z]{2,}\b/.test(w)) left.push(`${f}:${b.loc.start.line} ${w}`); }
  });
  assert.deepEqual(left, []);
});

test("a yes / no setting and a palette's short name are in the window's language", () => {
  const es = DICTS[0][1];
  useDictionary("es", es);
  try {
    assert.equal(t("yes"), "sí");
    assert.equal(paletteShortName("grayscale"), es["Greyscale — radiometrics / amplitude data"].split(" — ")[0]);
    for (const [c, d] of DICTS) for (const p of Object.values(PALETTES)) assert.ok(d[p.label].split(" — ")[0].split(" (")[0].length <= 30, `${c}: the select's name of ${p.label}`);
    const rows = diffParams({ closed: true }, { closed: false });
    assert.match(JSON.stringify(rows), /sí/);
  } finally { useDictionary("en", null); }
});

test("a log's name in a list is in the window's language; what is saved with a model is not", () => {
  const rows = [1, 2, 3].map((v) => ({ hole_id: "A", from: v, to: v + 1, value: 2.7 }));
  const [s] = numericSourceChoices({ layers: { sg: rows }, logValidRange: { sg: { range: [1, 6], despikeM: 2 } } });
  assert.equal(sourceLabel(s), "Specific gravity (range 1–6, despiked 2 m)");
  useDictionary("es", DICTS[0][1]);
  try {
    assert.equal(sourceLabel(s), "Peso específico (rango 1–6, sin picos 2 m)");
    assert.deepEqual([s.symbol, s.label], ["Specific gravity", "Specific gravity (range 1–6, despiked 2 m)"]);
    assert.equal(sourceLabel({ layerId: "c1", symbol: "Recovery", label: "Recovery" }), "Recovery", "a layer the user named keeps its name");
  } finally { useDictionary("en", null); }
});
