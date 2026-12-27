// TASKS.csv #5728 — a block cut away (above the ground, outside the solid or the area) is not one the estimate found no sample for; and a Shell at this range, closed
// at the edge of its block model, has no search radius to warn about.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { trimLike } from "../src/lib/estimateSet.js";
import { provenanceLines } from "../src/lib/meshExport.js";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("#5728 the blocks cut after the estimate are not added to those it could not estimate", () => {
  const s = src("components/GradeEstimationModal.jsx");
  assert.doesNotMatch(s, /blocksSkipped \+=/);
  assert.equal((s.match(/est\.blocksEstimated = est\.cells\.length;/g) || []).length, 3, "the three cuts still count the blocks kept");
});

test("#5728 a block centred on the ground is kept wherever the ground is flat, whatever its last digit", () => {
  const cells = [0, 1, 2, 3].map((i) => ({ x: i, y: 0, z: 450 })), ground = (x) => 450 + (x % 2 ? 1 : -1) * 5.7e-14; // interpolated between collars at 450
  assert.equal(trimLike(cells, { groundAt: ground }).cells.length, 4);
  assert.equal(trimLike([{ x: 0, y: 0, z: 450.01 }], { groundAt: ground }).cells.length, 0, "a centimetre above is above");
  assert.doesNotMatch(src("components/GradeEstimationModal.jsx"), /z > (g\b|cutGround|groundAt)/, "the run's own cuts use the same rule");
});

test("#5728 the card's note on a shell closed at its block model's edge names that edge, not a search radius", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5728-")), out = path.join(dir, "note.mjs");
  await build({ stdin: { contents: `import React from "react"; import { renderToStaticMarkup } from "react-dom/server"; import ClosureNote from "./src/modules/viewer/ClosureNote.jsx"; export const text = (p) => renderToStaticMarkup(<ClosureNote {...p} />).replace(/<[^>]+>/g, "");`, resolveDir: path.resolve("."), loader: "jsx" },
    bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error", loader: { ".json": "json" }, banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" } });
  const { text } = await import(pathToFileURL(out).href);
  const range = text({ type: "geophysical_shell", params: { closedAtModelEdge: 12 } });
  assert.match(range, /block model/); assert.doesNotMatch(range, /search radius/);
  assert.match(text({ type: "grade_shell", params: {} }), /search radius/, "a grade shell keeps its note");
  // #5852: held near its composites, the limit is its wall, and a wider search does not multiply its volume
  const flat = { searchEllipsoidM: [200, 200, 20] };
  assert.match(text({ type: "grade_shell", params: flat }), /up to eight.*about four/, "no limit: the search is the wall");
  for (const [p, d] of [[{ reachLimit: { fromCompositesAtCutoffM: 24.8 } }, "24.8"], [{ searchPlanes: [null, { reachM: [37.5, 25, 12] }, { reachM: [30, 20, 10] }] }, "37.5"]]) {
    const t = text({ type: "grade_shell", params: { ...flat, ...p } });
    assert.ok(t.includes(`depends on that ${d} m limit`), t); assert.doesNotMatch(t, /eight|four|search/, t);
  }
  assert.match(src("modules/viewer/modellingRuns.js"), /planes\.every\(\(pl\) => pl \|\| \(gsReach > 0 && gsReach < effectiveRadius\)\) \? "\\"\{label\}\\" was closed ARTIFICIALLY at its reach limit/, "the run says the same");
});

test("#5852 no text or export blames the search radius alone for a shell that may end at its reach limit", () => {
  for (const f of ["modules/viewer/panes/GradeShellPane.jsx", "modules/viewer/guided/guidedTools.js", "modules/viewer/ModelCardParts.jsx", "modules/viewer/SidePanelModel.jsx", "modules/viewer/modellingRuns.js", "components/GradeTonnageModal.jsx", "lib/gradeCautions.js", "lib/withoutFigures.js", "lib/shellWithheld.js", "help/pages/modelling.js", "help/pages/tonnage.js"])
    assert.doesNotMatch(src(f).replace(/\/\/.*$/gm, ""), /([Cc]losed|sealed|lies) (artificially )?(at|on) the search radius/, f);
  const head = (p) => provenanceLines("Shell", { tool: "numeric grade shell", element: "Au", unit: "g/t", cutoff: 1, closure: "artificial", ...p }).join("\n");
  assert.match(head({}), /search-radius wall, NOT a grade boundary — volume depends on the search radius/);
  for (const p of [{ reachLimit: { fromCompositesAtCutoffM: 25, holeSpacingM: 25, areas: 1 } }, { searchPlanes: [null, { dip: 60 }] }]) { assert.match(head(p), /its search or reach limit, NOT a grade boundary — volume depends on that limit/); assert.doesNotMatch(head(p), /search-radius wall/); }
});
