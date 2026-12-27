// TASKS.csv #5779 (group 15) — Public geochemistry on one screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5779 Public geochemistry: one screen; what is sent stays in view; a survey that is only a link says so; a late list is not another survey's", () => {
  const s = read("PublicGeochemModal");
  assert.ok(s.includes(`tr("Only the area is sent, never your project's data.")`));
  assert.ok(s.includes('{!e.downloadable && <span style={{ ...small, marginInlineStart: 6 }}>{tr("link to the agency")}</span>}') && !s.includes("download by area"));
  assert.match(s, /const mine = \(x\) => \(x && x\.of\.entry === entry && x\.of\.area === area \? x : null\), ngsa = mine\(ngsaFound\), cdogs = mine\(cdogsFound\);/);
  assert.equal(s.split("of: { entry, area } });").length - 1, 2);
  assert.ok(s.includes('if (ev.key === "Enter") choose(e);'), "Enter chooses as a click does: the last survey's lists go");
});
