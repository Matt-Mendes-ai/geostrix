// TASKS.csv #5972 — Evidence overlay: which holes a "Distance to drilling" row measures from (#3439) is saved with the project. The real pane over the real store,
// saved and opened again from the file's text. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const B = await buildStore('export { default as Pane } from "./src/components/EvidenceOverlayPane.jsx";');
globalThis.document ??= { activeElement: null, body: {}, documentElement: {}, createElement: () => ({}), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
const LABEL = "Holes this card measures from", ALL = "\u0000all";
const holes = Array.from({ length: 8 }, (_, i) => ({ hole_id: `H${i}`, x: 500000 + 100 * i, y: 6000000 + 40 * (i % 3), z: 300, total_depth: 100, attrs: { Type: i < 4 ? "RC" : "DD" } }));
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

async function app() {
  const v = await mount(B), host = (f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n));
  let text; globalThis.desktop.saveFileTo = async (o) => { text = o.content; return { ok: true, filePath: o.filePath }; }; globalThis.desktop.saveFile = async (o) => { text = o.content; return { ok: true, filePath: "C:/x/a.geostrix.json" }; };
  const evt = (value) => ({ target: { value, tagName: "OPTION" }, currentTarget: { value }, preventDefault() {}, stopPropagation() {} });
  const a = {
    v, host, select: () => host((p, n) => n.type === "select" && p["aria-label"] === LABEL)[0], rows: () => host((p) => p["data-evidence-card"] != null).length,
    pane: async (on = true) => { v.put(() => (on ? React.createElement(B.Pane, { onClose() {} }) : null)); await wait(250); },
    press: async (re) => { const b = host((p, n) => n.type === "button" && re.test(p["aria-label"] || words(n)))[0]; assert.ok(b, `${re} in ${words(v.root).slice(0, 400)}`); b.props.onClick(evt()); await wait(); },
    add: async (value) => { const list = () => host((p, n) => n.type === "select" && p["aria-label"] === "Add evidence")[0]; if (!list()) await a.press(/Add evidence/); list().props.onClick(evt(value)); await wait(120); },
    pick: async (value) => { a.select().props.onChange(evt(value)); await wait(120); },
    save: async () => { text = null; const r = await v.s.saveProject(); assert.ok(r.ok, JSON.stringify(r)); return JSON.parse(text); },
    open: async (p) => { await v.s.openProject({ ok: true, content: JSON.stringify(p), filePath: "C:/x/b.geostrix.json", name: "b.geostrix.json" }); await until(() => v.s.collars.length === holes.length && !v.s.projectLoading, "the project"); await wait(120); },
  };
  return a;
}
const openRow = async (a) => { if (!a.select()) await a.press(/^Distance to drilling/); };

test("the choice is there after a save and reopen, and opening the pane again writes nothing", async () => {
  const a = await app(); a.v.s.setCollars(holes); await wait(); await a.pane(); await a.add("drilled"); assert.equal(a.rows(), 1);
  await openRow(a); await a.pick("Type=RC"); assert.equal(a.select().props.value, "Type=RC");
  const file = await a.save(); await a.pane(false); await a.open(file); const was = a.v.s.evidenceOverlay;
  await a.pane(); assert.equal(a.rows(), 1); await openRow(a); assert.equal(a.select().props.value, "Type=RC");
  assert.equal(a.v.s.evidenceOverlay, was, "nothing written by opening it");
  await a.pick(ALL); assert.equal(JSON.stringify((await a.save()).evidenceOverlay).includes("hpick"), false, "all holes: as an older file");
});

test("a project of an older version measures from all holes and is not changed by opening it", async () => {
  const a = await app(); a.v.s.setCollars(holes); await wait(); await a.pane(); await a.add("drilled"); const file = await a.save();
  for (const l of file.evidenceOverlay.layers) assert.equal("hpick" in l, false);
  await a.pane(false); await a.open(file); const was = a.v.s.evidenceOverlay; await a.pane(); await openRow(a);
  assert.equal(a.select().props.value, ALL); assert.equal(a.v.s.evidenceOverlay, was);
});
