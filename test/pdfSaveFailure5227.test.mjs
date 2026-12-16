// TASKS.csv #5227 — a PDF that cannot be written is said in plain words (not Electron's IPC wrapper), a cancelled dialog leaves no note, and
// the pop-out section window reports its exports too.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

let answer;
const seen = [];
globalThis.window = { desktop: { exportPDF: async (o) => { assert.equal("quiet" in o, false); return answer(); } }, dispatchEvent: (e) => seen.push(e.detail) };
globalThis.CustomEvent ??= class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
const { savePDF } = await import("../src/lib/desktop.js");
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#5227 a failed write resolves with the system's message and announces it", async () => {
  answer = () => { throw new Error("Error invoking remote method 'export-pdf': Error: EPERM: operation not permitted"); };
  seen.length = 0;
  assert.deepEqual(await savePDF("a.pdf"), { ok: false, error: "EPERM: operation not permitted" });
  assert.deepEqual(seen, [{ ok: false, filePath: null, error: "EPERM: operation not permitted", name: "a.pdf" }]);
});

test("#5227 a caller that reports for itself gets no second notice; cancel announces nothing", async () => {
  seen.length = 0;
  answer = () => { throw new Error("disk full"); };
  assert.equal((await savePDF("a.pdf", { quiet: true })).error, "disk full");
  answer = () => ({ ok: false });
  assert.deepEqual(await savePDF("a.pdf"), { ok: false });
  assert.deepEqual(seen, []);
});

test("#5227 Layout words the failure and clears 'Preparing' on cancel; the section window has the notice", () => {
  const layout = read("src/modules/LayoutModule.jsx");
  assert.match(layout, /quiet: true/);
  assert.match(layout, /res\?\.error \? \{ text: tr\("\{file\} was not saved: \{error\}", \{ file: name, error: res\.error \}\), error: true \} : null/);
  assert.match(read("src/components/SectionTabs.jsx"), /<ExportToast \/>/);
});
