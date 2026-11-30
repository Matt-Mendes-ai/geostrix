// TASKS.csv #1733 (review #1645, Copley) — the lift and drift the project's own holes show, for the Target panel's 'Lift / Drift °/100 m'
// (its hint said 'use your own holes' surveys' while 526 gyro stations sat in the project). Per hole, from its first to its last survey
// station: lift = how much it flattened (dip, stored positive down, getting smaller) and drift = how far its azimuth turned clockwise, each
// per 100 m; the median over the inclined holes surveyed over at least `minSpanM`. Vertical holes (steeper than 85°) have no azimuth to drift.
// TASKS.csv #4284 (Kendal review) — the row at depth 0 of a hole is the collar table's set-up attitude, not a measurement: it counted a hole with ONE station and made a 15° step between a collar azimuth
// (270) and the first station (285) at 230 m a drift of 4.2 °/100 m (lift 0.98 / drift 3.66 with it, 1.07 / 2.73 on the downhole stations alone, 10 m apart at a 449 m target). A depth-0 row is left out
// when a deeper station exists, and a hole needs two real stations. The span the rate rests on is returned (spanMin, spanMax) for the line.
// survey: [{ hole_id, depth, azimuth, dip }] -> null or { lift, drift, holes, spanMin, spanMax }
export function surveyDeviation(survey, { minSpanM = 30, maxDip = 85, collars = null } = {}) {
  const setup = new Map(); for (const c of collars || []) { const az = Number(c.azimuth), dip = Number(c.dip); if (Number.isFinite(az) && Number.isFinite(dip)) setup.set(c.hole_id, { az, dip }); }
  const by = new Map();
  for (const s of survey || []) {
    const d = Number(s.depth), dip = Number(s.dip), az = Number(s.azimuth);
    if (!Number.isFinite(d) || !Number.isFinite(dip) || !Number.isFinite(az)) continue;
    (by.get(s.hole_id) || by.set(s.hole_id, []).get(s.hole_id)).push({ d, dip, az });
  }
  const lifts = [], drifts = [], spans = [];
  for (const [hid, st] of by) {
    if (st.length < 2) continue;
    st.sort((a, b) => a.d - b.d);
    // #4284 — the row at 0 m that IS the collar table's attitude (the importer writes it) is the set-up, not a station: left out when a deeper station exists
    const su = setup.get(hid);
    if (su && st.length > 1 && st[0].d <= 0 && Math.abs(((st[0].az - su.az + 540) % 360) - 180) < 0.05 && Math.abs(Math.abs(st[0].dip) - Math.abs(su.dip)) < 0.05) st.shift();
    if (st.length < 2) continue;
    const a = st[0], b = st[st.length - 1], span = b.d - a.d;
    if (span < minSpanM || Math.abs(a.dip) > maxDip) continue;
    spans.push(span);
    const turn = ((b.az - a.az + 540) % 360) - 180; // the shorter way round
    lifts.push(((Math.abs(a.dip) - Math.abs(b.dip)) / span) * 100);
    drifts.push((turn / span) * 100);
  }
  if (!lifts.length) return null;
  const med = (v) => { const s = v.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return { lift: med(lifts), drift: med(drifts), holes: lifts.length, spanMin: Math.round(spans.reduce((a, v) => (v < a ? v : a), Infinity)), spanMax: Math.round(spans.reduce((a, v) => (v > a ? v : a), -Infinity)) };
}
