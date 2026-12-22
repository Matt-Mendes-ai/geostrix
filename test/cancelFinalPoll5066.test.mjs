// TASKS.csv #5066 (audit 36, GS-412) — runJob looked at the cancel signal only at the top of each poll: a Cancel during the last status call
// or during the result download still returned the result (and the panel published it), and a signal cancelled before the start still
// started a job. It now checks before submitting, after each awaited call and before returning; the panel checks after the add-on starts and
// before it publishes. Stand-in fetches, no add-on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runJob } from "../src/lib/geomlAddon.js";

function addon({ onStatus, onResult } = {}) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, "");
    calls.push(`${opts.method || "GET"} ${path}`);
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (path.endsWith("/cancel")) return ok({ cancelled: false });
    if (opts.method === "POST") return ok({ id: "j1" });
    if (path.endsWith("/result")) { await onResult?.(); return ok({ kind: "grade", blocks: {} }); }
    await onStatus?.();
    return ok({ state: "done", progress: 1 });
  };
  return calls;
}

test("a Cancel during the last status call: no result", async () => {
  const ctrl = new AbortController();
  addon({ onStatus: () => ctrl.abort() });
  await assert.rejects(runJob("grade", {}, null, ctrl.signal, { pollMs: 1 }), /Cancelled/);
});

test("a Cancel during the result download: no result", async () => {
  const ctrl = new AbortController();
  addon({ onResult: () => ctrl.abort() });
  await assert.rejects(runJob("grade", {}, null, ctrl.signal, { pollMs: 1 }), /Cancelled/);
});

test("cancelled before the start: no job is started", async () => {
  const ctrl = new AbortController();
  ctrl.abort();
  const calls = addon();
  await assert.rejects(runJob("grade", {}, null, ctrl.signal, { pollMs: 1 }), /Cancelled/);
  assert.equal(calls.filter((c) => c.startsWith("POST /v1/jobs") && !c.endsWith("/cancel")).length, 0, calls.join("; "));
});

test("not cancelled: the result as before", async () => {
  addon();
  assert.deepEqual(await runJob("grade", {}, null, new AbortController().signal, { pollMs: 1 }), { kind: "grade", blocks: {} });
});

test("the panel checks after the add-on starts and before publishing", () => {
  const s = readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  const run = s.slice(s.indexOf("const run = async (label, kind, params, onResult, twice = false) => {"), s.indexOf("const note = `${await onResult(res, pj, again)}"));
  assert.ok((run.match(/ctrl\.signal\.aborted\) throw new Error\("Cancelled\."\)/g) || []).length >= 2, "after addonReady and after runJob");
});
