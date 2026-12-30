// TASKS.csv #6043 — in Arabic a drillhole is ثقب, plural ثقوب, everywhere; about 50 texts called it a well (بئر, آبار). A well stays one only where the English says well (a LAS file's).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
const AR = JSON.parse(readFileSync(new URL("../src/locales/ar.json", import.meta.url), "utf8"));
const WELL = /(?<!\p{L})[وفبكل]?(?:ال|لل)?(?:[آأا]?بئر|آبار|أبآر|ابار)/u;

test("no Arabic text calls a drillhole a well", () => {
  assert.deepEqual(Object.entries(AR).filter(([en, ar]) => WELL.test(ar.replace(/[\u064b-\u0652]/g, "")) && !/\bwells?\b/i.test(en)).map(([en]) => en.slice(0, 60)), []);
});
test("the app's menu, the site and the manual say it too", () => {
  const root = new URL("../", import.meta.url), pages = readdirSync(new URL("website/ar/", root), { recursive: true }).filter((f) => String(f).endsWith(".html")).map((f) => `website/ar/${String(f).replaceAll("\\", "/")}`);
  assert.ok(pages.length > 50);
  assert.deepEqual(["electron/main.js", ...pages].filter((f) => WELL.test(readFileSync(new URL(f, root), "utf8").replace(/[\u064b-\u0652]/g, ""))), []);
});
test("a collar is فوهة in them, not a ring or a well head", () => {
  assert.deepEqual(Object.entries(AR).filter(([, ar]) => /أطواق|رؤوس (?:الآبار|الثقوب)|رأس (?:البئر|الثقب)/.test(ar)).map(([en]) => en.slice(0, 60)), []);
});
