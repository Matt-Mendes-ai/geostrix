// TASKS.csv #5657 - #5660 — the ribbon's More menu from the keyboard, one menu at a time, switches said as switches, and a grey Drill plan says why.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const ribbon = read("components/Ribbon.jsx"), menu = read("components/RibbonMenu.jsx");

test("#5657: the More menu is the shared keyboard menu, and each More says its group", () => {
  assert.match(ribbon, /import RibbonMenu from "\.\/RibbonMenu\.jsx";/);
  assert.match(ribbon, /title=\{`\$\{t\("More"\)\}: \$\{t\(label\)\}`\}/);
  assert.match(menu, /querySelectorAll\("\.ge-ribbon-btn"\)\.forEach/);
  assert.match(menu, /"menuitemcheckbox" : "menuitem"/);
  assert.match(menu, /else if \(i < 0 && e\.target !== ref\.current\) return;/);
});

test("#5658: a click anywhere but this menu and its own More closes it", () => {
  assert.match(ribbon, /!e\.target\.closest\?\.\("\.ge-ribbon-menu"\) && !menu\.btn\.contains\(e\.target\)/);
});

test("#5659: aria-pressed comes from `active` alone, so a command has none and a switch says false", () => {
  assert.match(ribbon, /aria-pressed=\{expanded === undefined \? active : undefined/);
  assert.ok(!/active = false/.test(ribbon));
  assert.ok(!read("modules/MapsModule.jsx").includes("active={false}"));
});

test("#5660: Drill plan says why it is grey", () => {
  assert.match(read("modules/LayoutModule.jsx"), /label="Drill plan"[^\n]*disabledReason="Import collars or plan a hole first"/);
});
