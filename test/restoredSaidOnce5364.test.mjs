// TASKS.csv #5364 — the 3D View rebuilds a project's surfaces every time its tab comes forward, and said "Restored 1 generated surface …" each time, under the
// line the tab already had. It is said once per project tab; the surfaces are still rebuilt on every load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");

test("the restore message is said once per project tab, and the rebuild itself is not skipped", () => {
  assert.match(src, /if \(restored\.length && !restoredSaid\.current\.has\(store\.activeTabId\)\) \{\s*restoredSaid\.current\.add\(store\.activeTabId\);\s*setNotices\(/);
  assert.match(src, /const restoredSaid = useRef\(new Set\(\)\)/);
  const effect = src.slice(src.indexOf("if (surfaceHydrationRef.current.seq === viewerUiStateSeq) return;"));
  assert.ok(effect.indexOf("setImplicitSurfaces(restored);") < effect.indexOf("restoredSaid.current.has"), "the surfaces are set before the once-only check");
});
