// TASKS.csv #4092 — a PACKAGE-CONTENT check for the packaged app: everything the main process loads from electron/ is really inside app.asar (or, for the files package.json copies
// to resources/ with extraResources, there). The first Linux CI run found AI App Access broken in a packaged build with "Cannot find module './mcpToolDefs.json'": electron-builder had
// left that one file out of app.asar because package.json ALSO lists it in extraResources, and nothing launched the Windows build far enough to call it. Used by
// scripts/smoke-electron.mjs (Windows) and scripts/smoke-linux.mjs, and by test/asarContents4092.test.mjs.
//
//   packageProblems({ asarPath, resourcesDir, repoDir }) -> [string]   (empty: the package has everything)
//
// Rules, for every file under <repo>/electron: a script (.js .cjs .mjs) must be in the asar, since `require` cannot reach resources/; any other file must be in the asar OR be
// the `from` of an extraResources entry whose `to` exists in resources/ (the program that reads it looks there). Every extraResources entry that names a single file under electron/ must
// exist in resources/, and the built page (dist/index.html) must be in the asar.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const asar = createRequire(import.meta.url)("@electron/asar");
const posix = (p) => String(p).replace(/\\/g, "/");

function walk(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, base)); else out.push(posix(path.relative(base, full)));
  }
  return out;
}

export function packageProblems({ asarPath, resourcesDir, repoDir }) {
  const problems = [];
  if (!fs.existsSync(asarPath)) return [`no app.asar at ${asarPath}`];
  const inAsar = new Set(asar.listPackage(asarPath).map((p) => posix(p).replace(/^\/+/, "")));
  const pkg = JSON.parse(fs.readFileSync(path.join(repoDir, "package.json"), "utf8"));
  const extra = new Map((pkg.build?.extraResources || []).filter((r) => typeof r === "object" && r.from && r.to).map((r) => [posix(r.from), posix(r.to)]));
  for (const rel of walk(path.join(repoDir, "electron")).map((f) => `electron/${f}`)) {
    if (inAsar.has(rel)) continue;
    const to = extra.get(rel);
    if (/\.(c|m)?js$/i.test(rel)) problems.push(`${rel} is not in app.asar (the main process cannot require it)`);
    else if (!to) problems.push(`${rel} is not in app.asar and is not copied to resources/`);
    else if (!fs.existsSync(path.join(resourcesDir, to))) problems.push(`${rel} is not in app.asar and resources/${to} is missing too`);
  }
  for (const [from, to] of extra) {
    if (from.startsWith("electron/") && !fs.existsSync(path.join(resourcesDir, to))) problems.push(`resources/${to} (copied from ${from}) is missing`);
  }
  if (!inAsar.has("dist/index.html")) problems.push("dist/index.html is not in app.asar (a blank window)");
  return [...new Set(problems)];
}
