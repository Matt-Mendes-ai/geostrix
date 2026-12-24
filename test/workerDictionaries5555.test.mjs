// TASKS.csv #5555 — worker builds leave the dictionaries out, and a worker sent the Spanish one still writes Spanish.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { workerNoDictionaries } from "../scripts/worker-no-dictionaries.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("in a worker build i18n.js reaches no dictionary, and only i18n.js is touched", () => {
  const out = workerNoDictionaries().transform(read("src/lib/i18n.js"), "C:\\app\\src\\lib\\i18n.js").code;
  assert.doesNotMatch(out, /locales\/\w+\.json"\)/);
  assert.equal((out.match(/Promise\.resolve\(\{ default: null \}\)/g) || []).length, 4);
  assert.equal(workerNoDictionaries().transform("x", "/app/src/lib/other.js"), null);
  assert.match(read("vite.config.js"), /worker: \{ format: "es", plugins: \(\) => \[workerNoDictionaries\(\)\] \}/);
});

test("no worker loads a language itself", () => {
  const src = new URL("../src/", import.meta.url);
  for (const f of readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith(".worker.js"))) assert.doesNotMatch(readFileSync(new URL(f.replaceAll("\\", "/"), src), "utf8"), /initLanguage|setLanguage/, f);
});

test("the explicit surface worker, sent the Spanish dictionary, answers in Spanish", async () => {
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(m) };
  try {
    await import("../src/lib/explicitSurface.worker.js");
    const es = JSON.parse(read("src/locales/es.json"));
    globalThis.self.onmessage({ data: { type: "lang", code: "es", dict: es } });
    globalThis.self.onmessage({ data: { id: 1, points: [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 10, z: 0 }], opts: { follow: true }, cut: false } });
    for (let i = 0; i < 100 && !sent.length; i++) await new Promise((r) => setTimeout(r, 20));
    assert.equal(sent[0]?.failed, es["Follow the terrain needs a terrain."]);
  } finally { delete globalThis.self; }
});
