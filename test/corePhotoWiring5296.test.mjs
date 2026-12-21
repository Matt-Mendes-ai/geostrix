// TASKS.csv #5296 — how the photo feature is wired, pinned in the source (the live app is checked by hand; these keep the parts from drifting apart):
// the strip log's thumbnails are DATA URLs (Add to Layout draws the SVG through an <img>, where a blob URL cannot be read), the pictures are decoded in the renderer, never in
// the main process, a stored folder is never opened without "Use this folder", the ribbon button is Advanced, and a hole's right-click menu opens the photos.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("thumbnails are data URLs, made in the renderer: no blob URL, and the main process never decodes", () => {
  const th = src("src/lib/corePhotos/thumbs.js");
  assert.match(th, /readAsDataURL/); assert.doesNotMatch(th, /createObjectURL/);
  assert.match(th, /createImageBitmap/); assert.match(th, /bmp\.close\?\.\(\)/, "the bitmap is released");
  const door = src("electron/corePhotos.js");
  assert.doesNotMatch(door, /nativeImage|createThumbnailFromPath|\.resize\(/, "no decode in the main process (it grew 1.2 GB over 40 photos)");
});

test("the main process is told an id and a relative path, never a path to read: no handler takes one", () => {
  const door = src("electron/corePhotos.js");
  for (const ch of ["photo-read", "photo-scan", "photo-open-original"]) assert.ok(door.includes(`"${ch}"`), ch);
  assert.match(door, /"photo-read", async \(_e, \{ id, rel, want \} = \{\}\)/, "photo-read takes an id, a relative path and a size, nothing else");
  assert.match(door, /photo-pick-folder[\s\S]{0,400}showOpenDialog/, "the folder comes from the native dialog");
});

test("a stored folder asks 'Use this folder' first: opening it needs confirm: true", () => {
  const ra = src("src/lib/corePhotos/rootAccess.js");
  assert.match(ra, /photoOpenRoot\(\{[^}]*confirm: true/);
  const door = src("electron/corePhotos.js");
  assert.match(door, /if \(!confirm\)/);
});

test("the wiring: hole menu entry, Advanced ribbon button, strip log track and viewer", () => {
  const vm = src("src/modules/ViewerModule.jsx");
  assert.match(vm, /tr\("Core photos — \{hole_id\}"/); assert.match(vm, /CorePhotosHost/); assert.match(vm, /"core-photos-open"/);
  assert.match(src("src/modules/viewer/ViewerParts.jsx"), /<RibbonButton advanced icon=\{Camera\} label="Core photos"/);
  const sl = src("src/components/StripLog.jsx");
  assert.match(sl, /kind: "photo"/); assert.match(sl, /<StripLogPhotos /); assert.match(sl, /disabled=\{photoPending\}/);
  assert.match(src("electron/main.js"), /require\("\.\/corePhotos\.js"\)\.register\(/);
  assert.match(src("electron/preload.js"), /photoPickFolder/);
});

test("a project keeps records and folders only: the item has no absolute path and no picture", () => {
  const rec = src("src/lib/corePhotos/records.js");
  assert.match(rec, /\{ hole_id: r\.hole_id, from: r\.from, to: r\.to, root: rootId, rel: r\.rel, kind, label:/);
  assert.doesNotMatch(rec, /dataUrl|base64|abs:/);
});
