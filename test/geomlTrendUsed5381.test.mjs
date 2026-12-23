// TASKS.csv #5381 (Matt, 2026-12-23: option B) — with a structural trend geoML goes on adjusting the ratios in training (the grades are as they were); the result says
// which it used when they are clearly not those asked for. Made-up numbers. That the add-on's figures are the model's own: addons/geoml/tests/test_trend_ratios.py.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { trendUsed as words, TREND_FACTOR } from "../src/lib/geomlRange.js";

// no-break spaces keep a ratio in one piece at a line end
const trendUsed = (r) => { const u = words(r); if (!u) return u; assert.ok(!/ /.test(u.used + u.asked)); return { used: u.used.replace(/\u00a0/g, " "), asked: u.asked.replace(/\u00a0/g, " ") }; };
const ratios = (in_use, asked = [1, 0.5, 0.1]) => ({ start: 150, trained: 300, trend_ratios: { asked, in_use } });

test("#5381 the ratios used and asked, when one is off by the limit or more, either way", () => {
  assert.equal(TREND_FACTOR, 1.5);
  assert.deepEqual(trendUsed(ratios([1, 0.21, 0.1])), { used: "1 : 0.21 : 0.10", asked: "1 : 0.50 : 0.10" });
  assert.deepEqual(trendUsed(ratios([1, 0.5, 0.151])), { used: "1 : 0.50 : 0.15", asked: "1 : 0.50 : 0.10" });
  assert.deepEqual(trendUsed(ratios([1, 0.8, 0.1])), { used: "1 : 0.80 : 0.10", asked: "1 : 0.50 : 0.10" });
  assert.deepEqual(trendUsed(ratios([1, 1.02, 0.046], [1, 1, 0.0125])), { used: "1 : 1.02 : 0.046", asked: "1 : 1.00 : 0.013" }, "a small ratio keeps two figures");
});

test("#5381 silent when they are near, without a trend, for a fold-following model and with an older add-on", () => {
  for (const near of [[1, 0.5, 0.1], [1, 0.36, 0.1], [1, 0.7, 0.14]]) assert.equal(trendUsed(ratios(near)), null, near.join());
  for (const r of [undefined, null, {}, { start: 150, trained: 322.4, mid_fct: 0.5, min_fct: 0.2 }, { trend_ratios: null }, ratios(null), ratios([1, 0.2]), ratios([1, NaN, 0.1]), ratios([1, 0, 0.1])]) assert.equal(trendUsed(r), null);
});

test("#5381 the line is in the Result block of a unit and of a grade, in every language", () => {
  const p = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.equal(p.split("trendLine(R, res.range);").length, 3);
  const key = "Trend used: {used} (asked {asked})";
  assert.ok(p.includes(`tr("${key}"`));
  for (const l of ["es", "pt", "fr", "ar"]) { const s = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))[key]; assert.ok(s?.includes("{used}") && s.includes("{asked}"), l); }
  // 1 : 0.21 : 0.10 would read from the right in Arabic: each group is kept left to right
  const ar = JSON.parse(fs.readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8"))[key];
  assert.ok(ar.includes("\u2066{used}\u2069") && ar.includes("\u2066{asked}\u2069"));
});
