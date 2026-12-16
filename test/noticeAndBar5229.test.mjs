// TASKS.csv #5229 — the failed-save notice names files, not whole folder chains; the section bar survives a language change (the app remounts)
// and shows only while the open project holds that section's picture.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shortPaths } from "../src/lib/shortPaths.js";

const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#5229 paths in a system message are cut to their file names, spaces and accents included", () => {
  const m = "EPERM: operation not permitted, copyfile 'C:\\Users\\a b\\Área de Trabalho\\x\\plan.pdf.12.34.1.tmp' -> 'C:\\Users\\a b\\x\\plan.pdf' — the complete copy was kept at C:\\Users\\a b\\x\\plan.pdf.12.34.1.tmp";
  assert.equal(shortPaths(m), "EPERM: operation not permitted, copyfile 'plan.pdf.12.34.1.tmp' -> 'plan.pdf' — the complete copy was kept at plan.pdf.12.34.1.tmp");
  assert.equal(shortPaths("EACCES: open '\\\\server\\share\\dir\\a.csv'"), "EACCES: open 'a.csv'");
  assert.equal(shortPaths("disk full"), "disk full");
});

test("#5229 the notice uses it, keeps the whole message in its tooltip and wraps long names", () => {
  const src = rd("src/components/ExportToast.jsx");
  assert.match(src, /error: shortPaths\(x\.error\)/);
  assert.match(src, /title=\{x\.error \|\| undefined\}/);
  assert.match(src, /overflowWrap: "anywhere"/);
});

test("#5229 the section bar is kept outside the module and shows only where its picture is", () => {
  const src = rd("src/modules/LayoutModule.jsx");
  assert.match(src, /^let keptLanded = null;/m);
  assert.match(src, /useState\(keptLanded\)/);
  assert.match(src, /\{landedHere && \(/);
  assert.match(src, /e\.sectionTabId === landed\.id/);
});
