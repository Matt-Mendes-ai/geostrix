// TASKS.csv #5779 (group 11, Matt's yes 2026-12-26) — Maps' three side panels in style A: Grid a per-hole value, Local mine grid, Mine grid beside this CRS. The panels themselves, drawn with a
// made-up project in place of the store. SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { tieFromControlPoints, tieFromOrigin } from "../src/lib/localGridTie.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache"), read = (f) => readFileSync(path.join(root, "src", f), "utf8").replace(/\r\n/g, "\n");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-maps5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const React = await import("react"), { renderToStaticMarkup } = await import("react-dom/server");
// each panel with its own first state: `start` rewrites a useState's first value, as a person's choice would
const panel = async (name, start = []) => {
  const out = path.join(dir, `${name}-${Math.random().toString(36).slice(2)}.mjs`);
  const r = await build({ entryPoints: [path.join(root, "src/components", `${name}.jsx`)], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "error",
    plugins: [{ name: "made-up", setup(b) {
      b.onLoad({ filter: /[\\/]store\.jsx$/ }, () => ({ contents: "export const useStore = () => globalThis.__store5779;", loader: "js" }));
      b.onLoad({ filter: new RegExp(`${name}\\.jsx$`) }, (a) => { let s = readFileSync(a.path, "utf8"); for (const [x, y] of start) { assert.ok(s.includes(x), x); s = s.replace(x, () => y); } return { contents: s, loader: "jsx" }; });
    } }] });
  writeFileSync(out, r.outputFiles[0].text);
  const C = (await import(pathToFileURL(out).href)).default;
  return (store) => { globalThis.__store5779 = store; return renderToStaticMarkup(React.createElement(C)); };
};
const POINTS = "1000 2000 500100 7000200\n1800 2000 500889 7000332.4\n1000 2900 499951.5 7001087.8";
const holes = [0, 1, 2, 3, 4, 5].map((i) => ({ hole_id: `H${i}`, x: 500000 + 60 * i, y: 7000000 + 40 * (i % 3), z: 300, depth: 100 }));
const collars = holes.map((c, i) => ({ ...c, attrs: { mine_east: 1000 + 60 * i, mine_north: 2000 + 40 * (i % 3) } }));
const assays = holes.slice(0, 5).map((c, i) => ({ hole_id: c.hole_id, from: 10, to: 12, values: { Au: 0.2 * (i + 1) } }));
const drill = { collars: holes, assays, assayElements: [{ symbol: "Au", unit: "ppm" }], layers: {}, customLayers: [], rasters: [], survey: [], project: { epsg: 32755 }, addRaster() {} };
const OPEN = ["const [open, setOpen] = useState(false);", "const [open, setOpen] = useState(true);"];

test("the open form's card stands over the map's scale bar, which would else lie on its gold button", () => {
  assert.match(read("styles/app.css"), /\.gs-mapcard:has\(> \.tl-inset\) \{ z-index: 1; max-height: calc\(100% - 22px\)/);
  const s = read("components/MapsPlanView.jsx"); assert.ok(s.indexOf("<HoleValueGridPanel />") > s.indexOf('className="gs-mapcard" style'), "the form is in the card"); assert.match(s, /\{collars\.length > 0 && <HoleValueGridPanel \/>\}/);
});
test("Grid a per-hole value: closed, one button; open, one form with its count, its unit and the suggested cell", async () => {
  assert.match((await panel("HoleValueGridPanel"))(drill), /^<div><button[^>]*aria-expanded="false">Grid a per-hole value…<\/button><\/div>$/);
  const s = (await panel("HoleValueGridPanel", [OPEN]))(drill);
  assert.doesNotMatch(s, /role="tab"|>Next<|>Back</, "no steps"); assert.doesNotMatch(s, /Grid a per-hole value…/, "the form stands in the button's place");
  assert.match(s, /<small title="[^"]+">5 of 6 holes<\/small>/, "one hole has no value: not green");
  assert.match(s, />Au<\/span><i aria-hidden="true">g\/t<\/i>/); assert.match(s, /<option value="a:Au"[^>]*>Au \(g\/t\)<\/option>/, "the list keeps the unit beside the name");
  assert.match(s, /Cell<em> suggested<\/em>/); assert.match(s, /aria-label="Cell \(m\)"/); assert.match(s, /aria-label="Blank beyond \(m\)"/);
  assert.match(s, /title="Interpolate log10 of the values"/); assert.match(s, /data-mcp="hole-grid-run"/); assert.equal(s.match(/gs-btn--primary/g).length, 1);
  assert.doesNotMatch(s, /Threshold|Down the hole|Type the threshold/, "only when they apply");
  assert.match((await panel("HoleValueGridPanel", [OPEN]))({ ...drill, assays: [...assays, { hole_id: "H5", from: 1, to: 2, values: { Au: 1 } }] }), /data-level="ok"[^>]*>6 of 6 holes/);
});
test("a threshold: its box with the unit inside, its reminder, the depth beside it, and no log10", async () => {
  const s = (await panel("HoleValueGridPanel", [OPEN, ['useState("max")', 'useState("firstOver")']]))(drill);
  assert.match(s, /aria-label="Threshold \(ppm\)"/); assert.match(s, /role="note"[^>]*>Type the threshold\.</); assert.match(s, /aria-label="How the depth is measured"/); assert.doesNotMatch(s, /log10/);
});
test("a coded log: its codes, and thickness, depth or RL of them", async () => {
  const litho = holes.flatMap((c) => [{ hole_id: c.hole_id, from: 0, to: 5, value: "CVR" }, { hole_id: c.hole_id, from: 5, to: 9, value: "SST" }]);
  const s = (await panel("HoleValueGridPanel", [OPEN]))({ ...drill, assays: [], assayElements: [], layers: { litho } });
  assert.match(s, /<select multiple=""[^>]*aria-label="Codes of the layer"/); for (const v of ["thick", "top", "base", "topRL", "baseRL"]) assert.ok(s.includes(`<option value="${v}"`), v);
});
test("no assays and no logs: the button stays, with the reason", async () => {
  const s = (await panel("HoleValueGridPanel", [OPEN]))({ ...drill, assays: [], assayElements: [] });
  assert.match(s, /Grid a per-hole value…/); assert.match(s, /No assays or numeric downhole logs\./);
});

const local = (localGrid, extra = {}) => ({ project: { epsg: 32755, crsSet: false, localGrid }, collars: [], setLocalGrid() {}, setLocalGridTie() {}, setLocalGridDatum() {}, ...extra });
test("Local mine grid: untied, the CRS list and both ways to tie; tied, folded to its line, its figures and Remove", async () => {
  const P = await panel("LocalGridPanel");
  assert.match(P(local(null)), /Keep the coordinates as a local mine grid/);
  const open = P(local({ name: "Pit" }));
  assert.match(open, /value="Pit"/); assert.match(open, /aria-label="RL datum \(m\)"/); assert.match(open, /aria-label="North, east of true \(°\)"/); assert.match(open, /role="listbox"/); assert.match(open, /2-3 points/); assert.match(open, /Origin and angle/);
  assert.match(open, /gs-btn--primary[^>]*disabled=""/, "nothing to save yet"); assert.doesNotMatch(open, /Remove the tie/);
  const tie = tieFromControlPoints(POINTS, 32755), s = P(local({ name: "Pit", tie }));
  assert.doesNotMatch(s, /<textarea|role="listbox"|gs-btn--primary/, "folded behind the pencil"); assert.match(s, /aria-expanded="false"/); assert.match(s, />3 points</); assert.match(s, /Remove the tie/); assert.match(s, /from the tie/);
  for (const v of [`${tie.rotationDeg.toFixed(4)}°`, tie.scale.toFixed(6), `${tie.rmsM.toFixed(3)} m`, tie.residuals.map((r) => r.toFixed(2)).join(" · ")]) assert.ok(s.includes(v), v);
  const o = P(local({ name: "Pit", tie: tieFromOrigin({ lx: 0, ly: 0, wx: 500000, wy: 7000000, rotationDeg: 5, scale: 1, epsg: 32755 }) })); assert.match(o, />Origin and angle</); assert.doesNotMatch(o, /RMS|Error of each point/);
});
test("a tie by an origin: the same six boxes; a tie that cannot be used says so and fills the form", async () => {
  const s = (await panel("LocalGridPanel", [['useState(stored?.mode || "points")', 'useState("origin")']]))(local({ name: "Pit" }));
  for (const l of ["Local E", "Local N", "CRS E", "CRS N", "Rotation (°, anticlockwise)", "Scale"]) assert.ok(s.includes(`aria-label="${l}"`), l);
  const bad = { ...tieFromControlPoints(POINTS, 32755), a: 0, b: 0, scale: 0 }, b = (await panel("LocalGridPanel"))(local({ name: "Pit", tie: bad }));
  assert.match(b, /Tie ignored: points coincide\./); assert.match(b, /<textarea[^>]*>1000 2000/); assert.match(b, /Remove the tie/);
});
test("the lines that show only when they apply: two points, a scale off 1", async () => {
  const P = await panel("LocalGridPanel", [["const [edit, setEdit] = useState(false)", "const [edit, setEdit] = useState(true)"]]);
  assert.match(P(local({ name: "Pit", tie: tieFromControlPoints("0 0 0 0\n1000 0 304.8 0", 32755) })), /Two points fit exactly[\s\S]*The scale is 69\.5% off 1/);
  assert.doesNotMatch(P(local({ name: "Pit", tie: tieFromControlPoints(POINTS, 32755) })), /Two points fit exactly|off 1/);
});

const mine = (mineGrid, cs = holes) => ({ project: { epsg: 32755, mineGrid }, collars: cs, setMineGrid() {} });
test("Mine grid: closed under its own name; without such columns that picture is grey and says why; with them it is chosen", async () => {
  const P = await panel("MineGridPanel"), s = P(mine(null));
  assert.match(s, /<details data-more-minegrid=""><summary[^>]*aria-label="Mine grid beside this CRS"/); assert.match(s, />Not tied yet</);
  assert.match(s, /<button[^>]*disabled="" title="The collars have no such columns\."/); assert.match(s, /aria-label="Mine grid control points"/);
  const c = P(mine(null, collars)); assert.match(c, /aria-label="Mine grid easting column"/); assert.match(c, /aria-label="Mine grid northing column"/); assert.match(c, /RMS/);
});
test("a saved mine grid is folded behind its pencil, with its figures and Remove", async () => {
  const tie = tieFromControlPoints(POINTS, 32755), s = (await panel("MineGridPanel"))(mine({ name: "North pit", tie }));
  assert.match(s, /data-level="ok">Tied to /); assert.match(s, /North pit/); assert.match(s, />3 points</); assert.ok(s.includes(tie.scale.toFixed(6))); assert.match(s, /Remove<\/button>/); assert.doesNotMatch(s, /<textarea/);
  assert.match(s, /gs-btn--primary"[^>]*>(?:(?!<button).)*Work on the mine grid…/); assert.doesNotMatch(s, /Save a tie first/); // #5304
  const no = (await panel("MineGridPanel"))(mine(null)); assert.match(no, /disabled="" aria-describedby="mine-grid-first"[^>]*>(?:(?!<button).)*Work on the mine grid…/); assert.match(no, /id="mine-grid-first"[^>]*>Save a tie first\./);
});
test("Project CRS: the state of the local grid under its name; the explanation is its tooltip", () => {
  const s = read("modules/CartographyModule.jsx");
  assert.match(s, /title="Project CRS" sub=\{project\.crsSet === false && project\.localGrid && \(tieOf\(project\) \? <small data-level="ok">\{tr\("Local grid, tied"\)\}/); assert.match(s, /<small title=\{tr\("Not tied to a CRS\. A tie \(optional\)/);
});
