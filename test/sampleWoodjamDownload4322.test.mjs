// TASKS.csv #4322 — Woodjam downloaded from the copy GeoStrix hosts (a GitHub release asset): its pinned SHA-256 is checked before anything is
// unzipped, only the sample's own files are unpacked, and the folder appears complete (with _source.json) or not at all. Synthetic zips only:
// the real copy lives on the release, never in the repository.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ss = require("../electron/sampleSources.js");
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

function makeZip(files) {
  const locals = [], central = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text), comp = zlib.deflateRawSync(data), nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, comp); central.push(ch, nb); off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const synthetic = () => Object.fromEntries(ss.WOODJAM_FILES.map((n) => [n, n === "collars.csv" ? "hole_id,x,y,z,length\nDH-23-001,500000,5800000,1000,250\n" : `synthetic ${n}`]));
// convert with the pin set to this zip's own hash (the real pin is the hosted file's)
function withPin(buf, fn) {
  const real = ss.SAMPLE_DOWNLOADS.woodjam;
  ss.SAMPLE_DOWNLOADS.woodjam = { ...real, sha256: createHash("sha256").update(buf).digest("hex") };
  try { return fn(); } finally { ss.SAMPLE_DOWNLOADS.woodjam = real; }
}

test("the download: an asset of the sample-woodjam-1 release on the app's repository, size and SHA-256 pinned, the same as the dialog says", async () => {
  const w = ss.SAMPLE_DOWNLOADS.woodjam, u = new URL(w.url);
  assert.equal(u.protocol, "https:"); assert.equal(u.hostname, "github.com");
  assert.match(u.pathname, /^\/Matt-Mendes-ai\/geostrix\/releases\/download\/sample-woodjam-1\/[\w.-]+\.zip$/);
  assert.match(w.sha256, /^[0-9a-f]{64}$/);
  assert.ok(w.bytes > 1e6 && w.bytes < 50e6, String(w.bytes));
  assert.equal(w.dir, "woodjam"); assert.equal(w.report, "41597");
  const { BC_SAMPLE_INFO } = await import("../src/lib/bcSamples.js");
  assert.deepEqual({ bytes: BC_SAMPLE_INFO.woodjam.bytes, host: BC_SAMPLE_INFO.woodjam.host, hosted: BC_SAMPLE_INFO.woodjam.hosted }, { bytes: w.bytes, host: "github.com", hosted: true });
  for (const h of ["github.com", "release-assets.githubusercontent.com"]) assert.ok(ss.SAMPLE_HOSTS.has(h), h);
});

test("a matching file: the sample's files only, in a folder that appears complete, with where it came from", () => {
  const root = mkTemp(path.join(tmpdir(), "gx4322-"));
  try {
    const files = { ...synthetic(), "../outside.txt": "never", "extra.exe": "never" };
    const buf = makeZip(files);
    const r = withPin(buf, () => ss.convertDownload("woodjam", buf, root, path.join(root, "_tmp"), { now: new Date("2026-12-11T00:00:00Z") }));
    const out = path.join(root, "woodjam");
    assert.deepEqual(r.files, ss.WOODJAM_FILES);
    for (const n of ss.WOODJAM_FILES) assert.equal(readFileSync(path.join(out, n), "utf8"), files[n], n);
    assert.ok(!existsSync(path.join(root, "outside.txt")) && !existsSync(path.join(out, "extra.exe")), "nothing outside the list is unpacked");
    assert.deepEqual(readdirSync(path.join(out, "ip")).sort(), ss.WOODJAM_FILES.filter((n) => n.startsWith("ip/")).map((n) => n.slice(3)).sort());
    const source = JSON.parse(readFileSync(path.join(out, "_source.json"), "utf8"));
    assert.equal(source.sample, "woodjam"); assert.equal(source.report, "41597"); assert.equal(source.url, ss.SAMPLE_DOWNLOADS.woodjam.url);
    assert.match(source.sha256, /^[0-9a-f]{64}$/); assert.equal(source.downloaded, "2026-12-11T00:00:00.000Z");
    assert.ok(!existsSync(`${out}.part`));
    assert.equal(ss.sampleState("woodjam", null, root), "downloaded");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a file that is not the pinned one is refused before it is opened; a package missing a file leaves no folder", () => {
  const root = mkTemp(path.join(tmpdir(), "gx4322-"));
  try {
    const buf = makeZip(synthetic());
    assert.throws(() => ss.convertDownload("woodjam", buf, root, path.join(root, "_tmp")), /checksum differs/);
    assert.throws(() => ss.convertDownload("woodjam", Buffer.from("not even a zip"), root, path.join(root, "_tmp")), /checksum differs/, "checked before the zip is read");
    assert.equal(ss.sampleState("woodjam", null, root), "missing");
    const short = synthetic(); delete short["ip/2357GPS_All.txt"];
    const sbuf = makeZip(short);
    assert.throws(() => withPin(sbuf, () => ss.convertDownload("woodjam", sbuf, root, path.join(root, "_tmp"))), /2357GPS_All\.txt/);
    assert.equal(ss.sampleState("woodjam", null, root), "missing");
    assert.ok(!existsSync(path.join(root, "woodjam")));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("wiring: the menu lists Woodjam (… while it must download), the cards offer it with its size, the dialog names the copy's host", () => {
  // offline, the name lookup fails before any connection: the dialog's offline hint, not a raw error
  assert.match(src("electron/main.js"), /offline: \/\^Network error\|Timed out\|\^Could not resolve\/\.test\(res\.message \|\| ""\)/);
  assert.match(src("electron/netGuard.js"), /return \{ reason: `Could not resolve \$\{host\}/);
  assert.match(src("electron/main.js"), /\{ label: L\("Woodjam \(19 drillholes, IP lines, ZTEM\)"\) \+ \(st\.woodjam === "missing" \? "…" : ""\)/);
  const c = src("src/lib/sampleCards.js");
  assert.match(c, /if \(info && !info\.hosted && missing\(c\.id\)\) \{/, "its row shows the download size; no BC-terms title");
  assert.match(c, /woodjam: \{ name: "Woodjam", style: "ipZtem", dir: "woodjam", mb: 12\.2,/);
  assert.match(c, /"silvertip", "woodjam", "qc_rouyn_noranda"/, "its credit line is in the samples' footnote");
  const m = src("src/components/SampleDownloadModal.jsx");
  assert.match(m, /info\.hosted \? tr\("Downloaded from \{host\} \(\{size\} MB\)\."/);
  assert.match(m, /info\.hosted \? tr\("From BC's public assessment report \{report\}, prepared for GeoStrix; kept on this computer once downloaded\."/);
  // the worker converts any SAMPLE_DOWNLOADS id (Woodjam included); the hash check sits in convertDownload, which the main process's fallback uses too
  assert.match(src("electron/sampleWorker.js"), /convertDownload\(id, fs\.readFileSync\(zipPath\), userRoot, tmpDir\)/);
  assert.match(src("PRIVACY.md"), /Woodjam sample project[^|]*\| `github\.com`, then `release-assets\.githubusercontent\.com`/);
  for (const f of ["website/privacy.html", "website/es/privacy.html", "website/pt-br/privacy.html", "website/fr/privacy.html", "website/ar/privacy.html"]) assert.match(src(f), /Woodjam[^<]*<\/td><td><code>github\.com<\/code>/, f);
});
