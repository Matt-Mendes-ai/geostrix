// TASKS.csv #4614 — the Grade-tonnage result table printed the tonnes under "Interpolated" and the metal under "Beyond the samples": #4214 moved
// those two headers before the tonnes, and their cells went into the by-bench rows instead of the main rows (the bench rows then had two cells
// too many). Each table is rendered here with every optional column on (support, beyond, tonnes, metal, composites, log, the set's other
// elements and their metal) and the header must count the cells of every row. A stub step dialog renders all steps at once, and the bench table
// is switched on in the bundled copy (By bench ticked, 20 m benches), as the Report step does.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkdtempSync(path.join(root, "node_modules", ".cache", "gs-gt4614-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const abs = (p) => JSON.stringify(path.join(root, p).replace(/\\/g, "/"));

const plugin = {
  name: "gt4614",
  setup(b) {
    b.onLoad({ filter: /StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: "export default function StepDialog({ steps }) { return <div>{steps.map((s) => <section key={s.key}>{s.render()}</section>)}</div>; }" }));
    b.onLoad({ filter: /GradeTonnageModal\.jsx$/ }, (a) => {
      let s = readFileSync(a.path, "utf8");
      const on = s.replace("const [byBench, setByBench] = useState(false);", "const [byBench, setByBench] = useState(true);").replace('const [benchH, setBenchH] = useState("");', 'const [benchH, setBenchH] = useState("20");');
      if (on === s || !on.includes('useState("20")')) throw new Error("the bench state lines moved: update this test");
      return { loader: "jsx", contents: on };
    });
  },
};
const entry = path.join(dir, "entry.jsx");
writeFileSync(entry, `export { StoreProvider } from ${abs("src/lib/store.jsx")};\nexport { default as M } from ${abs("src/components/GradeTonnageModal.jsx")};\n`);
const out = path.join(dir, "gt.mjs");
writeFileSync(out, (await build({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [plugin], external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent" })).outputFiles[0].text);
const { StoreProvider, M } = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const h = React.createElement;

// a made-up Zn estimate (%) of 10 m blocks, two columns of four, with a Pb member on the same blocks
const cell = (x, z, value, extra = {}) => ({ x, y: 5, z, dx: 10, dy: 10, dz: 10, value, ...extra });
const zn = [], pb = [];
for (const x of [5, 15]) for (const [z, g] of [[5, 0.4], [15, 1.6], [25, 3.2], [35, 6.5]]) {
  zn.push(cell(x, z, g + (x === 15 ? 0.3 : 0), { support: z < 30 ? "interpolated" : "extrapolated", beyond: z > 30 }));
  pb.push(cell(x, z, g / 2));
}
const model = {
  id: "zn1", name: "Zn estimate (synthetic)", cells: zn, tonnageDensity: 3,
  params: { element: "Zn", unit: "%", set: { id: "s1" }, beyondFlagged: true, unsampledLogFilledM: 12, compositeGrades: { quantiles: [0.2, 0.5, 1, 2, 3, 5, 8] } },
};
const setModels = [model, { id: "pb1", name: "Pb estimate (synthetic)", cells: pb, params: { element: "Pb", unit: "%", set: { id: "s1" } } }];

const cellsOf = (tr) => (tr.match(/<t[hd][\s>]/g) || []).length;
const tables = (html) => [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => {
  const t = m[0], head = t.match(/<thead>([\s\S]*?)<\/thead>/)[1], body = t.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  return { header: cellsOf(head), headText: head.replace(/<[^>]+>/g, "|"), rows: [...body.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => cellsOf(r[0])) };
});

test("#4614 every Grade-tonnage table: the header counts the cells of every row, with every optional column on", () => {
  const html = renderToStaticMarkup(h(StoreProvider, null, h(M, { model, epsg: 32609, onClose: () => {}, setModels })));
  const ts = tables(html);
  assert.equal(ts.length, 2, "the bench table and the main table");
  for (const t of ts) {
    assert.ok(t.rows.length > 0, `rows under ${t.headText}`);
    for (const n of t.rows) assert.equal(n, t.header, `a row of ${n} cells under the header ${t.headText}`);
  }
  const [bench, main] = ts;
  assert.ok(/Bench floor/.test(bench.headText) && /Cut-off/.test(main.headText));
  // every optional column is really on in the main table, so the count above covers them
  for (const col of ["Interpolated", "Beyond the samples", "Tonnes", "Composites / blocks", "From the log", "Mean Pb"]) assert.ok(main.headText.includes(col), `main table has ${col}`);
  assert.ok(bench.headText.includes("Interpolated") && bench.headText.includes("Mean Pb"), "the bench table has its support and member columns");
  // the support columns sit before the tonnes, beside their headers (#4214's order)
  const order = main.headText.split("|").filter(Boolean);
  assert.ok(order.indexOf("Interpolated") < order.indexOf("Tonnes") && order.indexOf("Beyond the samples") < order.indexOf("Tonnes"));
});

test("#4614 the No density column (by-code and by-model densities) has its cell in the same table as its header", () => {
  const src = readFileSync(path.join(root, "src/components/GradeTonnageModal.jsx"), "utf8");
  const [benchPart, mainPart] = src.split("{tonnesOn && rho && !byCode && !byModel");
  assert.equal((benchPart.match(/noDensBench && <th/g) || []).length, 1); assert.equal((benchPart.match(/noDensBench && <td/g) || []).length, 1);
  assert.equal((mainPart.match(/noDensCol && <th/g) || []).length, 1); assert.equal((mainPart.match(/noDensCol && <td/g) || []).length, 1);
});

// TASKS.csv #5549 — a model from before the import check, with a block listed twice
test("#5549 a block listed twice: once when the rows agree, and no tonnage when they do not; the dialog says which", () => {
  const main = (cells) => { const html = renderToStaticMarkup(h(StoreProvider, null, h(M, { model: { ...model, params: { element: "Zn", unit: "%" }, cells }, epsg: 32609, onClose: () => {} }))); return { html, table: tables(html).at(-1), text: html.match(/<tbody>[\s\S]*?<\/tbody>/g).at(-1) }; };
  const plain = main(zn), again = main([...zn, { ...zn[2] }]), differ = main([...zn, { ...zn[2], value: 9 }]);
  assert.ok(!/repeated block|listed twice/.test(plain.html));
  assert.match(again.html, /1 repeated block\(s\) counted once\./); assert.equal(again.text, plain.text);
  assert.match(differ.html, /1 block\(s\) listed twice with different values \(first at 5, 5, 25\): no tonnage\./);
  assert.notEqual(differ.text, plain.text);
});
