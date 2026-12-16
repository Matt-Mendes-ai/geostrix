// TASKS.csv #5212 (usability pilot, PR3 Finish and share) — Layout says which page a section snapshot landed on and offers the way back
// to that section and the PDF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { landedSection } from "../src/lib/sectionGuide.js";

const rd = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#5212 the page a section picture landed on: cross-sections only, never a strip log or a plain snapshot", () => {
  const sec = { type: "image", sectionTabId: "s1" };
  assert.deepEqual(landedSection([{ type: "image" }, sec], "Page 2"), { id: "s1", page: "Page 2" });
  assert.equal(landedSection([{ type: "image", sectionTabId: "h1", depthHeightAtCaptureM: 120 }], "Page 1"), null);
  assert.equal(landedSection([{ type: "image" }], "Page 1"), null);
});

test("#5212 Back to section only brings the open section forward: it never reopens or re-sends it", () => {
  const main = rd("electron/main.js"), preload = rd("electron/preload.js"), tabs = rd("src/components/SectionTabs.jsx");
  assert.match(main, /ipcMain\.handle\("show-section", [\s\S]{0,300}?webContents\.send\("section-show", id\)/);
  assert.ok(preload.includes('"show-section"') && preload.includes('"section-show"'));
  assert.ok(tabs.includes("onSectionShow("));
});

test("#5212 Layout's bar exports through the existing PDF route", () => {
  const layout = rd("src/modules/LayoutModule.jsx");
  assert.ok(layout.includes("data-section-landed"));
  assert.match(layout, /data-section-landed[\s\S]{0,900}?requestLayoutPrint\(\)/);
});

test("#5227 the bar belongs to its project tab: switching tabs clears it", () => {
  const src = rd("src/modules/LayoutModule.jsx");
  assert.match(src, /landedTabRef\.current === activeTabId\) return;\s*landedTabRef\.current = activeTabId;\s*setLanded\(null\);\s*\}, \[activeTabId\]\)/);
});
