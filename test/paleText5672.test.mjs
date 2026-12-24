// TASKS.csv #5672 — --color-success-text and --color-danger-text are for words ON the dark green / dark red boxes (1.5:1 and 2.0:1 on the light panels).
// Words on a light surface take --color-success-fg / --color-danger-fg.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const read = (...p) => fs.readFileSync(path.join(SRC, ...p), "utf8");
const css = read("styles", "app.css"), theme = read("lib", "theme.js");
const token = (n) => css.match(new RegExp(`--color-${n}: (#[0-9a-f]{6});`, "i"))[1];
const lum = (h) => h.slice(1).match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test("#5672 green and red words reach 4.5:1 on every surface they sit on", () => {
  for (const fg of ["success-fg", "danger-fg"]) for (const bg of ["bg", "bg-subtle", "bg-subtlest", "hover-bg", "selected-bg", "warn-bg"]) assert.ok(contrast(token(fg), token(bg)) >= 4.5, `${fg} on ${bg}: ${contrast(token(fg), token(bg)).toFixed(2)}`);
  for (const k of ["success", "danger"]) assert.ok(contrast(token(`${k}-text`), token(`${k}-bg`)) >= 4.5, `${k}-text on its own dark box`);
  assert.ok(theme.includes(`successFg: "${token("success-fg")}"`) && theme.includes(`dangerFg: "${token("danger-fg")}"`), "theme.js mirrors app.css");
});

// the style object a pale colour is in must also set its dark box
const DARK = /--color-(success|danger)-bg\)|#12241a|#2a1a1a/;
const ON_A_DARK_PARENT = { "modules/ViewerModule.jsx": 1 }; // the X of the dark red error toast
test("#5672 the pale green and red are never words on a light surface", () => {
  const found = {}, hard = [];
  for (const f of fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => /\.jsx?$/.test(f) && !/theme\.js$/.test(f))) {
    const s = read(f), name = f.replaceAll("\\", "/");
    for (const m of s.matchAll(/var\(--color-(?:success|danger)-text\b/g)) {
      const from = Math.max(s.lastIndexOf("{{", m.index), m.index - 420), end = s.indexOf("}", m.index);
      if (!DARK.test(s.slice(from, end < 0 ? undefined : end))) found[name] = (found[name] || 0) + 1;
    }
    if (/#(8fd9ab|e0a0a0|7fd9c9|e08a8a)\b/i.test(s)) hard.push(name);
  }
  assert.deepEqual(found, ON_A_DARK_PARENT);
  assert.deepEqual(hard, [], "the same pale colours, typed in");
});
