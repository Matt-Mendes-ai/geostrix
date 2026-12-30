// TASKS.csv #341 — safe file writes for the main process.
//
// writeFileAtomic: write a temp file next to the target, then rename it over the target, so a crash or a
// sync client touching the file mid-write can never leave a half-written project. Windows can refuse
// the rename when the target is locked (an open viewer, a sync client); the complete temp file then gets
// copied over instead — not atomic — and the temp file is removed once that copy succeeded (#469).
//
// backupBeforeOverwrite: before a PROJECT file is overwritten, the previous version is kept as
// "<name>.bak" (one generation), so a bad save — wrong project in the wrong tab, a bug — is recoverable.
// A backup that cannot be made stops the write (#4644).
//
// quarantineUnreadable: an autosave that no longer parses used to be treated as "no autosave" and then
// overwritten by the next autosave tick — the one copy of the lost work, destroyed. It is now moved
// aside to "autosave.unreadable-<timestamp>.json" and the caller is told where.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

// TASKS.csv #469 — the fallback used to delete the temp file in a `finally`, i.e. even when the copy
// FAILED (disk full half-way through): the target was left truncated and the only complete copy was gone.
// Now the temp file is removed only after a successful copy; on a failed copy it is kept and its path is
// in the error (err.keptAt), so the message the user sees says where the complete copy is. A failed first
// write no longer leaves a stray temp file behind. `fsp` is injectable for tests.
// TASKS.csv #4647 — the temp name is this write's own (two writes in one millisecond shared one, and the second found it gone), and it is
// created only if not there ("wx"); a failed copy names a kept file only after finding it.
let tmpCount = 0;
// TASKS.csv #5328 — the new bytes are on the disk before they replace the old file, so a power cut leaves the old or the new, never an empty one. A drive that cannot flush (some network shares) is
// passed over; any other failure (no space found only now, a disk error) fails the save.
const CANNOT_FLUSH = new Set(["ENOTSUP", "EPERM", "EINVAL", "ENOSYS", "EISDIR"]);
async function flushToDisk(file, fsp) {
  let handle;
  try { handle = await fsp.open(file, "r+"); await handle.sync(); }
  catch (err) { if (!CANNOT_FLUSH.has(err.code)) throw err; }
  finally { await handle?.close().catch(() => {}); }
}
// TASKS.csv #5328 — Windows sign-out or shutdown: with unsaved work the recovery copy is asked for at once and the sign-out held (Windows shows GeoStrix as the program holding it up, with a way back)
function holdSessionEnd(event, unsaved, writeCopy) {
  if (!unsaved) return;
  writeCopy();
  event.preventDefault();
}
// TASKS.csv #6058 — a copy over a locked file that stopped half-way left the project cut short. `ready` answers where the file's last version was just copied to (null: there was no file), and the file is put
// back from it and compared. -> true: as it was; false: it could not be; undefined: not a project, no copy was made
async function sameBytes(a, b, fsp) {
  try { return (await fsp.stat(a)).size === (await fsp.stat(b)).size && await hashFile(a) === await hashFile(b); } catch { return false; }
}
async function putBack(filePath, before, fsp) {
  if (before === undefined) return undefined;
  if (before === null) return fsp.unlink(filePath).then(() => true, (err) => err.code === "ENOENT");
  for (let i = 0; i < 3; i++) {
    if (await sameBytes(before, filePath, fsp)) return true;
    if (i) await new Promise((r) => setTimeout(r, 300)); // held for a moment
    await fsp.copyFile(before, filePath).catch(() => {});
  }
  return sameBytes(before, filePath, fsp);
}
// the complete copy a failed save left, under a name Open shows: "P (2).geostrix.json", the next free one. It keeps its own when it cannot be renamed -> its path
async function nameCopy(filePath, tmp, fsp) {
  const { dir, base } = path.parse(filePath), name = base.replace(/((\.(geostrix|geox))?\.json|\.geostrix)$/i, "");
  for (let i = 2; i < 1000; i++) {
    const to = path.join(dir, `${name} (${i}).geostrix.json`);
    try { await (await fsp.open(to, "wx")).close(); } catch (err) { if (err.code === "EEXIST") continue; return tmp; }
    return fsp.rename(tmp, to).then(() => to, async () => { await fsp.unlink(to).catch(() => {}); return tmp; });
  }
  return tmp;
}
// `beside` (the autosave, #5545): a target that stays locked is not copied over — a copy that stops half-way cuts the good file short. The complete new copy stays beside it and recovery reads it. -> that
// copy's path, or nothing when the file itself was replaced
// `ready` (a project's save, #6003): awaited once the new copy is whole on the disk, right before it replaces the file, and again before the copy over a locked one: the check and the backup.
// When it throws, nothing is replaced and the new copy goes
async function writeFileAtomic(filePath, data, encoding, fsp = fs.promises, { beside = false, ready } = {}) {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${++tmpCount}.tmp`;
  try { await fsp.writeFile(tmp, data, { encoding: encoding || "utf8", flag: "wx" }); await flushToDisk(tmp, fsp); }
  catch (err) { if (err.code !== "EEXIST") await fsp.unlink(tmp).catch(() => {}); throw err; }
  const last = async () => { try { return await ready?.(); } catch (err) { await fsp.unlink(tmp).catch(() => {}); throw err; } };
  await last();
  try { await fsp.rename(tmp, filePath); return; } catch (_) { /* target locked (viewer, sync client): copy instead */ }
  if (beside) return tmp;
  const before = await last();
  try { await fsp.copyFile(tmp, filePath); }
  catch (err) {
    const back = await putBack(filePath, before, fsp); // #6058
    const kept = await fsp.access(tmp).then(() => true, () => false), at = kept && before !== undefined ? await nameCopy(filePath, tmp, fsp) : tmp;
    const e = new Error(kept ? `${err.message} — the complete copy was kept at ${at}` : err.message);
    e.code = err.code; e.reason = err.message; if (kept) e.keptAt = at;
    if (back === false) e.cut = before || filePath;
    throw e;
  }
  await fsp.unlink(tmp).catch(() => {});
}

// TASKS.csv #4751 — the temp copies a failed write of `filePath` left behind (writeFileAtomic keeps the complete one when the copy over
// fails); all but the `keep` newest are removed. Only names this module makes (with or without the count, #4647)
async function tempsOf(filePath, fsp = fs.promises) { // newest first
  const dir = path.dirname(filePath), base = path.basename(filePath);
  const age = (n) => n.slice(base.length).split(".").slice(2, -1).map(Number); // [time, count]
  return (await fsp.readdir(dir).catch(() => [])).filter((n) => n.startsWith(base) && /^(\.\d+){2,3}\.tmp$/.test(n.slice(base.length)))
    .sort((a, b) => age(b)[0] - age(a)[0] || (age(b)[1] || 0) - (age(a)[1] || 0)).map((n) => path.join(dir, n));
}
async function sweepTemps(filePath, keep = 0, fsp = fs.promises) {
  for (const p of (await tempsOf(filePath, fsp)).slice(keep)) await fsp.unlink(p).catch(() => {});
}
// TASKS.csv #5545 — the files a recovery can be read from, in the order to try them: temp copies newer than the autosave, the autosave
// itself, then the older temps (of use only when it cannot be read). `old`: the pre-rename name, when there is no autosave
async function recoveryCopies(filePath, old, fsp = fs.promises) {
  const timeOf = (p) => fsp.stat(p).then((s) => (s.isFile() ? s.mtimeMs : null), () => null);
  const main = (await timeOf(filePath)) != null ? filePath : old && (await timeOf(old)) != null ? old : null;
  const mainAt = main ? await timeOf(main) : -Infinity;
  const newer = [], older = [];
  for (const p of await tempsOf(filePath, fsp)) ((await timeOf(p)) >= mainAt ? newer : older).push(p);
  return [...newer, ...(main ? [main] : []), ...older];
}
// the autosave's write, tried again every minute: a failure that lasts keeps one temp copy, the latest, and a success none
async function writeReplacing(filePath, data, fsp = fs.promises) {
  let kept;
  try { kept = await writeFileAtomic(filePath, data, "utf8", fsp, { beside: true }); }
  catch (err) { await sweepTemps(filePath, 1, fsp); throw err; }
  await sweepTemps(filePath, kept ? 1 : 0, fsp);
}

// TASKS.csv #4641 — work on one file goes one at a time, in the order asked (two saves of a project could finish the older one last). The key
// ignores case and slash direction, as Windows does; a failed job does not hold up the next. -> fn's own promise
const turns = new Map();
function withFileTurn(filePath, fn) {
  const key = path.resolve(String(filePath || "")).toLowerCase();
  const run = (turns.get(key) || Promise.resolve()).then(fn);
  const tail = run.catch(() => {}).then(() => { if (turns.get(key) === tail) turns.delete(key); });
  turns.set(key, tail);
  return run;
}

// TASKS.csv #5319 — what each project file looked like when it was opened or last written (time, size, a hash of its bytes), so a save can tell that another computer (OneDrive, a network drive)
// changed it since. The time alone is not enough (a sync client re-stamps files), so the content decides; the hash is made after the call returns and only awaited when the time differs, and it
// is taken in pieces so a large project does not hold the main process.
const HASH_PIECE = 4 << 20;
async function hashBytes(buf) {
  const h = createHash("sha1");
  for (let i = 0; i < buf.length; i += HASH_PIECE) { h.update(buf.subarray(i, i + HASH_PIECE)); if (i + HASH_PIECE < buf.length) await new Promise(setImmediate); }
  return h.digest("hex");
}
const hashFile = (filePath) => new Promise((resolve, reject) => { const h = createHash("sha1"); fs.createReadStream(filePath, { highWaterMark: HASH_PIECE }).on("data", (d) => h.update(d)).on("error", reject).on("end", () => resolve(h.digest("hex"))); });
function createSeenFiles(fsp = fs.promises, { leftOutFile } = {}) {
  const seen = new Map(), held = new Map(); // held (#6002): what was read and no tab has taken yet, by its number
  let lastHeld = 0;
  // TASKS.csv #6056 — the project files opened with a part left out, by the hash of their bytes (a name can be reused, copied or restored). leftOutFile(): where the list is kept over a restart
  let leftOut = null;
  const leftOuts = () => (leftOut ||= (async () => { try { const l = JSON.parse(await fsp.readFile(leftOutFile(), "utf8")); return new Set(Array.isArray(l) ? l : []); } catch { return new Set(); } })());
  const markLeftOut = async (hash) => {
    const all = await leftOuts();
    if (all.has(hash)) return;
    all.add(hash); if (all.size > 500) all.delete(all.values().next().value);
    if (leftOutFile) await writeFileAtomic(leftOutFile(), JSON.stringify([...all]), "utf8", fsp).catch(() => {}); // not kept over a restart then
  };
  const entry = (filePath, bytes, st) => { const hash = hashBytes(bytes); hash.catch(() => {}); return { filePath, mtimeMs: st.mtimeMs, size: st.size, hash }; };
  return {
    known: (key) => seen.has(key),
    // the file as just written (its stat is taken now)
    async note(key, filePath, bytes) {
      const st = await fsp.stat(filePath).catch(() => null);
      if (!st) return void seen.delete(key);
      seen.set(key, entry(filePath, bytes, st));
    },
    // TASKS.csv #6002 — a file READ is only held: opening a project that was already open noted the other person's version while the tab kept its own contents, and
    // the next save compared that version with itself and wrote over it. take() notes it once a tab holds it: the same window's (`owner`: the start of its keys), once.
    // `stamp`: the file's stat from before the read (a change during it then shows) -> the number to take it by. The oldest of 50 goes (importers use the same picker)
    hold(key, filePath, bytes, stamp) {
      held.set(++lastHeld, { key, was: entry(filePath, bytes, stamp) });
      if (held.size > 50) held.delete(held.keys().next().value);
      return lastHeld;
    },
    // leftOut (#6056): the tab holds it without the parts that could not be read
    async take(version, owner, leftOut = false) {
      const h = held.get(version);
      if (!h?.key.startsWith(owner)) return;
      held.delete(version); seen.set(h.key, h.was);
      if (leftOut) await markLeftOut(await h.was.hash);
    },
    async wasLeftOut(filePath) { const all = await leftOuts(); return all.size > 0 && all.has(await hashFile(filePath).catch(() => null)); },
    // #5730 — what is known of a file, to note beside the recovery copy, and to take back after a restart (never over what was seen since)
    async peek(key) {
      const was = seen.get(key);
      if (!was) return null;
      return { filePath: was.filePath, mtimeMs: was.mtimeMs, size: was.size, hash: await Promise.resolve(was.hash).catch(() => null) };
    },
    put(key, { filePath, mtimeMs, size, hash }) { if (!seen.has(key)) seen.set(key, { filePath, mtimeMs, size, hash: Promise.resolve(hash) }); },
    async changed(key, filePath) {
      const was = seen.get(key);
      if (!was) return false; // never seen here: nothing to compare with
      const st = await fsp.stat(filePath).catch(() => null);
      if (!st) return false; // gone: writing it again loses nothing
      if (st.size !== was.size) return true;
      // #5547 — the same size and time can hold other bytes (a program that restores the time), so the content is always compared: about 0.5 s for 200 MB, off the main thread
      if (await hashFile(filePath) !== await was.hash) return true;
      was.mtimeMs = st.mtimeMs; // only re-stamped
      return false;
    },
  };
}

const PROJECT_FILE = /\.geostrix(\.json)?$/i;
// TASKS.csv #4644 — `project` marks a project write whatever the file is called (older .geox.json / .json names too). Only a missing file
// means there is nothing to keep: any other failure throws, and the .bak that was there stays (the new one is made beside it, then moved
// over). `fsp` is injectable for tests. -> the .bak's path, or null
// TASKS.csv #5631 — a save that stopped half-way leaves the project cut short, and the try after it copied that over the good .bak. Unless the
// caller knows the file is as it was read or last written (`whole`), a project that does not parse never replaces a .bak: it is set aside as
// "<name>.unreadable-<time>" and the .bak stays. A file that cannot be read stops the write, as a failed backup does.
// A file too large to read as text is not called cut (GeoStrix writes no project that large, #4812): it is copied to the .bak as before
// TASKS.csv #5871 — the time in such a file's name, on this computer's clock: a file set aside at 17:06 on the 26th in British Columbia was named the 27th
function fileStamp(d = new Date()) {
  const p = (v, n = 2) => String(v).padStart(n, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
}
async function setAsideIfCut(filePath, fsp) {
  const data = await fsp.readFile(filePath).catch((err) => { if (err.code === "ERR_FS_FILE_TOO_LARGE") return null; throw err; });
  if (data === null) return false;
  try { JSON.parse(data.toString("utf8").replace(/^\uFEFF/, "")); return false; }
  catch (err) { if (!(err instanceof SyntaxError)) return false; /* only a parse error means cut short or damaged */ }
  if (!await fsp.stat(`${filePath}.bak`).then(() => true, (err) => { if (err.code === "ENOENT") return false; throw err; })) return false; // nothing to protect: it becomes the .bak
  const aside = `${filePath}.unreadable-${fileStamp()}-${++tmpCount}`;
  await fsp.copyFile(filePath, aside).catch(async (err) => { await fsp.unlink(aside).catch(() => {}); throw err; }); // no half copy left
  return aside;
}
// TASKS.csv #6056 — before a project with parts left out replaces a file, or any project a file that was opened so: the file and its .bak each get a copy under a name of its own, which no save
// writes to again (the .bak is replaced at every save), and which Open can show. A copy that cannot be made stops the save. -> [the .bak's copy, when there was one, the file's copy]
async function keepBoth(filePath, fsp) {
  const end = `${fileStamp()}-${++tmpCount}.json`, made = [];
  const copy = async (from, to) => { await fsp.copyFile(from, to, fs.constants.COPYFILE_EXCL); made.push(to); };
  try {
    await copy(`${filePath}.bak`, `${filePath}.bak-${end}`).catch((err) => { if (err.code !== "ENOENT") throw err; });
    await copy(filePath, `${filePath}.kept-${end}`);
  } catch (err) { for (const p of made) await fsp.unlink(p).catch(() => {}); throw err; }
  return made;
}
// TASKS.csv #6003 — `still`: asked once the copy is made; when the file changed under it the .bak stays as it was -> undefined
async function backupBeforeOverwrite(filePath, { project = false, whole = false, still, keep = false, copied = () => {} } = {}, fsp = fs.promises) {
  if (!project && !PROJECT_FILE.test(filePath)) return null;
  try { await fsp.stat(filePath); }
  catch (err) { if (err.code === "ENOENT") return null; throw err; }
  const bak = `${filePath}.bak`, tmp = `${bak}.${process.pid}.${Date.now()}.${++tmpCount}.tmp`;
  const both = keep && await keepBoth(filePath, fsp), aside = both ? both.at(-1) : !whole && await setAsideIfCut(filePath, fsp);
  if (aside && still && !await still()) return undefined;
  if (aside) { copied(aside, both && both.length > 1 ? both[0] : null); return keep ? aside : bak; }
  try {
    await fsp.copyFile(filePath, tmp);
    if (still && !await still()) return undefined;
    await fsp.rename(tmp, bak).catch(() => fsp.copyFile(tmp, bak)); // a sync client can hold the old .bak against a rename
    copied(bak); // #6058 — where the file as it is now was copied to
  } finally { await fsp.unlink(tmp).catch(() => {}); } // gone already after a rename
  return bak;
}

async function quarantineUnreadable(filePath, content) {
  try { JSON.parse(content); return null; } catch { /* unreadable */ }
  const stamp = fileStamp();
  const dest = path.join(path.dirname(filePath), `${path.basename(filePath).replace(/\.json$/i, "")}.unreadable-${stamp}.json`);
  await fs.promises.rename(filePath, dest);
  return dest;
}

// TASKS.csv #6028 — a small table saved beside an export the user has just chosen a name for ("<export>_samples_no_depth.csv"). The user did not choose this second name, so it never replaces a
// file: the next free number is taken ("... (2).csv"). A failure is told, not thrown: the export itself is saved. `fsp` is injectable for tests.
// A list of them (#6029: the surface program's QC samples too) is written one by one -> { beside: [an answer each] }
async function writeBeside(filePath, table, fsp = fs.promises) {
  if (Array.isArray(table)) { const beside = []; for (const one of table) beside.push(await writeBeside(filePath, one, fsp)); return { beside }; }
  const { end, content } = table || {};
  if (!/^_[a-z_]+\.csv$/.test(String(end)) || typeof content !== "string") return {};
  const { dir, name } = path.parse(filePath), tail = path.parse(end);
  for (let i = 1; i < 1000; i++) {
    const beside = path.join(dir, `${name}${tail.name}${i > 1 ? ` (${i})` : ""}${tail.ext}`);
    let handle;
    try { handle = await fsp.open(beside, "wx"); } catch (err) { if (err.code === "EEXIST") continue; return { besideError: err.message }; }
    try { await handle.writeFile(content, "utf8"); await handle.close(); return { beside }; }
    catch (err) { await handle.close().catch(() => {}); await fsp.unlink(beside).catch(() => {}); return { besideError: err.message }; } // our own half-written file
  }
  return { besideError: "No free name." };
}
module.exports = { writeBeside, fileStamp, holdSessionEnd, createSeenFiles, writeFileAtomic, withFileTurn, backupBeforeOverwrite, quarantineUnreadable, sweepTemps, writeReplacing, recoveryCopies };
