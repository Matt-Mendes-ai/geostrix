// TASKS.csv #5779 (group 18) — Layout's side panel: which tab opens when, and placeholders written at the cursor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nextTab, tabBeside, insertFill, PANEL_TABS, TEXT_FILLS, MORE_FILLS } from "../src/lib/layoutPanel.js";

test("an element opens Element, the empty page opens Page, whatever was open", () => {
  for (const tab of PANEL_TABS) {
    assert.equal(nextTab(tab, "select"), "element");
    assert.equal(nextTab(tab, "empty"), "page");
    assert.equal(nextTab(tab, "templates"), "templates");
    for (const to of PANEL_TABS) assert.equal(nextTab(tab, to), to, "a click on a tab");
  }
});

test("the arrow keys go round the three tabs, mirrored on a right-to-left page", () => {
  assert.deepEqual([tabBeside("element", "ArrowRight"), tabBeside("element", "ArrowLeft"), tabBeside("element", "ArrowRight", true)], ["page", "templates", "templates"]);
  assert.equal(tabBeside("page", "Enter"), null);
});

test("a removed element or another page leaves Element, and only Element; a template used goes to Page", () => {
  assert.equal(nextTab("element", "gone"), "page");
  assert.equal(nextTab("templates", "gone"), "templates");
  assert.equal(nextTab("page", "gone"), "page");
  assert.equal(nextTab("templates", "used"), "page");
  assert.equal(nextTab("page", "something else"), "page");
});

test("a placeholder goes in at the cursor, over what is marked, or at the end", () => {
  assert.deepEqual(insertFill("Plan, , rev 2", "date", 6), { text: "Plan, {date}, rev 2", caret: 12 });
  assert.deepEqual(insertFill("Plan 2024", "date", 5, 9), { text: "Plan {date}", caret: 11 });
  assert.deepEqual(insertFill("Plan ", "page"), { text: "Plan {page}", caret: 11 });
  assert.deepEqual(insertFill("", "crs", 0), { text: "{crs}", caret: 5 });
  assert.deepEqual(insertFill(undefined, "crs"), { text: "{crs}", caret: 5 });
  assert.deepEqual(insertFill("ab", "crs", 99, 1), { text: "ab{crs}", caret: 7 }, "a cursor from a longer text");
});

test("the buttons and the three dots together are every placeholder the page fills", () => {
  const m = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  const filled = m.match(/^const PLACEHOLDER = \/\\\{\(([a-z|]+)\)/m)[1].split("|");
  const written = ["plannotes", "sectionfacts", "sectionlook", "sectionnotes", "sheetdate"]; // the sheet frames write these themselves (#5705)
  assert.deepEqual([...TEXT_FILLS, ...MORE_FILLS].sort(), filled.filter((k) => !written.includes(k)).sort());
});

test("#5779 the icons that came with Layout's panel are not loaded at startup, and none of them is a startup icon", () => {
  const rule = new RegExp(readFileSync("vite.config.js", "utf8").match(/if \(\/(lucide-react.*?)\/\.test\(id\)\) return "layout-icons"/)[1]);
  const late = (n) => rule.test("node_modules/lucide-react/dist/esm/icons/" + n.replace(/(?!^)[A-Z]/g, (c) => "-" + c).toLowerCase() + ".js");
  const startup = new Set([...readFileSync("src/components/icons.js", "utf8").matchAll(/\bL\.(\w+)/g)].map((m) => m[1]));
  const direct = (f) => [...readFileSync(f, "utf8").matchAll(/import\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/g)].flatMap((m) => m[1].split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean));
  const panel = direct("src/components/layoutPanelParts.jsx");
  assert.ok(panel.length > 8);
  assert.deepEqual(panel.filter((n) => !startup.has(n) && !late(n)), [], "add it to vite.config.js");
  assert.deepEqual([...startup].filter(late), [], "a startup icon on the list brings the whole file into startup");
});
