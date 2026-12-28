// TASKS.csv #5779 (group 8 check) — the ± rows of the DC / IP panels: with Larger text the two number boxes covered the end of "Chargeability ±",
// and a typed 12.5 was cut in the % box at every text size. Measured in the app's own font: 256 px of panel, the names of all five languages.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-rows5779-")), out = path.join(dir, "tiles.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src", "components", "tileParts.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".js": "jsx" }, external: ["react", "react-dom", "react/jsx-runtime"] }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { RowPick } = await import(pathToFileURL(out).href);

const css = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
const es = JSON.parse(readFileSync(new URL("../src/locales/es.json", import.meta.url), "utf8"));

test("the name of a ± row is never narrower than its longest word, and its boxes grow with the text", () => {
  const row = css.match(/^\.cp-err \{[^}]*grid-template-columns: ([^;]+);/m)?.[1];
  assert.match(row, /^minmax\(min-content, 1fr\) /);
  // a box has a 1 px edge and 5 px on each side, 2 px before its unit; a bold digit is under 0.6 of its size, a unit's letter 0.62 of the small size
  const [pct, floor] = [...row.matchAll(/var\(--font-size-base\) \* ([\d.]+) \+ (\d+)px/g)].map((m) => [Number(m[1]), Number(m[2])]);
  for (const bump of [0, 2, 4]) {
    const base = 12 + bump, small = 10 + bump, inside = ([k, px]) => base * k + px - 14;
    assert.ok(inside(pct) >= base * 1.85 + small * 0.85, `12.5 % at +${bump}`);
    assert.ok(inside(floor) >= base * 2.05 + small * 3, `0.05 ohm·m at +${bump}`);
  }
});

test("in a panel that is narrow for its text size the name goes above its boxes", () => {
  // em is the panel's own small text (11 / 13 / 15 px): 198 / 234 / 270 px, so at the usual 256 px only Larger text moves it
  const em = Number(css.match(/@container \(max-width: ([\d.]+)em\) \{ \.cp-err \{ grid-template-columns: 1fr 1fr; \} \.cp-err > span \{ grid-column: 1 \/ -1; \} \}/)?.[1]);
  assert.ok(em * 13 < 256 && em * 15 > 256, String(em));
  assert.match(readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8"), /<div className="ge-dcip" ref=\{paneRef\} data-tiles="" style=\{\{ fontSize: "var\(--font-size-sm\)" \}\}>/);
});

test("the line's name over a result keeps to one line: the tabs go below it when both do not fit", () => {
  // French, Larger text, a 1024 px window: "L7783800" stood on three lines
  assert.match(css, /^\.cp-bar \{[^}]*flex-wrap: wrap;/m);
  assert.match(css, /^\.cp-bar > b \{ flex: 1 0 auto; max-width: 100%;/m);
});

test("Spanish says IP, as everywhere else in the app, never PI", () => {
  assert.deepEqual(Object.values(es).filter((v) => /\bPI\b/.test(v)), []);
});

const pick = (value, ...options) => renderToStaticMarkup(React.createElement(RowPick, { value, onChange() {}, "aria-label": "Magnetization" }, options.map((o) => o && React.createElement("option", { key: o[0], value: o[0] }, o[1]))));

test("a list in a Fine-tune or Columns row shows its whole choice in words that may wrap, with the ordinary list over them", () => {
  const html = pick("scalar", ["scalar", "Induced (susceptibility)"], null, ["vector", "Remanence possible (vector, slower)"]);
  assert.match(html, /<span aria-hidden="true">Induced \(susceptibility\)<\/span>/);
  assert.match(html, /<select aria-label="Magnetization"><option value="scalar" selected="">/);
  assert.match(pick("gone", ["", "Choose…"], ["a", "A"]), /<span aria-hidden="true">Choose…<\/span>/); // a value the list does not hold: the list shows its first line, so do the words
  assert.match(css, /^\.cp-pick > span \{[^}]*white-space: normal;/m);
  assert.match(css, /^\.cp-pick \{[^}]*flex: 1 1 0; min-width: min-content; max-width: 100%;/m);
  for (const f of ["DcipPanel", "InversionPanel"]) {
    const src = readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8");
    assert.equal(src.match(/<RowPick /g).length, 6, f);
    assert.deepEqual((src.match(/<select [^\n]*/g) || []).filter((s) => !/octree\.maxFactor/.test(s)), [], f); // ×1, ×2, ×4, ×8 only
  }
});

test("the survey date is not cut by its calendar, and a button's picture keeps its size beside a long name", () => {
  assert.match(css, /^\.cp \.tl-box:has\(> input\[type="date"\]\) \{ padding: 0 2px 0 5px; \}/m);
  assert.match(css, /^\.cp \.tl-two:has\(input\[type="date"\]\) \{ grid-template-columns: repeat\(auto-fit, /m);
  assert.match(css, /^\.cp \.gs-btn > svg \{ flex-shrink: 0; \}/m);
});

test("Merge names the property in the user's language, and keeps IP in capitals", () => {
  const src = readFileSync(new URL("../src/components/DcipMergePanel.jsx", import.meta.url), "utf8");
  const small = src.match(/tr\("Merge \{label\} lines", \{ label: tr\(KINDS\[kind\]\.label\)\.replace\((\/[^ ]+\/u), \(c\) => c\.toLowerCase\(\)\) \}\)/)[1]; // it was the English word in every language
  const re = new RegExp(small.slice(1, -2), "u"), low = (s) => s.replace(re, (c) => c.toLowerCase());
  assert.deepEqual(["Chargeability", "IP phase", es.Chargeability, es["IP phase"]].map(low), ["chargeability", "IP phase", "cargabilidad", "fase IP"]);
});

test("a four-digit search radius has room beside its unit with Larger text", () => {
  const gap = Number(css.match(/^\.cp \.tl-box--step \{ gap: (\d+)px; \}/m)?.[1]), button = Number(css.match(/^\.cp \.tl-box--step > button \{ width: (\d+)px; \}/m)?.[1]);
  // 256 px of panel: two boxes of 113 px, a 1 px edge and 3 px each side; "1245" is 2.35 of its size in bold, "m" under 0.9 of the small one, 4 px between
  assert.ok(113 - 8 - 2 * button - 2 * gap - 4 >= 16 * 2.35 + 15 * 0.9 - 0.5, String([gap, button]));
});

test("where the Earth's field came from is said in the user's language; the record keeps its English words", () => {
  const src = readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  const saved = src.match(/source: `(IGRF-14 for [^`]*)`/)[1].replace("${field.date}", "2008-07-01").replace("${lat.toFixed(3)}, ${lon.toFixed(3)}, ${Math.round(hKm * 1000)} m", "-20.001, 147.612, 134 m");
  const re = new RegExp(src.match(/const igrfSaid = \/(.+)\/\.exec\(field\.source/)[1]);
  assert.deepEqual(re.exec(saved)?.slice(1), ["2008-07-01", "-20.001, 147.612, 134 m"]);
  assert.match(src, /tr\("Source: \{source\}", \{ source: sourceShown \}\)/);
  assert.match(src, /source: field\.source \|\| "entered by user"/); // the metadata
  for (const l of ["es", "fr", "pt", "ar"]) {
    const said = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    assert.ok(said.entered && /\{date\}[^]*\{place\}/.test(said["IGRF-14 for {date} at {place} (survey centre)"]), l);
  }
});
