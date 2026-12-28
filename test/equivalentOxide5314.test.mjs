// TASKS.csv #5314 — Calculated element's metal equivalent priced U, V, W and Li per unit of METAL while the market quotes the oxide (Au 1 g/t + U 500 ppm:
// 2.3714 g/t AuEq instead of 2.6172; Best intercepts was right). It now has Best intercepts' tick, on by default. SYNTHETIC grades and prices.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { equivalentFromInputs } from "../src/lib/equivalentElement.js";
import { addCalculatedElement } from "../src/lib/calcElement.js";
import { withMetalEquivalent } from "../src/lib/geochem.js";

const elements = [{ symbol: "Au", unit: "ppm" }, { symbol: "U", unit: "ppm" }, { symbol: "Li", unit: "ppm" }];
const units = Object.fromEntries(elements.map((e) => [e.symbol, e.unit]));
const assays = [{ hole_id: "SYN-1", from: 0, to: 1, values: { Au: 1, U: 500, Li: 2000 }, qualifiers: {} }];
const au = { price: "2000", recovery: "90" };
const value = (d) => addCalculatedElement(assays, elements, d.name, d.expr, d.unit).assays[0].values[d.name];
const both = (rows, metals) => [value(equivalentFromInputs({ base: "Au", rows }, elements)), withMetalEquivalent(assays, metals, units).rows[0].values.AuEq];
const meqAu = { symbol: "Au", unit: "ppm", price: 2000, recovery: 0.9 };

test("#5314 uranium is priced per lb of U3O8 by default, and agrees with Best intercepts", () => {
  const [calc, best] = both({ Au: au, U: { on: true, price: "80", recovery: "90" } }, [meqAu, { symbol: "U", unit: "ppm", price: 80, recovery: 0.9, oxide: true }]);
  assert.ok(Math.abs(calc - 2.6172) < 0.0005, `AuEq ${calc}`);
  assert.ok(Math.abs(calc - best) < 1e-6, `${calc} vs Best intercepts ${best}`);
});

test("#5314 unticked, the price is per lb of the metal, as before", () => {
  const [calc, best] = both({ Au: au, U: { on: true, price: "80", recovery: "90", oxide: false } }, [meqAu, { symbol: "U", unit: "ppm", price: 80, recovery: 0.9, oxide: false }]);
  assert.ok(Math.abs(calc - 2.3714) < 0.0005, `AuEq ${calc}`);
  assert.ok(Math.abs(calc - best) < 1e-6);
});

test("#5314 lithium is per tonne of Li2CO3; the inputs kept with the element say which price was typed", () => {
  const [calc, best] = both({ Au: au, Li: { on: true, price: "15000", recovery: "70" } }, [meqAu, { symbol: "Li", unit: "ppm", price: 15000, recovery: 0.7, oxide: true }]);
  assert.ok(Math.abs(calc - best) < 1e-6, `${calc} vs ${best}`);
  const d = equivalentFromInputs({ base: "Au", rows: { Au: au, U: { on: true, price: "80", recovery: "90" }, Li: { on: true, price: "15000", recovery: "70" } } }, elements);
  assert.deepEqual(d.meta.metals.map((m) => m.priceUnit), ["$/oz", "$/lb U3O8", "$/t Li2CO3"]);
  assert.match(d.text, /80\/lb U3O8[\s\S]*15000\/t Li2CO3/);
});

test("#5314 the pane shows Best intercepts' tick beside an oxide metal, on unless unticked, the base included", async () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
  const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "eq5314-"));
  try {
    const out = path.join(dir, "b.mjs");
    writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "EquivalentBuilder.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"] }).outputFiles[0].contents);
    const { default: Builder } = await import(pathToFileURL(out).href);
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const html = (eq) => renderToStaticMarkup(React.createElement(Builder, { elements, eq, onChange: () => {}, result: equivalentFromInputs(eq, elements) }));
    const on = html({ base: "Au", rows: { U: { on: true } } });
    assert.match(on, /<input type="checkbox" checked=""\/>\$\/lb U3O8/);
    assert.match(html({ base: "Au", rows: { U: { on: true, oxide: false } } }), /aria-label="U price"[^>]*\/><\/span><i>\$\/lb<\/i>[\s\S]*<input type="checkbox"\/>\$\/lb U3O8/);
    assert.match(html({ base: "U", rows: {} }), /\$\/lb U3O8/);
    assert.doesNotMatch(html({ base: "Au", rows: {} }), /U3O8/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
