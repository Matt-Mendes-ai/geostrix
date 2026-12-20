// TASKS.csv #5232 phase 5 — the survey folder watch. A folder the user chose is looked at every few seconds (a plain listing: it works on network drives too, where change
// events do not arrive); a NEW survey file, or one rewritten since, is handed to the app once it has stopped changing. This module only READS: it never creates, changes,
// moves or removes anything in the folder. A file that is still being written, locked by the rig software, too big or gone is said through onState, never thrown.
//   - the files in the folder when the watch starts are the baseline: not handed on (a day's old surveys are not re-read);
//   - a file is ready when its size and modified time are the same for stableMs (the rig is not writing it), and it has some bytes;
//   - a locked file (EBUSY / EPERM / EACCES) is tried again on the next look, up to MAX_TRIES, then said;
//   - only the survey text types, and not the names editors and downloads make on the way (~$x.csv, x.csv.tmp, x.part, .x.csv).
const nodeFs = require("node:fs");
const path = require("node:path");

const WATCH_EXT = new Set([".csv", ".txt", ".tsv"]);
const SKIP_NAME = /^(~\$|\.)|\.(tmp|part|partial|crdownload|bak|lock)$|^thumbs\.db$/i;
const MAX_TRIES = 20;
const LOCKED = new Set(["EBUSY", "EPERM", "EACCES"]);

function watchable(name) { return WATCH_EXT.has(path.extname(name).toLowerCase()) && !SKIP_NAME.test(name); }

function createFolderWatch({ dir, onFile, onState, fs = nodeFs, pollMs = 1500, stableMs = 2000, maxBytes = 20 * 1024 * 1024 } = {}) {
  const seen = new Map(), pending = new Map(), tries = new Map();
  let timer = null, running = false, busy = false, gone = false;
  const say = (s) => { try { onState && onState({ dir, ...s }); } catch (_) { /* the listener's own problem */ } };
  const sig = (st) => `${st.size}|${st.mtimeMs}`;

  async function list() {
    const names = await fs.promises.readdir(dir);
    const out = [];
    for (const name of names) {
      if (!watchable(name)) continue;
      try { const st = await fs.promises.stat(path.join(dir, name)); if (st.isFile()) out.push({ name, st }); } catch (_) { /* gone between the listing and now */ }
    }
    return out;
  }

  async function look(first) {
    if (busy || !running) return;
    busy = true;
    try {
      let files;
      try { files = await list(); } catch (err) {
        if (!gone) { gone = true; say({ running: true, problem: "gone", error: err.code === "ENOENT" ? "The folder is not there." : err.message }); }
        return;
      }
      if (gone) { gone = false; say({ running: true, problem: null }); }
      const now = Date.now();
      for (const { name, st } of files) {
        if (!running) return;
        const key = sig(st);
        if (first) { seen.set(name, key); continue; }
        if (seen.get(name) === key) continue;
        if (st.size === 0) continue;
        if (st.size > maxBytes) { seen.set(name, key); say({ running: true, problem: "big", name, size: st.size }); continue; }
        const p = pending.get(name);
        if (!p || p.key !== key) { pending.set(name, { key, since: now }); tries.delete(name); continue; }
        if (now - p.since < stableMs) continue;
        try {
          const data = await fs.promises.readFile(path.join(dir, name));
          if (!running) return;
          seen.set(name, key); pending.delete(name); tries.delete(name);
          onFile && onFile({ dir, name, path: path.join(dir, name), size: st.size, mtimeMs: st.mtimeMs, data });
        } catch (err) {
          const n = (tries.get(name) || 0) + 1; tries.set(name, n);
          if (!LOCKED.has(err.code) || n >= MAX_TRIES) { seen.set(name, key); pending.delete(name); say({ running: true, problem: LOCKED.has(err.code) ? "locked" : "unreadable", name, error: err.message }); }
        }
      }
      for (const name of [...seen.keys()]) if (!files.some((f) => f.name === name)) seen.delete(name); // a file that left may come back new
    } finally { busy = false; }
  }

  return {
    async start() {
      if (running) return { ok: true };
      try { const st = await fs.promises.stat(dir); if (!st.isDirectory()) return { ok: false, error: "Not a folder." }; } catch (err) { return { ok: false, error: err.code === "ENOENT" ? "The folder is not there." : err.message }; }
      running = true; gone = false;
      await look(true);
      if (!running) return { ok: true };
      timer = setInterval(() => { look(false); }, pollMs);
      if (timer.unref) timer.unref();
      say({ running: true, problem: null });
      return { ok: true };
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      if (running) { running = false; say({ running: false, problem: null }); }
    },
  };
}

module.exports = { createFolderWatch, WATCH_EXT, watchable };
