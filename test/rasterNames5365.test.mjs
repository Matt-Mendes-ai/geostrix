// TASKS.csv #5365 — a raster's name read "…m)" (the start it shares with its own filtered copy was dropped), and a long suffix, kept whole, spilled under the
// opacity slider. A name that another one extends is not cut; both parts of a name can shrink; a narrow row puts its buttons on a second line.
import { moved } from "./helpers/panelSource.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { buildSync } from "esbuild";
import { sharedHead, sharedHeads } from "../src/lib/middleName.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(path.join(here, "..", "src", f), "utf8");

test("a name that another extends keeps its start; siblings still drop what they share", () => {
  const base = "SYN Bouguer anomaly (100 m)", vd = `${base} — First vertical derivative (1VD)`, tilt = `${base} — Tilt derivative`, idw = "SYN gravity stations IDW 200 m";
  assert.equal(sharedHead([base, vd]), "", "dropping their shared start left 'm)'");
  const h = sharedHeads([base, vd, idw]);
  for (const n of [base, vd]) assert.ok(n.slice(h.get(n).length).startsWith("Bouguer") || h.get(n) === "", `${n} -> ${h.get(n)}`);
  assert.equal(sharedHead([vd, tilt]), `${base} — `, "two products of one grid show what differs");
});

test("the name never spills out of its box, and reads in its own direction", async () => {
  const out = path.join(here, ".middleName5365.tmp.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "MiddleName.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], logLevel: "silent" }).outputFiles[0].text);
  try {
    const MiddleName = (await import(pathToFileURL(out).href)).default;
    const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
    const html = renderToStaticMarkup(React.createElement(MiddleName, { name: "SYN Bouguer anomaly (100 m) — First vertical derivative (1VD)" }));
    const spans = [...html.matchAll(/<span[^>]*style="([^"]*)"/g)].map((m) => m[1]);
    assert.match(html, /^<span title="SYN Bouguer anomaly \(100 m\) — First vertical derivative \(1VD\)" dir="auto"/);
    assert.match(spans[0], /overflow:hidden/, "the box clips");
    const [head, tail] = spans.slice(-2);
    assert.match(head, /min-width:\d+ch/, "the start stays readable");
    assert.match(tail, /text-overflow:ellipsis/);
    assert.match(tail, /min-width:0/);
    assert.doesNotMatch(tail, /flex-shrink:0/, "the end can shrink too");
    // #5948 — seven zeros are wider than "Prospec": the name read "Prospec  ts 2026", with a gap, though all of it had room
    const short = /min-width:(\d+)ch/.exec(renderToStaticMarkup(React.createElement(MiddleName, { name: "Prospects 2026" })))?.[1];
    assert.ok(Number(short) <= 5, `a start of seven letters keeps at most five zeros of room, not ${short}`);
  } finally { (await import("node:fs")).rmSync(out, { force: true }); }
});

test("both raster rows put their buttons on a second line when the name gets too narrow", () => {
  assert.match(src("components/RasterCard.jsx"), /data-raster-head=""/);
  assert.match(src("modules/viewer/RastersTerrainSection.jsx"), /label=\{<MiddleName [^\n]*<ListRow|<ListRow [^\n]*label=\{<MiddleName /); // #5945: the row holds the name, the eye and the arrow; its buttons are in its card
  // #5706 — the Maps card's buttons are always their own row under the name, and it wraps
  assert.match(moved("RasterModule"), /<\/div>[\s\S]*<OpacityRow [^\n]*\n\s*<Squares items=/); // #5948: the shared squares
  assert.match(src("styles/app.css"), /\.sp-squares--wrap \{ display: flex; flex-wrap: wrap; \}/);
});
