// TASKS.csv #2852 — a long name's tail, kept whole when the name is cut (components/MiddleName.jsx). Pure.
// the part kept whole: what follows the last ' — ' (a filter product's suffix) or else the last 16 characters
export function nameTail(name) {
  const s = String(name ?? "");
  // TASKS.csv #4197 (#4191 (2), Kendal review) — the grid names of one survey all read alike (cut after their shared start) in a narrow row: names from 13 characters
  // keep their second half whole (at most 16), so the part that differs (TMI / RTP / K) shows
  if (s.length <= 12) return "";
  const dash = s.lastIndexOf(" — ");
  const n = s.length <= 24 ? Math.ceil(s.length / 2) : 16, sep = Math.max(s.lastIndexOf("_", s.length - n), s.lastIndexOf("-", s.length - n), s.lastIndexOf(" ", s.length - n)); // a whole token: '_TMI_25m.grd'
  const t = dash > 0 && s.length - dash <= 40 ? s.slice(dash) : s.length <= 24 && sep > 0 && s.length - sep <= n + 6 ? s.slice(sep) : s.slice(-n);
  return t.length < s.length ? t : "";
}

// TASKS.csv #4278 (Kendal review) — 14 raster cards of one contractor's set all read '23141_Ken…': the start every name shares, cut back to a token
// boundary ('_', '-', ' ', '.'), so the cards can show what follows it. "" with fewer than 2 names or under 6 characters shared. -> the shared start
export function sharedHead(names) {
  const list = (names || []).map((n) => String(n ?? ""));
  if (list.length < 2) return "";
  let n = list[0].length;
  for (const s of list) { let i = 0; while (i < n && i < s.length && s[i] === list[0][i]) i++; n = i; }
  if (list.some((s) => s.length === n)) return ""; // #5365 — a name another one extends (a grid and its filtered copy) was cut down to "m)"
  const head = list[0].slice(0, n), cut = Math.max(head.lastIndexOf("_"), head.lastIndexOf("-"), head.lastIndexOf(" "), head.lastIndexOf("."));
  const out = cut >= 0 ? head.slice(0, cut + 1) : "";
  return out.length >= 6 && list.every((s) => s.length > out.length) ? out : "";
}
// each name's own shared start: the longest sharedHead it makes with any one other name, so one card named otherwise (a per-hole grid beside a
// contractor's set) does not undo the rest. -> Map(name -> head)
export function sharedHeads(names) {
  const list = [...new Set((names || []).map((n) => String(n ?? "")))], out = new Map();
  for (const a of list) {
    let best = "";
    for (const b of list) if (b !== a) { const h = sharedHead([a, b]); if (h.length > best.length) best = h; }
    out.set(a, best);
  }
  return out;
}
