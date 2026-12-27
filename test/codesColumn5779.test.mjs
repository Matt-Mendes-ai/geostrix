// TASKS.csv #5779 group 17 (Matt, 2026-12-27: "build all five as drawn") — Modelling codes in one column: the list, then Pick, Box, Number and Body, one open at a time.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-codes5779-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const out = path.join(dir, "mc.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/components/ModellingCodesPane.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx" } }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), { default: Pane } = await import(pathToFileURL(out).href);

const names = ["DAC", "AND", "BAS", "TUFF", "SST", "RHY", "GRAN", "OB", "DYKE", "C10", "C11", "C12", "C13", "C14"];
const litho = [...names.map((v, k) => ({ hole_id: "H1", from: k * 10, to: k * 10 + 10, value: v })), { hole_id: "H2", from: 0, to: 5, value: "C14" }];
const off = () => {};
const draw = (more = {}) => renderToStaticMarkup(React.createElement(Pane, { litho, modellingCodes: { codes: [], assign: {}, ties: [] }, setModellingCodes: off, groupOf: null, defaultRole: (n) => (n === "DYKE" ? "cross-cutting" : "stratigraphic"),
  pickMode: false, setPickMode: off, selected: null, setSelected: off, connectFrom: null, setConnectFrom: off, askPrompt: off, unitBody: { iso: 0.5, search: 0, cell: 0, reachLimit: true }, setUnitBody: off, onBuildBody: off, view: null, ...more }));
const squares = (html) => [...html.matchAll(/data-square="(\w+)"[^>]*aria-expanded="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`);
const words = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

test("opened: the list in view, the four jobs shut, the two counts, no gold button", () => {
  const html = draw();
  assert.deepEqual(squares(html), ["pick false", "box false", "number false", "body false"]);
  assert.ok(words(html).includes("Codes, youngest first") && !html.includes("data-more-list"));
  assert.match(words(html), /Re-coded 0 Connections 0/);
  assert.ok(!html.includes("gs-btn--primary"));
  assert.ok(!html.includes('role="tablist"'), "no steps");
});

test("while a job is open the list is one line, and only its own card shows", () => {
  const html = draw({ pickMode: true });
  assert.deepEqual(squares(html), ["pick true", "box false", "number false", "body false"]);
  assert.ok(html.includes("data-more-list") && words(html).includes(`Codes (${names.length})`));
  assert.ok(words(html).includes("Click an interval on a hole.") && !words(html).includes("Re-coded"));
});

test("a picked interval: where it is, what was logged, its code; 'set by you' only when it is; the card stays when Pick is stopped", () => {
  const selected = litho[0], plain = words(draw({ pickMode: true, selected }));
  assert.match(plain, /H1 0\.0–10\.0 m .*Logged as DAC .*Modelling code .*Connect As logged/);
  assert.ok(!plain.includes("(set by you)"));
  const mine = draw({ selected, modellingCodes: { codes: [{ name: "DAC1" }], assign: { "H1|0|10|DAC": "DAC1", "H1|0|10": "DAC1" }, ties: [] } });
  assert.deepEqual(squares(mine)[0], "pick false", "not lit: the 3D view does not listen");
  assert.ok(words(mine).includes("Logged as DAC"));
  assert.ok(words(draw({ pickMode: true, selected, connectFrom: selected })).includes("Click the matching interval in another hole (gets DAC)…"));
});

test("short words with two senses do not show the note for their translators", () => {
  for (const html of [draw(), draw({ pickMode: true, selected: litho[0] })]) assert.ok(!/\[(interval|drag)\]/.test(html));
});

test("a role nobody set and no rule gave is marked as assumed", () => {
  const html = draw();
  assert.match(html, /<select[^>]*aria-label="Role of C10"[^>]*data-assumed="true"/);
  assert.doesNotMatch(html.match(/<select[^>]*aria-label="Role of DYKE"[^>]*>/)[0], /data-assumed/);
});

test("Correlation > Intervals: the same jobs, no list and no Body", () => {
  const html = draw({ focus: "correlate" });
  assert.deepEqual(squares(html), ["pick false", "box false", "number false"]);
  assert.ok(!html.includes("Role of ") && !html.includes("data-step-pane"));
  assert.ok(words(html).includes("Hole-to-hole correlation:"));
});

test("the four languages have the new words, and none keeps the note", () => {
  for (const l of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(readFileSync(path.join(root, `src/locales/${l}.json`), "utf8"));
    for (const k of ["Pick [interval]", "Box [drag]", "Connect [interval]", "Codes, youngest first", "Give them a code", "Number {code}"]) assert.ok(d[k] && !d[k].includes("["), `${l}: ${k}`);
  }
});
