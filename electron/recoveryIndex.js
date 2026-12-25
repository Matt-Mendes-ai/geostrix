"use strict";
// TASKS.csv #5730 — "Save over it" after Restore: which files the recovery copy may be written back over. The paths a person chose are
// forgotten when GeoStrix closes, so the main process notes them beside the recovery copy, from its own list (never a path sent by the
// page), each with the file's time, size and hash, so a file changed since is still found (#5319).
const fs = require("node:fs");

const PROJECT = /\.(geostrix|geox)(\.json)?$|\.json$/i;

// chosen: main's set of chosen paths (keys); seen: createSeenFiles(); file(): where the note is kept; write: an atomic write
function createRecoveryIndex({ file, chosen, seen, pathKey, write }) {
  let last = null; // what is on disk, so an unchanged note is not written again every minute
  const key = (id, p) => `${id}|${pathKey(p)}`;
  return {
    // after the recovery copy was written, for the window that wrote it
    async record(id) {
      const list = [];
      for (const p of chosen) {
        if (!PROJECT.test(p)) continue;
        const was = await seen.peek(key(id, p));
        if (was?.filePath) list.push(was);
      }
      const text = JSON.stringify(list);
      if (text !== last) { await write(file(), text); last = text; }
    },
    // the recovery copy is being read: only a file it names is let back. `content`: its text, not parsed here (#475)
    async restore(id, content) {
      let list;
      try { list = JSON.parse(await fs.promises.readFile(file(), "utf8")); } catch { return; }
      for (const e of Array.isArray(list) ? list : []) {
        if (typeof e?.filePath !== "string" || !content.includes(JSON.stringify(e.filePath))) continue;
        chosen.add(pathKey(e.filePath));
        seen.put(key(id, e.filePath), e);
      }
    },
    async clear() { last = null; await fs.promises.rm(file(), { force: true }); },
  };
}

module.exports = { createRecoveryIndex };
