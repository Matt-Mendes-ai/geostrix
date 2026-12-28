// TASKS.csv #5941 — v0.2.47's signing stood still at 222 of 330 MB: the script read the GitHub sign-in key once, GitHub renewed it 18 minutes later and refused
// the old one from then on. The real function against a server that drops connections, renews the key between two tries and (second test) ignores the range.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, CHILD_TEST_MS } from "./helpers/childGuard.mjs";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url)), win = { timeout: CHILD_TEST_MS, skip: process.platform !== "win32" && "needs Windows PowerShell and curl.exe" };
const script = fs.readFileSync(path.join(repo, "scripts/sign-release.ps1"), "utf8").replace(/\r\n/g, "\n");

async function run({ size, serve, minutes = 1, before, stale, utf8 }) {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-sign-5941-")), data = crypto.randomBytes(size), seen = { links: [], ranges: [], args: [] };
  let key = "key-1"; const setKey = (k) => { key = k; fs.writeFileSync(path.join(dir, "key.txt"), k); };
  fs.mkdirSync(path.join(dir, "bin")); fs.writeFileSync(path.join(dir, "bin", "gh.cmd"), `@echo off\r\ntype "${path.join(dir, "key.txt")}"\r\n`); setKey(key); if (stale) key = "key-2"; // the server wants another key than the one gh gives
  before?.(dir, data);
  const server = http.createServer((q, r) => {
    if (q.url.startsWith("/repos/")) {
      const good = q.headers.authorization === `Bearer ${key}`; seen.links.push(good);
      if (!good) { setKey(key); r.writeHead(401); return r.end(); }
      r.writeHead(302, { location: `http://127.0.0.1:${server.address().port}/zip?sig=a&b=c%2F` }); return r.end();
    }
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(q.headers.range || "") || []; seen.ranges.push([Number(a), Number(b)]);
    serve({ r, a: Number(a), b: Number(b), data, setKey, nth: seen.ranges.length });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== "PSMODULEPATH")); // as in linuxBuild4092
    const p = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(repo, "test/helpers/artifactZip5941.ps1"), "-Repo", repo, "-Dir", dir, "-Api", `http://127.0.0.1:${server.address().port}`, "-Size", String(size), "-Minutes", String(minutes), ...(utf8 ? ["-Utf8"] : [])], { env });
    let out = ""; p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
    const stop = setTimeout(() => p.kill(), 90000); await new Promise((ok) => p.on("close", ok)); clearTimeout(stop);
    const file = path.join(dir, "out.zip");
    return { out, seen, same: fs.existsSync(file) && fs.readFileSync(file).equals(data), partsLeft: fs.existsSync(path.join(dir, "parts")) };
  } finally { server.closeAllConnections?.(); server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}
const part = (r, a, b, data) => { r.writeHead(206, { "content-length": b - a + 1, "content-range": `bytes ${a}-${b}/${data.length}` }); return data.subarray(a, b + 1); };

test("a key GitHub renews during the download is read again, dropped parts resume where they stopped, and the file is whole", win, async () => {
  const t = await run({ size: 400_003, serve: ({ r, a, b, data, setKey, nth }) => {
    const body = part(r, a, b, data);
    if (nth > 4) return r.end(body);
    if (nth === 4) setKey("key-2"); // the four first streams are running: the old key is refused from here on
    r.write(body.subarray(0, 30_000), () => setTimeout(() => r.destroy(), 50));
  } });
  assert.match(t.out, /RESULT True/); assert.ok(t.same, "every byte in its place"); assert.equal(t.partsLeft, false);
  assert.deepEqual(t.seen.links, [true, true], "one link a try, each with the key of that moment");
  assert.equal(t.seen.ranges.length, 8);
  const firsts = new Set(t.seen.ranges.slice(0, 4).map(([a]) => a));
  assert.ok(t.seen.ranges.slice(4).every(([a]) => !firsts.has(a)), "the second try asks only for what is missing: " + JSON.stringify(t.seen.ranges));
  assert.doesNotMatch(t.out, /key-[12]/, "the key is never printed");
});

test("a refused key is said with GitHub's own answer, and the next try reads the new one", win, async () => {
  const t = await run({ size: 40_000, stale: true, serve: ({ r, a, b, data }) => r.end(part(r, a, b, data)) });
  assert.match(t.out, /no download link: GitHub answered 401 Unauthorized - retrying/); assert.deepEqual(t.seen.links, [false, true]);
  assert.match(t.out, /RESULT True/); assert.ok(t.same);
});

test("a server that ignores the range adds nothing wrong; past the time limit the answer is no", win, async () => {
  const t = await run({ size: 40_000, serve: ({ r, a, b, data, nth }) => {
    if (nth > 4) return r.end(part(r, a, b, data));
    r.writeHead(200, { "content-length": data.length }); r.end(data);
  } });
  assert.match(t.out, /try 1: 0 of 40[,.\s]000/); assert.match(t.out, /RESULT True/); assert.ok(t.same);
  const late = await run({ size: 40_000, minutes: 0, serve: () => {} });
  assert.match(late.out, /RESULT False/, "it does not stop the script"); assert.equal(late.seen.links.length, 0);
});

test("in a UTF-8 console, as on GitHub's runner, the key still reaches curl (a byte order mark before it did not: no answer, every time)", win, async () => {
  const t = await run({ size: 40_000, utf8: true, serve: ({ r, a, b, data }) => r.end(part(r, a, b, data)) });
  assert.match(t.out, /RESULT True/); assert.ok(t.same); assert.deepEqual(t.seen.links, [true]);
});

test("parts left by a stopped run are used again", win, async () => {
  const t = await run({ size: 40_000, before: (dir, data) => { fs.mkdirSync(path.join(dir, "parts")); fs.writeFileSync(path.join(dir, "parts", "4-0.part"), data.subarray(0, 10_000)); fs.writeFileSync(path.join(dir, "parts", "4-2.part"), data.subarray(20_000, 24_000)); },
    serve: ({ r, a, b, data }) => r.end(part(r, a, b, data)) });
  assert.match(t.out, /RESULT True/); assert.ok(t.same); assert.deepEqual(t.seen.ranges.map(([a]) => a).sort((x, y) => x - y), [10_000, 24_000, 30_000]);
});

test("both downloads use it, and the key is never in a file or on a command line", () => {
  assert.match(script, /Save-ArtifactZip \$a \$zipPath "\$\(\$script:keptZip\)\.parts" \$repo/, "the app");
  assert.match(script, /Save-ArtifactZip \$a \$zipPath "\$zipPath\.parts" \$repo \$minutes/, "the Linux files");
  assert.match(script, /-f \$token\) \| & curl\.exe [^\n]*-K - /); assert.doesNotMatch(script, /gh-auth-header|hdrFile/);
  assert.match(script, /GitHub answered/); assert.doesNotMatch(script, /connection dropped\?\) -/);
});
