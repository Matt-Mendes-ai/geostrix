// TASKS.csv #4850 (Codex audit 23, GS-203) — the Variogram tool paired its last downhole fit and its last fit across the holes by element
// alone: Au down the holes in domain A (10 m) and Au between the holes in domain B (80 m) made an 8:1 anisotropy and offered the flat search,
// though no one population gave both ranges. The pair is now kept per population (samples, holes, domain, compositing, unsampled fill, model,
// estimator), a change of any of them starts a new pair, and the anisotropy remembered for the Grade shell pane is forgotten with it.
// Synthetic fits.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anisotropyFromFits, anisotropyPopulationKey, keepAnisotropyFit, rememberAnisotropy, forgetAnisotropy, anisotropyFor } from "../src/lib/estimateMemory.js";

const pop = (over = {}) => anisotropyPopulationKey({ samplesFrom: "all", holes: null, unit: "g/t", compositeLength: 2, minCoverage: 0.5, domainKey: "lith", domainValue: "A", unsampled: "skip", model: "spherical", estimator: "matheron", ...over });
const fit = (range) => ({ range, nugget: 0.1, sill: 1, rSquared: 0.95, lag: 2, label: "" });
const at = (population) => ({ symbol: "Au", projectKey: "p1", population });
const empty = { symbol: "", downhole: null, across: null, flatSent: false };

test("a downhole fit in one domain and an across fit in another make no anisotropy", () => {
  let k = keepAnisotropyFit(empty, at(pop({ domainValue: "A" })), "downhole", fit(10));
  k = keepAnisotropyFit(k, at(pop({ domainValue: "B" })), "across", fit(80));
  assert.equal(k.downhole, null);
  assert.equal(k.across.range, 80);
  assert.equal(anisotropyFromFits(k.downhole, k.across), null);
});

test("both fits from the same population make the anisotropy (the control)", () => {
  let k = keepAnisotropyFit(empty, at(pop()), "downhole", fit(10));
  k = keepAnisotropyFit(k, at(pop()), "across", fit(80));
  const an = anisotropyFromFits(k.downhole, k.across);
  assert.equal(an.ratio, 8);
  assert.equal(an.flat, true);
});

test("a changed sample set, composite length, unsampled fill or model starts a new pair", () => {
  for (const change of [{ samplesFrom: "checked", holes: "DH-1|DH-2" }, { compositeLength: 5 }, { unsampled: "zero" }, { model: "exponential" }, { estimator: "cressie" }, { domainKey: "" }]) {
    let k = keepAnisotropyFit(empty, at(pop()), "downhole", fit(10));
    k = keepAnisotropyFit(k, at(pop(change)), "across", fit(80));
    assert.equal(k.downhole, null, JSON.stringify(change));
  }
});

test("the remembered anisotropy is forgotten", () => {
  rememberAnisotropy("p1", "Au", { downholeM: 10, acrossM: 80, ratio: 8, flat: true });
  assert.equal(anisotropyFor("p1", "Au").ratio, 8);
  forgetAnisotropy("p1", "Au");
  assert.equal(anisotropyFor("p1", "Au"), null);
});

test("wired: the Variogram tool keeps fits by population and shows and remembers only a pair of the current one", () => {
  const src = readFileSync(new URL("../src/components/VariogramModal.jsx", import.meta.url), "utf8");
  assert.match(src, /keepAnisotropyFit\(/);
  assert.match(src, /anisotropyPopulationKey\(/);
  assert.match(src, /forgetAnisotropy\(/);
  assert.doesNotMatch(src, /kept\.symbol === symbol \? anisotropyFromFits/); // the panel's pair: the current population's, not the element's
});
