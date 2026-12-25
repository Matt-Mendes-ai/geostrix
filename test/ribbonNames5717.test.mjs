// TASKS.csv #5661 / #5717 (Matt: "yes" to keeping the ribbon's names on narrow windows, the rest under More) — and no name is cut off in any of the
// five languages. A button held two lines and a widest size, so "Amostras de superfície" ran to a third line and "Georreferenciar" ended in "…". A long
// name is now broken once, at the space that makes its two lines most even, and the button is as wide as its longer line.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { labelLines } from "../src/lib/overflowFit.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("a long ribbon name takes two even lines, a short one or a single word one", () => {
  assert.deepEqual(labelLines("Assays"), ["Assays"]);
  assert.deepEqual(labelLines("Data table"), ["Data table"]);
  assert.deepEqual(labelLines("Georreferenciar"), ["Georreferenciar"]);
  assert.deepEqual(labelLines("Best intercepts"), ["Best", "intercepts"]);
  assert.deepEqual(labelLines("Amostras de superfície"), ["Amostras de", "superfície"]);
  assert.deepEqual(labelLines("IP / Resistivity"), ["IP /", "Resistivity"]);
});

test("the two lines are the name: nothing added or lost, in any language", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    for (const v of Object.values(JSON.parse(read(`../src/locales/${lang}.json`)))) {
      if (typeof v !== "string") continue;
      const lines = labelLines(v);
      assert.ok(lines.length <= 2, v);
      assert.equal(lines.join(" "), v);
    }
  }
});

test("no widest size on a ribbon button, and the More menu shows each name on one line", () => {
  const css = read("../src/styles/app.css");
  for (const rule of css.match(/^\.ge-ribbon[^{\n]*\.ge-ribbon-btn[^{\n]*\{[^}]*\}|^\.ge-ribbon-btn \{[^}]*\}/gm)) assert.ok(!/max-width: (?!none)/.test(rule), rule);
  assert.match(css, /^\.ge-ribbon-label \{[^}]*white-space: nowrap[^}]*\}/m);
  assert.ok(!/^\.ge-ribbon-label \{[^}]*ellipsis/m.test(css));
  assert.match(css, /^\.ge-ribbon-menu \.ge-ribbon-label br \{ display: none; \}/m);
});

test("every ribbon name on screen is broken the same way", () => {
  for (const f of ["../src/components/Ribbon.jsx", "../src/modules/viewer/ViewerParts.jsx"]) {
    for (const m of read(f).matchAll(/<span className="ge-ribbon-label">(.*?)<\/span>/g)) assert.match(m[1], /^\{ribbonWords\(/, m[0]);
  }
});

test("a heading an icon-only group would cut takes a second line, and the band stays its height", () => {
  const r = read("../src/components/Ribbon.jsx");
  assert.match(r, /g\.removeAttribute\("data-two"\); g\.querySelector\(":scope > \.ge-ribbon-caption"\)\?\.style\.removeProperty\("min-width"\); clearOverflow\(/);
  assert.match(r, /if \(c && c\.scrollHeight > c\.clientHeight \+ 1\) g\.setAttribute\("data-two", ""\);/);
  const css = read("../src/styles/app.css");
  assert.match(css, /^\.ge-ribbon-group\[data-compact\]\[data-two\] \.ge-ribbon-caption \{ height: [\d.]+em; line-height: 1\.15; \}/m);
  assert.match(css, /^\.ge-ribbon-group\[data-compact\]\[data-two\] \.ge-ribbon-btn \{ height: calc\(54px \+ 3 \* var\(--text-bump\) - [\d.]+em\); \}/m);
});

test("#5717 compacting gives names back where there is room, and a cut heading is widened only when it then fits", () => {
  const r = read("../src/components/Ribbon.jsx");
  assert.match(r, /if \(!g\.hasAttribute\("data-compact"\)\) continue;\n\s*g\.removeAttribute\("data-compact"\);\n\s*if \(el\.scrollWidth > el\.clientWidth \+ 1\) g\.setAttribute\("data-compact", ""\);/);
  assert.match(r, /for \(let w = c\.clientWidth \+ 4; cut\(\) && !over\(\) && w <= 120; w \+= 4\) c\.style\.minWidth = `\$\{w\}px`;\n\s*if \(cut\(\) \|\| over\(\)\) c\.style\.minWidth = "";/);
});
