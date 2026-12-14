// TASKS.csv #4627 (audit of 5dd0fc2) — Geochemical domains: with identical compositions k-means kept empty clusters (D2: n 0)
// and said nothing. There are now no more clusters than different compositions (none is invented), and the panel says when
// fewer domains than asked were found. A cluster emptied on the way takes the farthest different row.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { geochemDomains, kmeans, writeDomains, DOMAIN_ATTR } from "../src/lib/geochemDomains.js";

const units = { Cu: "ppm", Zn: "ppm", Ni: "ppm" }, els = ["Cu", "Zn", "Ni"];
const S = (values) => values.map(([Cu, Zn, Ni], i) => ({ sample_id: `C${i}`, medium: "soil", values: { Cu, Zn, Ni } }));
const sizes = (r) => r.clusters.map((c) => c.n);

test("#4627 six identical samples, k = 3: one domain, not three with two empty", () => {
  const set = S(Array(6).fill([10, 20, 30])), r = geochemDomains(set, els, units, { k: 3 });
  assert.deepEqual(sizes(r), [6]);
  assert.equal(r.k, 3, "what was asked");
  assert.ok(writeDomains(set, r).every((s) => s.attrs[DOMAIN_ATTR] === "D1"));
});

test("#4627 one composition: none of the rounding noise is reported as variance explained", () => {
  const r = geochemDomains(S(Array(7).fill([11.3, 23.7, 0.37])), els, units, { k: 3 });
  assert.deepEqual(r.pca.explained, [0, 0, 0]);
});

test("#4627 two compositions, one of them doubled in every part (the same ratios, rounding apart)", () => {
  const set = Array.from({ length: 12 }, (_, i) => [[10, 20, 30], [30, 20, 10], [20, 40, 60]][i % 3]);
  const r = geochemDomains(S(set), els, units, { k: 4 });
  assert.deepEqual(sizes(r), [8, 4]);
  assert.deepEqual(r.clusters.map((c) => c.id), ["D1", "D2"]);
});

test("#4627 an emptied cluster takes the row farthest from its centre", () => {
  // k-means++ does not start this way (none found in 780,000 random sets): the starting centres are given
  const rows = [[0], [1], [2], [100], [101], [130]];
  const km = kmeans(rows, 3, { restarts: 1, start: [[1], [110], [1000]] });
  assert.equal(km.centres.length, 3);
  assert.deepEqual(km.labels, [0, 0, 0, 1, 1, 2], "130 is its own cluster, largest first");
});

test("#4627 ordinary data clusters exactly as before (values from the unchanged code)", () => {
  const rows = Array.from({ length: 40 }, (_, i) => [Math.sin(i * 1.7) * 3 + (i % 2) * 8, Math.cos(i * 2.3)]);
  const km = kmeans(rows, 3);
  assert.equal(km.withinSS.toFixed(9), "107.293334948");
  assert.equal(km.labels.join(""), "1012201020102010201022101210122010201020");
});

test("#4627 the panel says it in one line", () => {
  const p = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.ok(p.includes('tr("{n} of {k} domains: too few different compositions.", { n: result.clusters.length, k: result.k })'));
});
