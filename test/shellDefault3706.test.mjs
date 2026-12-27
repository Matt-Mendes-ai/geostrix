// TASKS.csv #3706, changed on purpose by #5613 (Matt: yes) — neither the estimate nor Grade-tonnage limits to the grade shell unless asked. Wiring pins and the comparison's volumes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shellComparison } from "../src/lib/shellCompare.js";

const rd = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");

test("Estimation: no limit unless chosen (#5613, changing #3706's default on purpose); the choice is kept", () => {
  const e = rd("components/GradeEstimationModal.jsx");
  assert.match(e, /const \[shellId, setShellId\] = useState\(\(\) => keep\("shellId", ""/);
  assert.doesNotMatch(e, /shellAuto|shellDefaultOff|params\.restrictedByDefault/);
  assert.match(e, /<select value=\{shellId\} onChange=\{\(e\) => setShellId\(e\.target\.value\)\}[^\n]*aria-label=\{tr\("Restrict to a modelled volume"\)\}/);
  // chosen and not in the mounted dialog: test/shellLimitOff5613.test.mjs and test/shellDefaultLimit5597.test.mjs
  assert.equal((e.match(/const gradeShell = useMemo/g) || []).length, 1, "declared once, before its first use");
  assert.ok(e.indexOf("const gradeShell = useMemo") < e.indexOf("const shellBox = useMemo"));
});

test("Grade-tonnage: the same — the whole model unless 'Report inside it' or a solid is chosen (#5613)", () => {
  const g = rd("components/GradeTonnageModal.jsx");
  assert.match(g, /const \[solidId, setSolidId\] = useState\(""\);/);
  assert.doesNotMatch(g, /insideByDefault|Report inside the grade shell by default/);
});

test("a model already restricted to a volume gets no default (its own record says so)", () => {
  const box = { id: "s", name: "Zn > 2 shell", vertices: Float64Array.from([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10]), indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]), params: { tool: "numeric grade shell", element: "Zn", cutoff: 2 } };
  const cells = [{ value: 3, dx: 10, dy: 10, dz: 10 }];
  assert.ok(shellComparison({ cells, params: { element: "Zn" } }, [box]));
  assert.equal(shellComparison({ cells, params: { element: "Zn", restrictedToVolumeName: "Zn > 2 shell" } }, [box]), null);
  assert.equal(shellComparison({ cells, params: { element: "Zn", heightsFrom: { from: "surface:a", name: "Top" } } }, [box]), null, "#5543: a shell built level is no limit for heights from a surface");
});

test("turning the default off refits a cell the dialog chose (it went over the budget and left Run disabled): only a typed cell is kept", () => {
  const e = rd("components/GradeEstimationModal.jsx");
  assert.match(e, /const cellTyped = useRef\(!!\(saved && saved\.cellTyped\)\);/);
  assert.match(e, /const cellTouched = useRef\(cellTyped\.current\);/);
  assert.match(e, /cellTyped: cellTyped\.current \/\* #3706 \*\//);
  assert.match(e, /if \(!cellTyped\.current && \(autoCell == null \|\| cellSize === autoCell\) && fitCell > cellSize\)/);
  assert.match(e, /if \(!bounds \|\| matched \|\| heightsFrom [^|]*\|\| cellTyped\.current \|\| \(autoCell != null && cellSize !== autoCell\)\) return undefined;/);
  assert.match(e, /onChange=\{\(n\) => \{ cellTouched\.current = true; cellTyped\.current = true; setAutoCell\(null\);/);
});
