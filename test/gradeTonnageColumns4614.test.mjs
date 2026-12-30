// TASKS.csv #4614 — the Grade-tonnage result table printed the tonnes under "Interpolated" and the metal under "Beyond the samples": #4214 moved
// those two headers before the tonnes, and their cells went into the by-bench rows instead of the main rows (the bench rows then had two cells
// too many). Each table is rendered here with every optional column on (support, beyond, tonnes, metal, composites, log, the set's other
// elements and their metal) and the header must count the cells of every row. A stub step dialog renders all steps at once, and the bench table
// is switched on in the bundled copy (By bench ticked, 20 m benches), as the Report step does.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-gt4614-"));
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
  const [main, bench] = ts; // #5779: the main table first
  assert.ok(/Bench floor/.test(bench.headText) && /Cut-off/.test(main.headText));
  // every optional column is really on in the main table, so the count above covers them
  for (const col of ["Interpolated", "Beyond the samples", "Tonnes", "Composites / blocks", "From the log", "Mean Pb"]) assert.ok(main.headText.includes(col), `main table has ${col}`);
  assert.ok(bench.headText.includes("Interpolated") && bench.headText.includes("Mean Pb"), "the bench table has its support and member columns");
  // #5779: tonnes and grade first, in view at once (#4214 had the support before them, when the tonnes were behind a scroll bar)
  // TASKS.csv #6096 — a set saved before: the other element's own composites are not recorded, said once beside all the rows
  const pbAlone = { ...setModels[1], params: { ...model.params, element: "Pb", set: { id: "s1", elements: ["Zn", "Pb"], primary: "Zn" }, metalCarriers: { halfFrom: 9, composites: 800 }, estimateCheck: { departPct: 12.4 } } };
  const old = renderToStaticMarkup(h(StoreProvider, null, h(M, { model: pbAlone, epsg: 32609, onClose: () => {}, setModels })));
  assert.equal((old.match(/data-not-recorded="" rowSpan="\d+"[^>]*>Not recorded</gi) || []).length, 1); assert.doesNotMatch(old, /Half (of )?the metal is in|nearest-neighbour model/); assert.match(old, /Not recorded for Pb/);
  const ot = tables(old).find((x) => /Cut-off/.test(x.headText)); assert.deepEqual(ot.rows.map((n) => ot.header - n), ot.rows.map((_, i) => (i ? 1 : 0)), "one cell spans them");
  assert.match(html, /Composites \/ blocks/); assert.doesNotMatch(html, /Not recorded/);
  const order = main.headText.split("|").filter(Boolean);
  assert.equal(order[1], "Tonnes"); assert.ok(order.indexOf("Mean grade (%)") === 2 && order.indexOf("Blocks") < order.indexOf("Interpolated"));
});

test("#4614 the No density column (by-code and by-model densities) has its cell in the same table as its header", () => {
  const src = readFileSync(path.join(root, "src/components/GradeTonnageModal.jsx"), "utf8");
  const [mainPart, benchPart] = src.split("{tonnesOn && own && (fromSg || !own.from.typed || own.from.over) && <div data-density-used");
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

// #5779: a density typed for a model that has none of its own is in its box, so no line repeats it
// TASKS.csv #5762 (Matt's decision, 2026-12-25) — the densities kept with the blocks count, unless one is typed here. By hand: 32 blocks of 1,000 m³, 3.0 kept 96,000 t, 2.5 typed 80,000 t
test("#5762 kept densities weigh the blocks, a typed one wins, and the source is said", () => {
  const cells = (rho) => Array.from({ length: 32 }, (_, n) => ({ x: 5 + 10 * (n % 4), y: 5 + 10 * (Math.floor(n / 4) % 4), z: 5 + 10 * (n >> 4), dx: 10, dy: 10, dz: 10, value: 2, ...(rho(n) ? { density: rho(n) } : {}) }));
  const shown = (rho, more = {}) => {
    const html = renderToStaticMarkup(h(StoreProvider, null, h(M, { model: { id: "d1", name: "Made-up", cells: cells(rho), params: { element: "Zn", unit: "%" }, ...more }, epsg: 32609, onClose: () => {} })));
    const box = html.match(/<label[^>]*>Density \(t\/m³\).*?<input[^>]*>/)?.[0] || "";
    return { tonnes: (html.match(/title="([\d,.]+) t?"[^>]*>[^<]*<\/td>/g) || []).join(" "), said: html.match(/data-density-used=""[^>]*>([^<]*)</)?.[1]?.replace(/&#x27;/g, "'"), html, value: box.match(/value="([^"]*)"/)?.[1], grey: box.match(/placeholder="([^"]*)"/)?.[1], tip: box.match(/^<label title="([^"]*)"/)?.[1] };
  };
  const has = (r, t) => assert.ok(tables(r.html).length && r.html.includes(t.toLocaleString("en")), `${t} t in the table`);
  const kept = shown(() => 3), typed = shown(() => 3, { tonnageDensity: 2.5 }), bare = shown(() => 0), one = shown(() => 0, { tonnageDensity: 2.5 }), gap = shown((n) => (n ? 3 : 0));
  has(kept, 96000); has(typed, 80000); has(one, 80000); has(gap, 93000);
  assert.deepEqual([kept.said, kept.value, kept.grey], ["Block densities 3, mean 3.", "", "3"]);
  assert.deepEqual([typed.said, typed.value], ["Your density, not the blocks'.", "2.5"]);
  assert.deepEqual([one.said, one.value], [undefined, "2.5"]);
  assert.deepEqual([bare.said, bare.value, bare.grey], [undefined, "", "required for tonnes"]);
  assert.equal(bare.tip, "Enter a density to get tonnes: no default is assumed."); for (const r of [kept, typed, one, gap]) assert.equal(r.tip, undefined, "only where there are no tonnes"); // #5779: the whole sentence, on the field
  assert.equal(gap.said, "Block densities 3, mean 3. 1 without one left out.");
  // a density that had only filled the gaps of the kept ones is not one typed; one typed since is
  const filled = { tonnageDensity: 2.7, params: { element: "Zn", unit: "%", densityKept: "by litho", densityDefault: 2.7 } };
  assert.equal(shown(() => 3, filled).value, "");
  assert.equal(shown(() => 3, { ...filled, tonnageDensity: 2.5 }).value, "2.5");
  assert.equal(shown(() => 3, { ...filled, tonnageTyped: true }).value, "2.7");
});
