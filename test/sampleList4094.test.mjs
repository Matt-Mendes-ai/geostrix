// TASKS.csv #4094 — the sample table's behaviour and its pinned set: filtering (several icons narrow), search, every sample reachable, the accessible and keyboard
// wiring (static table; every icon named; a row is selectable by arrow keys, Enter / double-click opens), one button under the table, and the 1366x768 layout rule (the table scrolls
// inside the card, the gold button stays below it).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SAMPLE_ICONS, SAMPLE_CONTENTS, sampleListFor, filterSampleRows } from "../src/lib/sampleCards.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const { rows } = sampleListFor("view");
const ids = (r) => r.map((x) => x.id).sort();

test("no filter shows every sample; each sample holds at least one icon; the icons together reach every sample", () => {
  assert.equal(filterSampleRows(rows, new Set(), "").length, rows.length);
  for (const r of rows) assert.ok(SAMPLE_ICONS.some((k) => r.has[k]), `${r.id}: no icon`);
  const reached = new Set(SAMPLE_ICONS.flatMap((k) => filterSampleRows(rows, new Set([k]), "").map((r) => r.id)));
  assert.deepEqual([...reached].sort(), ids(rows));
});

test("several icons narrow (AND): Holes + Geophysics is the drilled samples with a survey, grid or downhole log; Mapping + Terrain the mapped ones with a terrain", () => {
  assert.deepEqual(ids(filterSampleRows(rows, new Set(["holes", "geophysics"]), "")), ["gsq_altia_south", "gsq_black_mountain", "gsq_carbo_creek", "gsq_cloncurry", "gsq_edinburgh_park", "qld_century", "silvertip", "wa_iron", "wa_uranium", "woodjam"].filter((id) => rows.some((r) => r.id === id)).sort());
  const mt = ids(filterSampleRows(rows, new Set(["mapping", "terrain"]), ""));
  assert.deepEqual(mt, ["mount_raymond", "perk", "qc_rouyn_noranda"]);
  assert.deepEqual(filterSampleRows(rows, new Set(["geophysics", "mapping", "terrain", "holes", "assays", "surface"]), ""), [], "no sample holds all six");
});

test("the search reads the name, the style and the facts, case-insensitively", () => {
  assert.deepEqual(ids(filterSampleRows(rows, new Set(), "MACPASS")), ["yk_macpass"]);
  assert.ok(filterSampleRows(rows, new Set(), "gamma").some((r) => r.id === "wa_uranium"));
  assert.ok(filterSampleRows(rows, new Set(), "uranium").some((r) => r.id === "wa_uranium"));
  assert.equal(filterSampleRows(rows, new Set(), "  ").length, rows.length);
  assert.equal(filterSampleRows(rows, new Set(["holes"]), "gold").every((r) => r.has.holes), true);
});

test("Rouyn-Noranda is a Holes row with logs (#5456), and a sample with no assays says so by its missing icon", () => {
  const rn = rows.find((r) => r.id === "qc_rouyn_noranda");
  assert.ok(rn.has.holes.files.includes("litho.csv") && !rn.has.holes.traces && !rn.has.assays);
  assert.ok(filterSampleRows(rows, new Set(["holes"]), "").some((r) => r.id === "qc_rouyn_noranda"));
});

test("the component: a static table, every icon named, rows selectable and openable by keyboard, one button under the table", () => {
  const c = read("../src/modules/viewer/SampleList.jsx");
  assert.doesNotMatch(c, /react-window|useVirtualRows|react-virtual|<DataGrid/, "no heavy component");
  assert.match(c, /<table role="grid" aria-label=\{tr\("Samples"\)\}/);
  assert.match(c, /<svg role=\{decorative \? undefined : "img"\} aria-label=\{decorative \? undefined : label\}/); assert.match(c, /\{!decorative && <title>\{label\}<\/title>\}/); // every table icon: a tooltip and an accessible name
  assert.match(c, /<Icon k=\{k\} label=\{L\[k\]\} decorative size=\{16\} \/>\{L\[k\]\}/); // a chip says its name in text: its icon is not read twice
  assert.match(c, /aria-pressed=\{on\.has\(k\)\}/); // a filter chip is a toggle
  assert.match(c, /role="row" aria-selected=\{isSel\} tabIndex=\{isSel \? 0 : -1\}/); // roving tabindex: one row in the tab order
  for (const key of ["ArrowDown", "ArrowUp", "Home", "End", "Enter"]) assert.ok(c.includes(`"${key}"`), key);
  assert.match(c, /onClick=\{\(\) => setSel\(r\.id\)\} onDoubleClick=\{\(\) => open\(r\)\}/);
  assert.equal((c.match(/gs-btn--primary/g) || []).length, 0); // #5706: the gold one is New project
  assert.match(c, /Download and open \{name\} \(\{n\} MB\)/);
  assert.match(c, /<bdi>\{r\.name\}<\/bdi>/); assert.match(c, /<bdi>\{r\.facts\}<\/bdi>/); // Arabic: Latin names and numbers keep their order inside a right-to-left row
});

test("the layout (#5706): the table scrolls inside its card and gives up height first, the button follows it and does not shrink, the width of the view decides the columns", () => {
  const e = read("../src/modules/viewer/StartScreen.jsx"), c = read("../src/modules/viewer/SampleList.jsx"), css = read("../src/styles/app.css");
  assert.match(e, /className="ge-card gs-start-card gs-start-yours"/); assert.match(e, /className="ge-card gs-start-card gs-start-samples"/);
  assert.match(c, /overflow: "auto", minHeight: "calc\(var\(--font-size-base\) \* 9\)", flex: "1 10000 auto"/); // the table's own scroller
  assert.match(c, /flex: "0 1 auto"/); // #5716: the credit text gives way after it, and never under the button
  const tableAt = c.indexOf("<table"), btnAt = c.indexOf('className="gs-btn" data-sample-open=""');
  assert.ok(btnAt > tableAt && c.slice(btnAt).includes('flex: "none"'), "the button follows the table and does not shrink");
  assert.match(css, /\.gs-start \{[^}]*container-type: size;/);
  assert.match(css, /@container \(max-width: 1150px\) \{ \.gs-col-facts \{ display: none; \} \.gs-facts-line \{ display: inline; \} \}/); // Contents on wide views; said under the table otherwise
  assert.match(css, /\*:has\(> \.gs-start\) > \.gs-view-tools \{ display: none !important; \}/); // #5716: no view buttons over the close button
});

test("every sample card the app offers has its contents (a new one fails here until it is added)", () => {
  for (const mode of ["view", "surface"]) for (const r of sampleListFor(mode).rows) assert.ok(SAMPLE_CONTENTS[r.id], r.id);
});

test("#5706 under the table: one line of facts and the credit, the sample's whole account under More; the filters are one height", () => {
  const c = read("../src/modules/viewer/SampleList.jsx"), css = read("../src/styles/app.css");
  assert.match(c, /<div data-sample-credit=""><bdi dir="ltr">\{SAMPLE_CREDITS\[cur\.id\]\}<\/bdi><\/div><MoreFold key=\{cur\.id\}/);
  // every sample with its own source has a credit, GeoMet apart: its line stays in view because it says the holes are reconstructed
  const ids = [...read("../src/lib/sampleCards.js").match(/const SOURCE_LINE = \{[\s\S]*?\n\};/)[0].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).filter((id) => id !== "geomet");
  const credits = c.match(/export const SAMPLE_CREDITS = \{[\s\S]*?\n\};/)[0];
  for (const id of [...ids, "harry", "perk", "woodjam"]) assert.match(credits, new RegExp(`\\b${id}: `), id);
  for (const n of ["A122506", "A124711", "A77713", "A91581", "A87304", "A119232"]) assert.ok(credits.includes(`waCredit("${n}")`), n);
  assert.match(c, /OGL = "Contains information licensed under the Open Government Licence – Canada\."/);
  assert.match(css, /\.gs-sample-chips \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); grid-auto-rows: 1fr;/);
});
