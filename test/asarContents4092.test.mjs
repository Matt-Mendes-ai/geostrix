// TASKS.csv #4092 — the first Linux CI run found AI App Access failing in a packaged app with "Cannot find module './mcpToolDefs.json'": the tool list was not inside app.asar. Two
// guards: the package-content check every smoke test now runs (scripts/asar-contents.mjs), and a tool-list loader that also looks in resources/.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { packageProblems } from "../scripts/asar-contents.mjs";

const require = createRequire(import.meta.url);
const asar = require("@electron/asar");
const { loadToolDefs } = require("../electron/mcpProtocol.js");

function fixture({ asarFiles, resourceFiles = [], extra = [{ from: "electron/defs.json", to: "defs.json" }] }) {
  const root = mkTemp(path.join(os.tmpdir(), "gs-asar-4092-"));
  const repo = path.join(root, "repo"), app = path.join(root, "app"), res = path.join(root, "resources");
  fs.mkdirSync(path.join(repo, "electron"), { recursive: true }); fs.mkdirSync(res, { recursive: true });
  fs.writeFileSync(path.join(repo, "package.json"), JSON.stringify({ build: { extraResources: extra } }));
  for (const f of ["main.js", "defs.json"]) fs.writeFileSync(path.join(repo, "electron", f), "x");
  for (const f of asarFiles) { fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true }); fs.writeFileSync(path.join(app, f), "x"); }
  for (const f of resourceFiles) fs.writeFileSync(path.join(res, f), "x");
  return { root, repo, res, make: async () => { await asar.createPackage(app, path.join(res, "app.asar")); } };
}
const check = async (opts) => { const fx = fixture(opts); try { await fx.make(); return packageProblems({ asarPath: path.join(fx.res, "app.asar"), resourcesDir: fx.res, repoDir: fx.repo }); } finally { fs.rmSync(fx.root, { recursive: true, force: true }); } };

test("a package with every electron/ file in the asar passes; a copy in resources/ stands in for a file left out of it", async () => {
  assert.deepEqual(await check({ asarFiles: ["electron/main.js", "electron/defs.json", "dist/index.html"], resourceFiles: ["defs.json"] }), []);
  assert.deepEqual(await check({ asarFiles: ["electron/main.js", "electron/defs.json", "dist/index.html"] }), ["resources/defs.json (copied from electron/defs.json) is missing"], "in the asar but the copy the PowerShell bridge reads is not in resources/");
  assert.deepEqual(await check({ asarFiles: ["electron/main.js", "dist/index.html"], resourceFiles: ["defs.json"] }), [], "the json is only in resources/, where package.json copies it");
});

test("what the Linux run showed: a file missing from the asar and from resources/ is named", async () => {
  const p = await check({ asarFiles: ["electron/main.js", "dist/index.html"] });
  assert.equal(p.length, 2, p.join(" | "));
  assert.ok(p.some((x) => /electron\/defs\.json is not in app\.asar and resources\/defs\.json is missing too/.test(x)));
  assert.ok(p.some((x) => /resources\/defs\.json \(copied from electron\/defs\.json\) is missing/.test(x)));
});

test("a script that is not in the asar fails even if resources/ has a file of that name; a blank-window package fails; so does a file nothing copies", async () => {
  assert.ok((await check({ asarFiles: ["electron/defs.json", "dist/index.html"], resourceFiles: ["defs.json", "main.js"] })).some((x) => /electron\/main\.js is not in app\.asar \(the main process cannot require it\)/.test(x)));
  assert.ok((await check({ asarFiles: ["electron/main.js", "electron/defs.json"] })).some((x) => /dist\/index\.html/.test(x)));
  assert.ok((await check({ asarFiles: ["electron/main.js", "dist/index.html"], extra: [] })).some((x) => /electron\/defs\.json is not in app\.asar and is not copied to resources\//.test(x)));
  assert.deepEqual(await packageProblems({ asarPath: "/nope/app.asar", resourcesDir: "/nope", repoDir: "/nope" }), ["no app.asar at /nope/app.asar"]);
});

test("the real electron/ folder and package.json: every file under electron/ is either a script (must be in the asar) or listed by name in extraResources or covered by files", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).build;
  assert.ok(pkg.files.includes("electron/**/*"), "the asar takes the whole electron/ folder");
  const extra = (pkg.extraResources || []).filter((r) => r.from?.startsWith("electron/")).map((r) => r.from);
  assert.deepEqual(extra.sort(), ["electron/mcp-bridge.ps1", "electron/mcpToolDefs.json"], "the two files copied to resources/ (the PowerShell bridge reads both there)");
});

test("the tool list loads from beside the module, else from a resources/ copy, else says the first error", () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-defs-4092-"));
  try {
    fs.writeFileSync(path.join(dir, "mcpToolDefs.json"), JSON.stringify([{ name: "from_resources" }]));
    const missing = () => { throw new Error("Cannot find module './mcpToolDefs.json'"); };
    assert.deepEqual(loadToolDefs(() => [{ name: "beside" }], [dir]), [{ name: "beside" }]);
    assert.deepEqual(loadToolDefs(missing, ["", path.join(dir, "nothing"), dir]), [{ name: "from_resources" }]);
    assert.throws(() => loadToolDefs(missing, ["", path.join(dir, "nothing")]), /Cannot find module '\.\/mcpToolDefs\.json'/);
    assert.throws(() => loadToolDefs(missing, []), /Cannot find module/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("wired: the Windows smoke test (scripts/smoke-electron.mjs) runs the package check and calls AI App Access's status", () => {
  const s = fs.readFileSync(new URL("../scripts/smoke-electron.mjs", import.meta.url), "utf8");
  assert.match(s, /import \{ packageProblems \} from "\.\/asar-contents\.mjs";/);
  assert.match(s, /packageProblems\(\{ asarPath: /); assert.match(s, /window\.desktop\.mcpStatus\(\)/);
});
