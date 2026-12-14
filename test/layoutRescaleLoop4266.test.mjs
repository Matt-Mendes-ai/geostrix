// TASKS.csv #4266 (Kendal review) — changing a fitted viewport's 'Scale 1 :' crashed the whole window (React #185, maximum update depth), and 'Try to
// continue' then showed an empty project. The loop: a function update of the pages still queued behind a lower-priority one is run again on every
// render of the store, so each render held a new pages array; the undo watcher (a layout effect on the pages) set the tab dirty each time, and React
// cannot drop a same-value set while another update is pending. Reproduced live on a copy of the review's own project (5 of 6 tries) and gone after
// the guard (6 of 6). Synthetic and source checks here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { settleRefreshing } from "../src/lib/projectFields.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#4266 the undo watcher sets the tab dirty only when it is not already: no synchronous render of its own once dirty", () => {
  const s = read("../src/lib/store.jsx");
  assert.match(s, /const markTabDirty = \(\) => \{ noteEdit\(\); if \(!activeTabDirty\) setActiveTabDirty\(true\); \};[^\r\n]*\r?\n  useLayoutEffect\(\(\) => \{/);
  const watcher = s.slice(s.indexOf("const markTabDirty = () =>"), s.indexOf("}, [...UNDO_KEYS.map((k) => live[k]), surfaceIds]);"));
  assert.ok(watcher.length > 500, "the watcher follows the helper");
  assert.equal((watcher.match(/setActiveTabDirty\(true\)/g) || []).length, 1, "only inside markTabDirty");
  assert.equal((watcher.match(/markTabDirty\(\)/g) || []).length, 3, "the undo-applying, quiet-refresh and real-change paths");
});

test("#4266 after a crash: the main window offers Reload only (its autosave), and a crash inside the app keeps the store", () => {
  const b = read("../src/components/ErrorBoundary.jsx");
  assert.match(b, /\{!this\.props\.reloadOnly && <button/);
  assert.match(b, /this\.props\.reloadOnly \? tr\("Reload the app to restore your work from its autosave \(at most a minute old\)\."\)/);
  assert.match(b, /this\.props\.scope === "modal" \|\| this\.props\.scope === "module" \|\| this\.props\.scope === "app"/);
  const m = read("../src/main.jsx");
  assert.match(m, /<ErrorBoundary reloadOnly>\s*<StoreProvider>/);
  assert.match(m, /<LanguageKeyed><AppBoundary><App \/><\/AppBoundary><\/LanguageKeyed>/);
  assert.match(m, /return <ErrorBoundary scope="app" onSave=\{store\?\.saveProject\}>\{children\}<\/ErrorBoundary>;/);
  // the section window keeps both buttons: its boundary is not reloadOnly
  assert.match(m, /root\.render\(\r?\n\s*<ErrorBoundary>\r?\n\s*<Suspense fallback=\{null\}><SectionTabs \/><\/Suspense>/);
});

test("#4266 a frame saved mid-capture (an autosave taken at the crash) opens ready, not 'Rendering…' for good", () => {
  const vp = { id: "viewport_1", type: "viewport", refreshing: true, fixedScale: 10000 };
  const still = { id: "title", type: "title" };
  const pages = [{ id: "p1", elements: [still, vp] }, { id: "p2", elements: [still] }];
  const out = settleRefreshing(pages);
  assert.equal(out[0].elements[1].refreshing, false);
  assert.equal(out[0].elements[1].fixedScale, 10000);
  assert.equal(out[0].elements[0], still);
  assert.equal(out[1], pages[1], "a page with nothing being drawn is the same object");
  assert.equal(settleRefreshing(null), null);
  assert.match(read("../src/lib/projectFields.js"), /load: \(data\) => \{ const pages = settleRefreshing\(expandLayoutImages\(data\.layoutPages\)\);/);
});
