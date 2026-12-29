// TASKS.csv #6024 — how the X-Y scatter's two elements were chosen before: one pass over every sample per element. The reference xyPickOnce6024 compares with.
const LEADS = ["Cu", "Au", "Ag", "Zn", "Pb", "Mo", "Ni", "Co", "U", "Li", "Sn", "W", "Fe", "Mn", "Al"], MIN = 10;
export function oldLead(samples, valueOf, levels) {
  let best = null, bestShare = 0;
  for (const sym of LEADS) {
    let n = 0, hi = 0;
    for (const s of samples || []) { if (s?.values?.[sym] == null) continue; const v = valueOf(s, sym); if (v == null || !Number.isFinite(v)) continue; n++; if (v >= levels[sym]) hi++; }
    const share = n ? hi / n : 0;
    if (share > bestShare) { best = sym; bestShare = share; }
  }
  return best;
}
export function oldPartner(rows, lead, symbols) {
  const cands = (symbols || []).filter((s) => s && s !== lead);
  if (!cands.length) return null;
  const pos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.log10(n) : null; };
  const leadLogs = lead ? (rows || []).map((r) => pos(r?.values?.[lead])) : null;
  const found = [];
  let most = null, mostN = -1, top = 0;
  for (const s of cands) {
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, have = 0;
    (rows || []).forEach((r, i) => {
      const y = pos(r?.values?.[s]);
      if (y == null) return;
      have++;
      const x = leadLogs ? leadLogs[i] : null;
      if (x == null) return;
      n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
    });
    if (have > mostN) { mostN = have; most = s; }
    if (n < MIN) continue;
    const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
    if (!(vx > 0 && vy > 0)) continue;
    const r = Math.abs((sxy - (sx * sy) / n) / Math.sqrt(vx * vy));
    found.push({ s, r, n });
    if (n > top) top = n;
  }
  let best = null, bestR = -1;
  for (const { s, r, n } of found) if (2 * n >= top && r > bestR) { bestR = r; best = s; }
  return best || (mostN > 0 ? most : null);
}
