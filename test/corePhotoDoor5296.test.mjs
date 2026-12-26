// TASKS.csv #5296 — the main process's door to photos (electron/corePhotos.js), on real temporary folders: a path is never passed in for a photo (the folder is granted by the
// native dialog, then only an id and a relative path travel), nothing leaves the folder, only small .jpg / .png files of a sane size are read, protected folders and
// network shares are refused, the thumbnail cache only takes small JPEG copies, and a hostile "picture" (a bomb in its header, a huge file) is refused before decoding.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const door = require("../electron/corePhotos.js");

const jpegHeader = (w, h, extra = 3000) => { const b = Buffer.alloc(20 + extra); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xc0; b.writeUInt16BE(17, 4); b[6] = 8; b.writeUInt16BE(h, 7); b.writeUInt16BE(w, 9); b[11] = 3; return b; };
const pngHeader = (w, h) => { const b = Buffer.alloc(64); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(13, 8); b.write("IHDR", 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const tmp = () => mkTemp(path.join(os.tmpdir(), "gs5296-"));
const put = (root, rel, buf) => { const f = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); return f; };

function harness({ pick = null, guards = {}, win = null } = {}) {
  const handlers = {}, cache = tmp(), opened = [];
  const ipcMain = { handle: (ch, fn) => { handlers[ch] = fn; } };
  const dialog = { showOpenDialog: async () => (pick ? { canceled: false, filePaths: [pick] } : { canceled: true, filePaths: [] }) };
  const shell = { openPath: async (p) => { opened.push(p); return ""; } };
  const g = { isNamespacedPath: () => false, inProtectedFolder: async () => false, allowNetworkPath: async () => true, ...guards };
  door.register({ ipcMain, dialog, shell, getWindow: () => win, cacheDir: () => cache, guards: g });
  return { call: (ch, args) => handlers[ch]({}, args), cache, opened };
}

test("image size from the header alone: a PNG's IHDR, a JPEG's frame header; anything else is null", () => {
  assert.deepEqual(door.imageSize(pngHeader(4000, 3000)), { w: 4000, h: 3000, type: "png" });
  assert.deepEqual(door.imageSize(jpegHeader(4000, 3000)), { w: 4000, h: 3000, type: "jpeg" });
  assert.equal(door.imageSize(Buffer.from("GIF89a and then nothing much to see here, not a picture")), null);
  assert.equal(door.imageSize(Buffer.alloc(10)), null);
  assert.equal(door.imageSize(null), null);
});

test("a relative path stays under the folder: no .., no absolute path, no drive, no empty step, no link that leaves it", () => {
  const root = fs.realpathSync(tmp()), outside = fs.realpathSync(tmp());
  put(root, "DDH-014/a.jpg", jpegHeader(10, 10)); put(outside, "secret.jpg", jpegHeader(10, 10));
  assert.equal(door.resolveUnder(root, "DDH-014/a.jpg"), path.join(root, "DDH-014", "a.jpg"));
  for (const bad of ["../x.jpg", "DDH-014/../../x.jpg", "/etc/x.jpg", "C:/x.jpg", "C:\\x.jpg", "\\\\host\\share\\x.jpg", "DDH-014//a.jpg", "", "a\0b.jpg", "nope.jpg"]) assert.equal(door.resolveUnder(root, bad), null, JSON.stringify(bad));
  let linked = false; try { fs.symlinkSync(outside, path.join(root, "link"), "junction"); linked = true; } catch (_) { /* no permission to link here */ }
  if (linked) assert.equal(door.resolveUnder(root, "link/secret.jpg"), null, "a junction out of the folder is not followed");
});

test("scan: pictures only, bounded in depth and count, hidden folders skipped, other files counted", () => {
  const root = fs.realpathSync(tmp());
  put(root, "a.jpg", jpegHeader(10, 10)); put(root, "d1/b.PNG", pngHeader(10, 10)); put(root, "d1/d2/d3/d4/ok.jpg", jpegHeader(10, 10)); put(root, "d1/d2/d3/d4/d5/too-deep.jpg", jpegHeader(10, 10));
  put(root, ".hidden/h.jpg", jpegHeader(10, 10)); put(root, "n.txt", "x"); put(root, "d1/c.heic", "x"); put(root, "Thumbs.db", "x");
  const s = door.scanFolder(root);
  assert.deepEqual(s.files.map((f) => f.rel).sort(), ["a.jpg", "d1/b.PNG", "d1/c.heic", "d1/d2/d3/d4/ok.jpg"]);
  assert.equal(s.others, 2); assert.equal(s.truncated, false); assert.equal(typeof s.files[0].size, "number"); assert.equal(typeof s.files[0].mtime, "number");
  const small = door.scanFolder(root, { files: 2 }); assert.equal(small.truncated, true); assert.equal(small.files.length, 2);
});

test("the folder is picked by the native dialog and granted under an id; the project's own relative path is worked out", async () => {
  const proj = fs.realpathSync(tmp()), photos = path.join(proj, "photos"); fs.mkdirSync(photos);
  const h = harness({ pick: photos });
  const r = await h.call("photo-pick-folder", { id: "r1", projectPath: path.join(proj, "my.geostrix.json") });
  assert.deepEqual([r.ok, r.abs, r.rel, r.name], [true, photos, "photos", "photos"]);
  assert.equal((await h.call("photo-scan", { id: "r1" })).ok, true);
  assert.match((await h.call("photo-scan", { id: "never-granted" })).error, /Choose the photo folder/);
  assert.equal((await harness({ pick: null }).call("photo-pick-folder", { id: "r1" })).canceled, true);
});

test("a protected folder, a namespaced path and a network share are refused (as fs-read-file does)", async () => {
  const dir = tmp();
  const prot = harness({ pick: dir, guards: { inProtectedFolder: async () => true } });
  assert.match((await prot.call("photo-pick-folder", { id: "r1" })).error, /does not read files from this location/);
  assert.match((await harness({ pick: dir, guards: { isNamespacedPath: () => true } }).call("photo-pick-folder", { id: "r1" })).error, /does not read/);
  assert.match((await harness({ pick: dir, guards: { allowNetworkPath: async () => false } }).call("photo-pick-folder", { id: "r1" })).error, /Network location not opened/);
});

test("a folder named by a project file: found at the stored path or beside the project, and granted only when the person confirmed", async () => {
  const proj = fs.realpathSync(tmp()), photos = path.join(proj, "photos"); fs.mkdirSync(photos); put(photos, "a.jpg", jpegHeader(10, 10));
  const projectPath = path.join(proj, "p.geostrix.json"), h = harness();
  const a = await h.call("photo-open-root", { id: "r1", abs: path.join(proj, "gone"), rel: "photos", projectPath });
  assert.deepEqual([a.ok, a.found, a.how, a.granted], [true, photos, "beside the project", false]);
  assert.equal((await h.call("photo-scan", { id: "r1" })).ok, false, "looking is not granting");
  const b = await h.call("photo-open-root", { id: "r1", abs: path.join(proj, "gone"), rel: "photos", projectPath, confirm: true });
  assert.equal(b.granted, true); assert.equal((await h.call("photo-scan", { id: "r1" })).files.length, 1);
  assert.equal((await h.call("photo-open-root", { id: "r2", abs: path.join(proj, "no"), rel: "none", projectPath })).found, null);
  const prot = harness({ guards: { inProtectedFolder: async () => true } });
  assert.match((await prot.call("photo-open-root", { id: "r1", abs: photos, confirm: true })).error, /does not read/);
});

test("read: bytes for a photo under the folder; refuses other types, escapes, big files and pixel bombs, with a sentence", async () => {
  const root = fs.realpathSync(tmp()), h = harness({ pick: root });
  put(root, "ok.jpg", jpegHeader(4000, 3000)); put(root, "bomb.jpg", jpegHeader(20000, 20000)); put(root, "notes.csv", "a,b"); put(root, "fake.jpg", Buffer.from("this is not a picture at all, just text pretending to be one"));
  const big = path.join(root, "big.png"); fs.writeFileSync(big, pngHeader(100, 100)); fs.truncateSync(big, 81 * 1024 * 1024);
  await h.call("photo-pick-folder", { id: "r1" });
  const ok = await h.call("photo-read", { id: "r1", rel: "ok.jpg", want: "thumb" });
  assert.deepEqual([ok.ok, ok.cached, ok.width, ok.height, /^[0-9a-f]{40}$/.test(ok.key)], [true, false, 4000, 3000, true]);
  assert.match((await h.call("photo-read", { id: "r1", rel: "bomb.jpg" })).error, /400 megapixels, over the 200 megapixel limit/);
  assert.match((await h.call("photo-read", { id: "r1", rel: "big.png" })).error, /81 MB, over the 80 MB limit/);
  assert.match((await h.call("photo-read", { id: "r1", rel: "fake.jpg" })).error, /not a picture GeoStrix can read/);
  assert.match((await h.call("photo-read", { id: "r1", rel: "notes.csv" })).error, /Only \.jpg and \.png/);
  assert.match((await h.call("photo-read", { id: "r1", rel: "../ok.jpg" })).error, /not in the folder/);
  assert.match((await h.call("photo-read", { id: "r1", rel: "missing.jpg" })).error, /not in the folder|not found/i);
  assert.match((await h.call("photo-read", { id: "other", rel: "ok.jpg" })).error, /Choose the photo folder/);
});

test("the cache takes only small JPEG copies under a hash key; a cached copy is served instead of the original; a changed file is a new key", async () => {
  const root = fs.realpathSync(tmp()), h = harness({ pick: root }), f = put(root, "a.jpg", jpegHeader(4000, 3000));
  await h.call("photo-pick-folder", { id: "r1" });
  const first = await h.call("photo-read", { id: "r1", rel: "a.jpg", want: "thumb" });
  const thumb = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(4000, 7)]);
  assert.equal((await h.call("photo-cache-put", { key: first.key, want: "thumb", bytes: thumb })).ok, true);
  const again = await h.call("photo-read", { id: "r1", rel: "a.jpg", want: "thumb" });
  assert.deepEqual([again.cached, again.bytes.length], [true, thumb.length]);
  assert.equal((await h.call("photo-read", { id: "r1", rel: "a.jpg", want: "view" })).cached, false, "the viewer copy is its own entry");
  assert.equal((await h.call("photo-cache-put", { key: "../../x", want: "thumb", bytes: thumb })).ok, false, "a key is 40 hex digits, never a path");
  assert.equal((await h.call("photo-cache-put", { key: first.key, want: "thumb", bytes: Buffer.alloc(4000) })).ok, false, "not a JPEG");
  assert.equal((await h.call("photo-cache-put", { key: first.key, want: "thumb", bytes: Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(700 * 1024)]) })).ok, false, "too big for a thumbnail");
  fs.writeFileSync(f, jpegHeader(4000, 3000, 3100)); const later = new Date(Date.now() + 5000); fs.utimesSync(f, later, later);
  const changed = await h.call("photo-read", { id: "r1", rel: "a.jpg", want: "thumb" });
  assert.notEqual(changed.key, first.key); assert.equal(changed.cached, false);
  assert.equal((await h.call("photo-clear-cache")).ok, true); assert.equal(fs.existsSync(h.cache), false);
});

test("the cache is pruned oldest-first when it is over its cap", async () => {
  const h = harness(), saved = door.LIMITS.thumbCap; door.LIMITS.thumbCap = 40 * 1024;
  try {
    const thumb = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(2000, n)]);
    for (let i = 0; i < 50; i++) { await h.call("photo-cache-put", { key: i.toString(16).padStart(40, "0"), want: "thumb", bytes: thumb(i) }); await new Promise((r) => setTimeout(r, 2)); }
    const left = fs.readdirSync(path.join(h.cache, "thumb"));
    assert.ok(left.length < 25 && left.length > 5, `${left.length} files left`);
    assert.ok(left.includes("0".repeat(39) + "f") || left.some((n) => n.startsWith("0".repeat(38) + "3")), "the newest are kept");
    assert.ok(!left.includes("0".repeat(40) + ".jpg"), "the oldest went first");
  } finally { door.LIMITS.thumbCap = saved; }
});

test("open original hands the file to the person's own viewer, by id and relative path only", async () => {
  const root = fs.realpathSync(tmp()), h = harness({ pick: root }), f = put(root, "d/a.jpg", jpegHeader(10, 10));
  await h.call("photo-pick-folder", { id: "r1" });
  assert.equal((await h.call("photo-open-original", { id: "r1", rel: "d/a.jpg" })).ok, true); assert.deepEqual(h.opened.map((p) => fs.realpathSync.native(p)), [fs.realpathSync.native(f)]); // .native on both: a CI temp folder can be an 8.3 short name (RUNNER~1)
  assert.equal((await h.call("photo-open-original", { id: "r1", rel: "../a.jpg" })).ok, false);
  assert.equal((await h.call("photo-open-original", { id: "r1", rel: "x.exe" })).ok, false);
});

test("photo-show (a click on a photo mark in a section window): the main window is brought forward and told the hole, folder id and path; anything else is refused", async () => {
  const sent = [], win = { isDestroyed: () => false, isMinimized: () => true, restore: () => sent.push("restore"), show: () => sent.push("show"), focus: () => sent.push("focus"), webContents: { send: (ch, m) => sent.push([ch, m]) } };
  const h = harness({ win });
  assert.deepEqual(await h.call("photo-show", { hole_id: "A-1", root: "r1", rel: "x/y.jpg", path: "C:/secret" }), { ok: true });
  assert.deepEqual(sent, ["restore", "show", "focus", ["photo-show", { hole_id: "A-1", root: "r1", rel: "x/y.jpg" }]], "only the three fields travel");
  assert.equal((await h.call("photo-show", { root: "r1", rel: "x.jpg" })).ok, false, "no hole: refused");
  assert.equal((await h.call("photo-show", { hole_id: 5, root: "r1" })).ok, false, "a non-string hole: refused");
  assert.equal((await harness({}).call("photo-show", { hole_id: "A" })).ok, false, "no window: refused");
});

test("photo-index (what the section window's marks read): the main window sets it, a section window gets only the photos of its holes, and bad entries are dropped", async () => {
  const h = harness({});
  const items = [{ hole_id: "A-1", from: 0, to: 6, root: "r1", rel: "a.jpg", label: "dry", size: 99 }, { hole_id: "A-2", from: 0, to: 6, root: "r1", rel: "b.jpg" }, { hole_id: "A-1", from: "x", to: 6, root: "r1", rel: "c.jpg" }, { hole_id: "A-1", from: 6, to: 12, root: "r1" }, null];
  assert.deepEqual(await h.call("photo-index-set", { roots: [{ id: "r1", label: "Box photos", abs: "C:/p", rel: "p", rotate: 90, extra: 1 }, { label: "no id" }], items }), { ok: true });
  const r = await h.call("photo-index-get", ["A-1"]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.items, [{ hole_id: "A-1", from: 0, to: 6, root: "r1", rel: "a.jpg", kind: "", label: "dry" }], "one hole, only the fields the marks use, bad rows dropped");
  assert.deepEqual(r.roots, [{ id: "r1", label: "Box photos", abs: "C:/p", rel: "p", rotate: 90 }]);
  assert.deepEqual(await h.call("photo-index-get", ["Z"]), { ok: true, roots: [], items: [] });
  assert.deepEqual(await h.call("photo-index-get", "A-1"), { ok: true, roots: [], items: [] }, "not a list: nothing");
});
