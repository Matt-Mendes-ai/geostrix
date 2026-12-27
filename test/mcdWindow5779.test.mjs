// TASKS.csv #5779 (group 15) — the multivariate anomaly score on one screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5779 Anomaly score: a choice changed after a run leaves nothing to write, and a run for the old choices is dropped", () => {
  const s = read("McdAnomalyPanel");
  assert.match(s, /res = !busy && last && last\.pool === pool && last\.symbols\.join\("\\n"\) === chosen\.join\("\\n"\) \? last\.r : null;/);
  assert.match(s, /const reset = \(\) => \{ job\.current\?\.cancel\(\); job\.current = null; setBusy\(false\); setErr\(null\); \};/);
  assert.match(s, /if \(!res \|\| !validName\) return;/);
  assert.ok(s.includes('label: tr("Write the score"), onClick: write, disabled: !res || !validName') && s.includes("opacity: res ? 1 : 0.45"));
  assert.equal(s.split("reset(); }}").length - 1, 3, "the samples, the sample type and each element");
});

test("#5779 Anomaly score: the figures come first, then the line that explains them, then the table, as drawn", () => {
  const s = read("McdAnomalyPanel"), at = ["<div style={chips}>", "With no anomalies, about 2.5 % lie above the line.", "{top.length > 0 && <table"].map((x) => s.indexOf(x));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], at.join(", "));
  assert.equal(s.split("opacity: res ? 1 : 0.45").length - 1, 2, "figures and table are dimmed, the line that says why is not");
});
