// TASKS.csv #5958 (Codex's second review, finding 1) — "Last model … reproduces 63% of the logged metres" counted only the metres of the modelled unit: a model that
// calls every metre granite scores 100 %. The Result block gives both directions, with labels that make sense when copied, from the figures the notices use.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { checkAgainstLogs, modelledAsTally, matchBothWays } from "../src/lib/modelCheck.js";
import { mkTemp } from "./helpers/mkTemp.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
// one cell per unit along x: 0-10 is GRAN, 10-20 SED, 20-30 above every modelled top
const block = { extent: [0, 30, 0, 10, 0, 10], resolution: [3, 1, 1], ids: new Uint8Array([1, 2, 3]), labels: ["GRAN", "SED", null] };
const at = (x, metres, logged) => ({ hole_id: "H1", x, y: 5, z: 5, metres, ...(logged ? { logged } : {}) });
const both = (samples, others, names) => matchBothWays(checkAgainstLogs(block, samples), modelledAsTally(block, samples, others), names);

test("both directions, per modelled unit: the review's Edinburgh Park figures", () => {
  const m = both([at(5, 115, "GRAN"), at(25, 68, "GRAN")], [at(5, 206), at(25, 384), at(99, 50)], ["GRAN"]);
  assert.deepEqual(m, [{ unit: "GRAN", logged: 183, matched: 115, called: 321, loggedAs: 115 }]);
  assert.deepEqual([Math.round((100 * 115) / 183), Math.round((100 * 115) / 321)], [63, 36]);
  // a model that calls every metre granite: 100 % one way, and the other says it
  const all = both([at(5, 183, "GRAN")], [at(5, 590)], ["GRAN"])[0];
  assert.deepEqual([all.matched / all.logged, Math.round((100 * all.loggedAs) / all.called)], [1, 24]);
  // a unit nobody logged inside the model is there, with no metres
  assert.deepEqual(both([], [], ["SED"]), [{ unit: "SED", logged: 0, matched: 0, called: 0, loggedAs: 0 }]);
});

async function drawn(last, props = {}) {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "p5958-"));
  try {
    const out = path.join(dir, "b.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "ModelResultBlock.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"],
      banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(import.meta.url)});` } }).outputFiles[0].contents);
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const { default: Block } = await import(pathToFileURL(out).href);
    const h = renderToStaticMarkup(React.createElement(Block, { last: { title: "Top of GRAN", when: "10:15", ...last }, ...props }));
    return { h, lines: [...h.matchAll(/<div data-match="[^"]*"[^>]*>(.*?)<\/div>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'")) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("one unit: two lines, each whole when copied", async () => {
  const { h, lines } = await drawn({ matchedPct: 63, match: [{ unit: "GRAN", logged: 183, matched: 115, called: 321, loggedAs: 115 }] });
  assert.deepEqual(lines, ["Logged as GRAN: 183 m, 63% modelled as GRAN", "Modelled as GRAN: 321 m, 36% logged as GRAN"]);
  assert.doesNotMatch(h, /of the logged metres/); // the old one-sided headline
  assert.doesNotMatch(h, /By unit/);
  assert.match(h, /-webkit-line-clamp:2/); // a sixteen-unit title filled the block and pushed these lines out of view
});

test("more units: named, totals over them, and each unit's own two lines on hover", async () => {
  const match = [{ unit: "GRAN", logged: 183, matched: 115, called: 321, loggedAs: 115 }, { unit: "SED", logged: 100, matched: 80, called: 160, loggedAs: 80 }];
  const { h, lines } = await drawn({ matchedPct: 69, match });
  assert.deepEqual(lines, ["Logged as GRAN, SED: 283 m, 69% modelled as the same unit", "Modelled as GRAN, SED: 481 m, 41% logged as the same unit"]);
  assert.match(h, /title="Logged as GRAN: 183 m, 63% modelled as GRAN\nModelled as GRAN: 321 m, 36% logged as GRAN\nLogged as SED: 100 m, 80% modelled as SED\nModelled as SED: 160 m, 50% logged as SED"[^>]*>By unit</);
  const many = await drawn({ matchedPct: 50, match: ["A", "B", "C", "D", "E", "F"].map((unit) => ({ unit, logged: 10, matched: 5, called: 10, loggedAs: 5 })) });
  assert.match(many.lines[0], /^Logged as A, B, C and 3 more: 60 m, 50% /);
});

test("no metres: said, never a percentage; an older result says what its one figure counts", async () => {
  assert.deepEqual((await drawn({ matchedPct: null, match: [{ unit: "GRAN", logged: 0, matched: 0, called: 0, loggedAs: 0 }] })).lines,
    ["Logged as GRAN: no metres in the model, share not available"]);
  // built from a map: the logs do not use its unit names, so "0% logged as" would say nothing of the model
  assert.deepEqual((await drawn({ matchedPct: null, match: ["A", "B"].map((unit) => ({ unit, logged: 0, matched: 0, called: 500, loggedAs: 0 })) })).lines, ["Logged as A, B: no metres in the model, share not available"]);
  assert.deepEqual((await drawn({ matchedPct: 0, match: [{ unit: "GRAN", logged: 20, matched: 0, called: 0, loggedAs: 0 }] })).lines, ["Logged as GRAN: 20 m, 0% modelled as GRAN", "Modelled as GRAN: no logged metres, share not available"]);
  const old = await drawn({ matchedPct: 63 });
  assert.deepEqual(old.lines, ["63% of the metres logged as the model's units are modelled as them. The other direction was not kept."]);
  assert.deepEqual((await drawn({ matchedPct: null, fromSurfaces: true })).lines, []); // blocks built from surfaces are not checked against the logs
});

test("the run keeps the figures its notices say", () => {
  const src = readFileSync(path.join(here, "../src/modules/viewer/modellingRuns.js"), "utf8").replace(/\r\n/g, "\n");
  assert.match(src, /const tally = modelledAsTally\(res\.block, samples, others\), match = matchBothWays\(chk, tally, unitSpecs\.map\(\(sp\) => sp\.meshName\)\);/);
  assert.equal(src.split("modelledAsTally(res.block").length, 2, "tallied once: the notice and the result cannot differ");
  assert.match(src, /matchedPct: chk\.total \? [^,]*, match \}\);/);
});
