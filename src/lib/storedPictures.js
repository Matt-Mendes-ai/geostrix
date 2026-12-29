// TASKS.csv #6004 — does a picture kept in a project file (a data: address) hold together? A cut one is drawn in part or not at all, with no word. Its form is looked at, not its colours: base64 text, the
// first bytes, and the end a file of its kind has. A letter changed inside it is not seen. Pure; loaded on use (lib/storedCounts.js).
import { b64ToBytes } from "./base64.js";

// the bytes a base64 text holds; -1 when it is none (#6004: atob throws on one, and the whole project did not open). Asked of the decoder itself, a piece at a time: a drape is megabytes, and a search for
// a wrong letter took ten times as long as reading the file. A piece of the wrong length had a blank or an "=" in it. setFromBase64: the app's own browser has it, twelve times as fast; Node 24 has not.
const PIECE = 65536;
let room = null;
const unpacked = (piece) => (Uint8Array.prototype.setFromBase64 ? (room ??= new Uint8Array(PIECE)).setFromBase64(piece).written : b64ToBytes(piece).length);
export const b64Size = (b64) => {
  if (typeof b64 !== "string") return -1;
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0, L = b64.length;
  try { for (let i = 0; i < L; i += PIECE) { const last = i + PIECE >= L; if (unpacked(b64.slice(i, i + PIECE)) !== (last ? Math.floor(((L - i) * 3) / 4) - pad : (PIECE * 3) / 4)) return -1; } } catch { return -1; }
  return (L / 4) * 3 - pad;
};

const text = (b) => String.fromCharCode(...b), u32 = (b, i) => b[i] * 2 ** 24 + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const SVG_END = /(<|%3c)(\/|%2f)svg(\s|%20)*(>|%3e)|<svg[^>]*\/>\s*$/i;
// the ends of the kinds a browser draws. at(from, to): those bytes, without unpacking the rest (a drape is megabytes)
const KINDS = [
  [(s) => s.startsWith("\x89PNG\r\n\x1a\n"), (n, at) => {
    if (text(at(n - 8, n - 4)) === "IEND") return true;
    for (let i = 8; i + 12 <= n;) { const b = at(i, i + 8); i += 12 + u32(b, 0); if (text(b.subarray(4)) === "IEND") return i <= n; } // something may follow it
    return false;
  }],
  [(s) => s.startsWith("\xff\xd8"), (n, at) => {
    const b = at(n - 2, n); if (b[0] === 0xff && b[1] === 0xd9) return true;
    const all = at(0, n); let i = 2; // past the parts before the picture: a thumbnail among them has an end of its own
    while (i + 4 <= n && all[i] === 0xff && all[i + 1] !== 0xda) i += 2 + all[i + 2] * 256 + all[i + 3];
    for (; i + 1 < n; i++) if (all[i] === 0xff && all[i + 1] === 0xd9) return true;
    return false;
  }],
  [(s) => s.startsWith("RIFF"), (n, at) => { const b = at(4, 8); return u32([b[3], b[2], b[1], b[0]], 0) + 8 <= n; }],
  [(s) => s.startsWith("GIF8"), (n, at) => at(n - 1, n)[0] === 0x3b],
];
export function pictureHolds(url) {
  if (typeof url !== "string" || !url) return false;
  if (!url.startsWith("data:")) return true; // an address
  const comma = url.slice(0, 300).indexOf(","), head = url.slice(5, comma);
  if (comma < 0) return false;
  const svg = /^image\/svg/i.test(head), body = url.slice(comma + 1);
  if (!/;base64$/i.test(head)) return !svg || SVG_END.test(body.slice(-2000));
  const n = b64Size(body);
  if (!(n > 0 && Number.isInteger(n))) return false;
  const at = (from, to) => { const a = Math.max(0, from), start = Math.floor(a / 3); return b64ToBytes(body.slice(start * 4, Math.ceil(to / 3) * 4)).subarray(a - start * 3, to - start * 3); };
  if (svg) return /^(\xef\xbb\xbf)?\s*</.test(text(at(0, 99))) && SVG_END.test(text(at(n - 2000, n)));
  const first = text(at(0, Math.min(n, 12))), kind = KINDS.find(([is]) => is(first));
  return kind ? kind[1](n, at) : !/^image\/(png|jpe?g|webp|gif)/i.test(head); // a kind this does not know: as it is
}

// pages or templates as stored, a repeated picture once in `images` (lib/layoutImagePool.js) -> null when all hold, else { kept: the pages with null for those that do not, names: the pages they are on }
export function pagePictures(stored) {
  const pooled = stored?.__layoutImages ? stored : null, items = pooled ? pooled.items : stored;
  if (!Array.isArray(items)) return null;
  const sound = new Map(), holds = (url) => { if (!sound.has(url)) sound.set(url, pictureHolds(url)); return sound.get(url); }, names = [];
  const poolHolds = (pooled?.images || []).map((u) => typeof u === "string" && holds(u));
  const bad = (v) => (typeof v === "string" ? /^data:image\/[^,\s]*,/.test(v.slice(0, 300)) && !holds(v) : pooled && Number.isInteger(v?.__img) && Object.keys(v).length === 1 && !poolHolds[v.__img]);
  const walk = (v) => {
    if (bad(v)) return null;
    if (!v || typeof v !== "object") return v;
    let out = null;
    for (const k of Object.keys(v)) { const w = walk(v[k]); if (w !== v[k]) { out ??= Array.isArray(v) ? v.slice() : { ...v }; out[k] = w; } }
    return out || v;
  };
  const kept = items.map((p, i) => { const q = walk(p); if (q !== p) names.push([p?.name, p?.id].find((s) => typeof s === "string" && s) ?? `no. ${i + 1}`); return q; });
  return names.length ? { kept: pooled ? { ...pooled, images: pooled.images.map((u, i) => (poolHolds[i] ? u : null)), items: kept } : kept, names } : null;
}
