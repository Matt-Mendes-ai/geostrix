// TASKS.csv #4844 — an answered cancel is not a cancelled model, and a cancelled one that is still stopping is not offered "Cancel it"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runJob } from "../src/lib/geomlAddon.js";

const addon = (cancel, start = { status: 200, body: { id: "j" } }) => {
  globalThis.fetch = async (url, opts = {}) => {
    const r = url.endsWith("/cancel") ? cancel : opts.method === "POST" ? start : new Error("timeout");
    if (r instanceof Error) throw Object.assign(r, { name: "TimeoutError" });
    return { ok: r.status < 400, status: r.status, json: async () => r.body };
  };
};
const lost = () => runJob("grade", {}, null, null, { pollMs: 1 });

test("#4844 lost contact: said cancelled only when the add-on said so", async () => {
  addon({ status: 200, body: { cancelled: true } });
  await assert.rejects(lost(), /model cancelled/);
  addon({ status: 200, body: { cancelled: false } });
  await assert.rejects(lost(), /model ended/);
  addon(new Error("timeout"));
  await assert.rejects(lost(), /may be running/);
});

test("#4844 Cancel from the panel that does not reach the add-on says so", async () => {
  addon(new Error("timeout"));
  const ctrl = new AbortController();
  // cancelled once the job has started (#5066: a signal cancelled before the start starts no job at all)
  const f = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => { const r = await f(url, opts); if (opts.method === "POST" && !String(url).endsWith("/cancel")) ctrl.abort(); return r; };
  await assert.rejects(runJob("grade", {}, null, ctrl.signal, { pollMs: 1 }), /may still be running/);
});

test("#4844 a cancelled model still stopping: no Cancel it", async () => {
  addon(null, { status: 409, body: { detail: "stopping", job: { id: "old", state: "cancelled" } } });
  await assert.rejects(lost(), (e) => !e.busyJobId && /Still cancelling/.test(e.message));
  const pane = readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(pane, /r\?\.cancelled === false \? notice\("geoML: it had already ended\."\)/);
});
