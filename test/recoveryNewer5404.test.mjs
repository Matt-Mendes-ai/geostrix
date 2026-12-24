// TASKS.csv #5404 — the recovery offer said nothing when the project's saved file was written after the recovery copy, so Restore was the obvious choice over newer work.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const at = 1000000, files = new Map(); // path -> mtime
let content = null, asked = [];
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window.desktop = {
  autosaveRead: async () => ({ ok: true, content, mtime: at }),
  projectFileTimes: async (list) => { asked.push(list); return list.map((f) => files.get(f) ?? null); },
};
const { readRecovery } = await import("../src/lib/recoveryRead.js");
const copy = (extra) => JSON.stringify({ version: 1, project: { name: "Made up" }, autosavedAt: at, ...extra });
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const offer = async (extra, times) => { files.clear(); asked = []; for (const [f, t] of Object.entries(times)) files.set(f, t); content = copy(extra); return readRecovery(); };

test("the offer says which saved files were written after the copy", async () => {
  const bg = [{ name: "B", filePath: "C:/p/b.geostrix.json", payload: { project: { name: "B" } } }, { name: "C", filePath: "C:/p/c.geostrix.json", payload: { project: { name: "C" } } }];
  const found = await offer({ activeFilePath: "C:/p/a.geostrix.json", backgroundTabs: bg }, { "C:/p/a.geostrix.json": at + 60000, "C:/p/b.geostrix.json": at - 5, "C:/p/c.geostrix.json": at + 1 });
  assert.deepEqual(found.savedNewer, ["C:/p/a.geostrix.json", "C:/p/c.geostrix.json"]);
  assert.ok(found.data, "still offered");
});

test("an older, missing or unreachable file: the offer as before", async () => {
  assert.equal((await offer({ activeFilePath: "C:/p/a.geostrix.json" }, { "C:/p/a.geostrix.json": at - 1 })).savedNewer, undefined);
  assert.equal((await offer({ activeFilePath: "C:/p/gone.geostrix.json" }, {})).savedNewer, undefined);
  assert.equal((await offer({}, {})).savedNewer, undefined);
  assert.equal(asked.length, 0, "a copy with no file asks nothing");
});

test("a project the copy says was saved is compared too (#5632): its file may hold newer work than the copy", async () => {
  const found = await offer({ activeFilePath: "C:/p/a.geostrix.json", activeDirty: false, backgroundTabs: [{ name: "B", payload: { project: { name: "B" } } }] }, { "C:/p/a.geostrix.json": at + 60000 });
  assert.deepEqual(found.savedNewer, ["C:/p/a.geostrix.json"]);
  assert.equal(found.data.activeDirty, true);
});

test("a check that throws leaves the offer as before", async () => {
  const was = window.desktop.projectFileTimes;
  window.desktop.projectFileTimes = async () => { throw new Error("no"); };
  try { const found = await offer({ activeFilePath: "C:/p/a.geostrix.json" }, {}); assert.ok(found.data); assert.equal(found.savedNewer, undefined); } finally { window.desktop.projectFileTimes = was; }
});

test("wiring: the main process answers times only, the button opens through the file dialog, and it is the first choice", () => {
  const main = read("electron/main.js"), app = read("src/App.jsx");
  assert.match(main, /ipcMain\.handle\("project-file-times"/);
  assert.match(main, /defaultPath: typeof defaultPath === "string" \? defaultPath : undefined/);
  assert.match(read("electron/preload.js"), /projectFileTimes: \(files\) => ipcRenderer\.invoke\("project-file-times", files\)/);
  assert.match(app, /openFile\(\{ filters: [^)]*defaultPath: file \}\)/);
});
