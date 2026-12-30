// TASKS.csv #6056 — a save kept two copies: the file it replaced (kept) and that file's .bak (keptBackup). Which one "Original kept" names. Matt, 2026-12-29: the good backup, when there is one.
import { readProjectBackup } from "./desktop.js";
import { expandPayloadSliced, fieldsFromPayload } from "./projectFields.js";
import { checkProjectFile } from "./projectFileCheck.js";
import { holeNamesAsText } from "./holeNameText.js";
import { withoutBadCounts } from "./storedCounts.js";

const count = (v) => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : 0);
// a copy read as Open reads it -> { data, left: what Open would leave out }; null when that cannot be told (not readable now, too large, from a newer GeoStrix)
async function look(path) {
  const res = await readProjectBackup(path, true);
  if (!res?.ok) return null;
  let data = null;
  try {
    data = JSON.parse(res.content);
    const chk = checkProjectFile(data), left = [];
    if (!chk.ok) return { data: null, left: ["*"] };
    if (chk.newer) return null;
    fieldsFromPayload(await expandPayloadSliced(holeNamesAsText(withoutBadCounts(data))), "", left);
    return { data, left };
  } catch { return { data, left: ["*"] }; }
}
// The replaced file when it is whole itself (a recovery saved over its good original: the newest good one), or when it cannot be told. Else its .bak, if that is whole and holds at least as many of
// what the file has lost (an older .bak can be from before the damaged model was made). Else the replaced file
export async function goodKept({ kept, keptBackup }) {
  if (!keptBackup) return kept;
  const file = await look(kept);
  if (!file?.left.length) return kept;
  const bak = await look(keptBackup);
  if (!bak || bak.left.length) return kept;
  return file.left.every((l) => count(bak.data[l.split(" (")[0]]) >= count(file.data?.[l.split(" (")[0]])) ? keptBackup : kept;
}
