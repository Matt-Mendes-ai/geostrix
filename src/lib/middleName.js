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
