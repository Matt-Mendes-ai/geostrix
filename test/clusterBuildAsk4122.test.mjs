// TASKS.csv #4122 (#4107 sweep) — Strat. stack and Implicit surface said 'N clusters of holes ...: model one at a time', and Build then modelled
// every cluster together, unasked. With more than one cluster in the model area, Build now stops once and asks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("Build in the Stack and Implicit panes goes through the cluster guard", () => {
  assert.match(src("modules/viewer/panes/StackPane.jsx"), /onClick: clusterGuard\(\(\) => runStackModel\(stackUnits, \{ method: stackMethod \}\)\)/);
  assert.match(src("modules/viewer/panes/ImplicitPane.jsx"), /onClick: clusterGuard\(\(\) => runImplicitModel\(implicitTarget\)\)/);
  const m = src("modules/viewer/ModellingPanes.jsx");
  assert.match(m, /<ImplicitPane \{\.\.\.\{ clusterGuard, clusterNote,/);
  assert.match(m, /<StackPane \{\.\.\.\{ addAllC, addAllOpen, addAllStart, addStackUnit, clusterGuard, clusterNote,/);
});

test("the guard: one cluster (or the answer already given for these clusters) runs at once; otherwise it asks", () => {
  const m = src("modules/viewer/ModellingPanes.jsx");
  assert.match(m, /const clusterSig = areaClusters && areaClusters\.clusters\.length > 1 \? areaClusters\.clusters\.map\(\(c\) => c\.ids\[0\]\)\.join\("\|"\) : "";/);
  assert.match(m, /if \(!clusterSig \|\| clustersAccepted\.current === clusterSig\) \{ run\(\); return; \}\n\s+setClusterAsk\(\(\) => run\);/);
  // the question opens the cluster note; 'All together' runs and is remembered; a cluster picked clears the question (Build again)
  assert.match(m, /open=\{!!clusterAsk\}/);
  assert.match(m, /clusterAsk \? tr\("Build across \{k\} clusters, over \{g\} m apart\?", \{ k, g \}\)/);
  assert.match(m, /onClick=\{\(\) => \{ clustersAccepted\.current = clusterSig; const run = clusterAsk; setClusterAsk\(null\); run\(\); \}\}/);
  assert.match(m, /setHoleFilter\?\.\(""\); setClusterAsk\(null\); \}\}/);
  assert.match(m, /useEffect\(\(\) => \{ setClusterAsk\(null\); \}, \[toolPane, clusterSig\]\);/);
});

test("the guard's decision, as a function of the clusters and the answer", () => {
  // the same rule as clusterGuard, on plain values
  const decide = (clusters, accepted) => { const sig = clusters.length > 1 ? clusters.map((c) => c.ids[0]).join("|") : ""; return !sig || accepted === sig ? "run" : "ask"; };
  const two = [{ ids: ["DH-23-001"] }, { ids: ["DH-23-040"] }];
  assert.equal(decide([{ ids: ["DH-23-001"] }], ""), "run");
  assert.equal(decide(two, ""), "ask");
  assert.equal(decide(two, "DH-23-001|DH-23-040"), "run");
  assert.equal(decide([...two, { ids: ["DH-23-090"] }], "DH-23-001|DH-23-040"), "ask"); // other clusters: asked again
});
