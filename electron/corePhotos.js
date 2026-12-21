// TASKS.csv #5296 — the main process's narrow door to core and RC chip-tray photos. A photo set is GBs, so the project keeps only { folder, relative path, depths }; the
// pictures stay on disk and are read here, one at a time, for the renderer to shrink (a sandboxed decode, never in this process: decoding 40 twelve-megapixel photos
// in the main process grew it by 1.2 GB, design note section 6).
// What the renderer can do, and no more:
//   photo-pick-folder   the NATIVE folder dialog; the folder is granted for this session under an id. A path is never typed or passed in for a photo (as gpkg, #1716).
//   photo-open-root     a folder a project file names: looked up (the stored path, then the path beside the project file), granted only after the person said "Use this folder".
//   photo-scan          the picture files under a granted folder (bounded: depth, count), as { rel, size, mtime }.
//   photo-read          one file (or its cached 256 px / 2,000 px copy) by id + relative path; refuses what leaves the folder, is not a picture, is too big or too many pixels.
//   photo-cache-put     the renderer's shrunk copy, kept in userData/photo-cache (JPEG only, small, capped).
//   photo-open-original the file in the person's own picture viewer.   photo-clear-cache
// Protected folders (the app's own data, browser profiles, #1076 / #1266), namespaced paths and network shares (they ask first, #3995) are refused as in fs-read-file.
const nodeFs = require("fs");
const nodePath = require("path");
const crypto = require("crypto");

const PIC = /\.(jpe?g|png)$/i, SCAN_EXT = /\.(jpe?g|png|heic|heif|tiff?|bmp|gif|webp|cr2|cr3|nef|arw|dng|raw|orf|rw2)$/i;
const LIMITS = { files: 50000, depth: 4, bytes: 80 * 1024 * 1024, pixels: 200e6, thumbBytes: 600 * 1024, viewBytes: 4 * 1024 * 1024, viewCap: 500 * 1024 * 1024, thumbCap: 300 * 1024 * 1024 };

// the pixel size of a JPEG or PNG from its header, or null (a bomb is refused from the header, before anything decodes it)
function imageSize(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: "png" };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
      const len = buf.readUInt16BE(i + 2);
      if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), type: "jpeg" };
      i += 2 + len;
    }
  }
  return null;
}

// rel -> a full path under root (root is a real path), or null when rel is absolute, has "..", a drive, a null byte, or leaves the folder by a link
function resolveUnder(rootReal, rel, fs = nodeFs, path = nodePath) {
  const r = String(rel ?? "");
  if (!r || r.includes("\0") || /^([\\/]|[A-Za-z]:)/.test(r) || r.split(/[\\/]/).some((s) => s === ".." || s === "")) return null;
  const full = path.join(rootReal, ...r.split(/[\\/]/));
  let real; try { real = fs.realpathSync(full); } catch (_) { return null; }
  const lc = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
  const base = lc(path.resolve(rootReal));
  return lc(real) === base || lc(real).startsWith(base + path.sep) ? real : null;
}

// the picture files under root: { rel, size, mtime }, bounded in depth and count
function scanFolder(rootReal, { fs = nodeFs, path = nodePath, files = LIMITS.files, depth = LIMITS.depth } = {}) {
  const out = []; let others = 0, truncated = false, seen = 0;
  const walk = (dir, rel, d) => {
    if (truncated) return;
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      if (truncated) return;
      if (e.isDirectory()) { if (d < depth && !e.name.startsWith(".")) walk(path.join(dir, e.name), rel ? `${rel}/${e.name}` : e.name, d + 1); continue; }
      if (!e.isFile()) continue;
      if (!SCAN_EXT.test(e.name)) { others++; continue; }
      if (++seen > files) { truncated = true; return; }
      let st; try { st = fs.statSync(path.join(dir, e.name)); } catch (_) { continue; }
      out.push({ rel: rel ? `${rel}/${e.name}` : e.name, size: st.size, mtime: Math.round(st.mtimeMs) });
    }
  };
  walk(rootReal, "", 0);
  return { files: out, others, truncated };
}

const cacheKey = (real, rel, size, mtime, want) => crypto.createHash("sha1").update(`${real}|${rel}|${size}|${mtime}|${want}`).digest("hex");

// register(deps): deps = { ipcMain, dialog, shell, getWindow, cacheDir, guards: { inProtectedFolder, isNamespacedPath, allowNetworkPath } [, fs, path] }
function register(deps) {
  const { ipcMain, dialog, shell, getWindow, cacheDir, guards } = deps, fs = deps.fs || nodeFs, path = deps.path || nodePath;
  const roots = new Map(); // id -> real path, this session only
  const refusal = async (p) => {
    if (guards.isNamespacedPath(p) || (await guards.inProtectedFolder(p))) return "GeoStrix does not read files from this location.";
    if (!(await guards.allowNetworkPath(p))) return "Network location not opened.";
    return null;
  };
  const grant = async (id, folder) => {
    const bad = await refusal(folder); if (bad) return { ok: false, error: bad };
    let st; try { st = await fs.promises.stat(folder); } catch (_) { return { ok: false, error: "That folder is not there." }; }
    if (!st.isDirectory()) return { ok: false, error: "Not a folder." };
    const real = await fs.promises.realpath(folder);
    const bad2 = await refusal(real); if (bad2) return { ok: false, error: bad2 };
    roots.set(String(id), real);
    return { ok: true, real };
  };
  const relTo = (projectPath, abs) => { try { if (!projectPath) return null; const r = path.relative(path.dirname(projectPath), abs); return /^[A-Za-z]:/.test(r) || path.isAbsolute(r) ? null : r.replace(/\\/g, "/"); } catch (_) { return null; } };

  ipcMain.handle("photo-pick-folder", async (_e, { id, projectPath } = {}) => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), { properties: ["openDirectory"], title: "Folder of core or chip-tray photos" });
      if (canceled || !filePaths[0]) return { ok: false, canceled: true };
      const g = await grant(id, filePaths[0]); if (!g.ok) return g;
      return { ok: true, abs: filePaths[0], rel: relTo(projectPath, filePaths[0]), name: path.basename(filePaths[0]) };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  // a folder a project file names: where is it (stored path, then the path beside the project file); granted only with confirm
  ipcMain.handle("photo-open-root", async (_e, { id, abs, rel, projectPath, confirm } = {}) => {
    try {
      const tries = [abs, rel && projectPath ? path.resolve(path.dirname(projectPath), rel) : null].filter(Boolean);
      for (const t of tries) {
        let st; try { st = await fs.promises.stat(t); } catch (_) { continue; }
        if (!st.isDirectory()) continue;
        if (!confirm) { const bad = await refusal(t); return bad ? { ok: false, error: bad } : { ok: true, found: t, how: t === abs ? "stored path" : "beside the project", granted: roots.has(String(id)) }; }
        const g = await grant(id, t); return g.ok ? { ok: true, found: t, granted: true } : g;
      }
      return { ok: true, found: null };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  ipcMain.handle("photo-scan", async (_e, { id } = {}) => {
    const real = roots.get(String(id)); if (!real) return { ok: false, error: "Choose the photo folder first." };
    try { return { ok: true, ...scanFolder(real, { fs, path }) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  const fileOf = (id, rel) => {
    const real = roots.get(String(id)); if (!real) return { error: "Choose the photo folder first." };
    if (!PIC.test(String(rel))) return { error: "Only .jpg and .png pictures are read." };
    const full = resolveUnder(real, rel, fs, path); if (!full) return { error: "That photo is not in the folder." };
    return { real, full };
  };
  ipcMain.handle("photo-read", async (_e, { id, rel, want } = {}) => {
    try {
      const w = want === "view" ? "view" : "thumb";
      const f = fileOf(id, rel); if (f.error) return { ok: false, error: f.error };
      const st = await fs.promises.stat(f.full);
      if (!st.isFile()) return { ok: false, error: "Not a file." };
      const key = cacheKey(f.real, String(rel), st.size, Math.round(st.mtimeMs), w), cached = path.join(cacheDir(), w, `${key}.jpg`);
      try { return { ok: true, cached: true, key, bytes: await fs.promises.readFile(cached) }; } catch (_) { /* not made yet */ }
      if (st.size > LIMITS.bytes) return { ok: false, error: `${path.basename(f.full)} is ${(st.size / 1048576).toFixed(0)} MB, over the ${LIMITS.bytes / 1048576} MB limit for a photo.` };
      const buf = await fs.promises.readFile(f.full);
      const sz = imageSize(buf);
      if (!sz) return { ok: false, error: `${path.basename(f.full)} is not a picture GeoStrix can read.` };
      if (sz.w * sz.h > LIMITS.pixels) return { ok: false, error: `${path.basename(f.full)} is ${(sz.w * sz.h / 1e6).toFixed(0)} megapixels, over the ${LIMITS.pixels / 1e6} megapixel limit.` };
      return { ok: true, cached: false, key, bytes: buf, width: sz.w, height: sz.h };
    } catch (err) { return { ok: false, error: err.code === "ENOENT" ? "Photo not found." : err.code === "EACCES" || err.code === "EPERM" ? "Permission denied." : err.message }; }
  });
  let puts = 0;
  ipcMain.handle("photo-cache-put", async (_e, { key, want, bytes } = {}) => {
    try {
      const w = want === "view" ? "view" : "thumb";
      if (!/^[0-9a-f]{40}$/.test(String(key))) return { ok: false, error: "Bad key." };
      const b = Buffer.from(bytes || []);
      if (b.length < 100 || b.length > (w === "view" ? LIMITS.viewBytes : LIMITS.thumbBytes) || b[0] !== 0xff || b[1] !== 0xd8) return { ok: false, error: "Not a JPEG copy." };
      const dir = path.join(cacheDir(), w); await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(path.join(dir, `${key}.jpg`), b);
      if (++puts % 50 === 0) await prune(dir, w === "view" ? LIMITS.viewCap : LIMITS.thumbCap);
      return { ok: true };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  async function prune(dir, cap) {
    try {
      const names = await fs.promises.readdir(dir), st = [];
      for (const n of names) { try { const s = await fs.promises.stat(path.join(dir, n)); st.push({ n, size: s.size, t: s.mtimeMs }); } catch (_) { /* gone */ } }
      let total = st.reduce((a, s) => a + s.size, 0);
      st.sort((a, b) => a.t - b.t);
      for (const s of st) { if (total <= cap) break; try { await fs.promises.unlink(path.join(dir, s.n)); total -= s.size; } catch (_) { /* in use */ } }
    } catch (_) { /* no folder yet */ }
  }
  ipcMain.handle("photo-open-original", async (_e, { id, rel } = {}) => {
    const f = fileOf(id, rel); if (f.error) return { ok: false, error: f.error };
    const err = await shell.openPath(f.full); return err ? { ok: false, error: err } : { ok: true };
  });
  // TASKS.csv #5296 phase 2 — the section window has no project: the main window tells the main process which photos exist (photo-index-set, whenever they change), and a section window asks
  // for those of the holes it draws (photo-index-get). Only what the marks need: ids, depths, the folder id and relative path, the label. Capped, strings only.
  let index = { roots: [], items: [] };
  const str = (v) => (typeof v === "string" && v.length < 600 ? v : "");
  ipcMain.handle("photo-index-set", (_e, p = {}) => {
    const roots = (Array.isArray(p?.roots) ? p.roots : []).slice(0, 200).map((r) => ({ id: str(r?.id), label: str(r?.label), abs: str(r?.abs), rel: str(r?.rel), rotate: Number.isFinite(r?.rotate) ? r.rotate : 0 })).filter((r) => r.id);
    const items = (Array.isArray(p?.items) ? p.items : []).slice(0, 300000).filter((i) => i && Number.isFinite(i.from) && Number.isFinite(i.to) && str(i.hole_id) && str(i.root) && str(i.rel))
      .map((i) => ({ hole_id: str(i.hole_id), from: i.from, to: i.to, root: str(i.root), rel: str(i.rel), kind: str(i.kind), label: str(i.label) }));
    index = { roots, items };
    return { ok: true };
  });
  ipcMain.handle("photo-index-get", (_e, ids) => {
    const want = new Set((Array.isArray(ids) ? ids : []).slice(0, 5000).map(String)), items = index.items.filter((i) => want.has(i.hole_id));
    return { ok: true, roots: items.length ? index.roots : [], items };
  });
  // a click on a photo mark in a section window: the section window has no viewer of its own, so the main window is brought forward and told which photo
  ipcMain.handle("photo-show", (_e, p = {}) => {
    const w = getWindow(); if (!w || w.isDestroyed()) return { ok: false };
    const msg = { hole_id: str(p?.hole_id), root: str(p?.root), rel: str(p?.rel) };
    if (!msg.hole_id) return { ok: false };
    if (w.isMinimized()) w.restore();
    w.show(); w.focus(); w.webContents.send("photo-show", msg);
    return { ok: true };
  });
  ipcMain.handle("photo-clear-cache", async () => {
    try { await fs.promises.rm(cacheDir(), { recursive: true, force: true }); return { ok: true }; } catch (err) { return { ok: false, error: err.message }; }
  });
  return { roots };
}

module.exports = { register, imageSize, resolveUnder, scanFolder, cacheKey, LIMITS };
