// TASKS.csv #5542 (results review of v0.2.37) — where a body's grades really part from its host's, and whether its edge is sharp. No deposit style is assumed:
// both are read from the samples.
const GAP_RATIO = 4, LOW_SHARE = 0.05, EDGE_STEP = 0.5, TOUCH_M = 1;
export const SHARP_SHARE = 0.5, MIN_CONTACTS = 6;
const medianOf = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

// The results on the detection floor are left out of the split (#4230: the split fell just above the floor). When nothing lies between them and the rest over a
// factor of GAP_RATIO, the floor IS the host and the split of what is left falls inside the body: the break is the body's own lower edge (the value LOW_SHARE of
// it lies below). over: the measured grades; those at or below the floor (between two detection limits, #5573) are host too. -> the break, or null (the grades start right above the floor)
export function floorBreak(over, floor) {
  if (!floor) return null;
  const s = over.filter((v) => v > floor.floor * (1 + 1e-9)).sort((a, b) => a - b);
  if (s.length < 20) return null;
  const low = s[Math.floor(LOW_SHARE * s.length)];
  return low >= GAP_RATIO * floor.floor ? low : null;
}

// A contact analysis along the holes: at each place where the grade crosses the cut-off between two samples that touch, the step from the lowest of the two samples
// outside to the highest of the two inside (two, so the sample that straddles the edge does not hide it), against the step between the two groups' medians.
// samples: [{ hole_id, from, to, value }] -> { contacts, share (of them at least half the groups' step), sharp }
export function edgeSharpness(samples, cutoff) {
  const by = new Map(), hi = [], lo = [], log = (v) => Math.log10(v);
  for (const s of samples) {
    if (!(s.value > 0) || !(s.to > s.from) || (s.lt && s.value >= cutoff)) continue; // lt (#5072): reported '<', a low grade of unknown value
    (s.value >= cutoff ? hi : lo).push(log(s.value));
    (by.get(s.hole_id) || by.set(s.hole_id, []).get(s.hole_id)).push(s);
  }
  const apart = medianOf(hi) - medianOf(lo);
  let contacts = 0, sharp = 0;
  if (apart > 0) for (const P of by.values()) {
    P.sort((a, b) => a.from - b.from);
    const touch = (i) => i >= 0 && i + 1 < P.length && P[i + 1].from - P[i].to <= TOUCH_M;
    for (let i = 0; i + 1 < P.length; i++) {
      const up = P[i + 1].value >= cutoff;
      if ((P[i].value >= cutoff) === up || !touch(i)) continue;
      const a = [P[i].value, touch(i - 1) ? P[i - 1].value : P[i].value], b = [P[i + 1].value, touch(i + 1) ? P[i + 2].value : P[i + 1].value];
      const [out, inn] = up ? [a, b] : [b, a];
      contacts++;
      if (log(Math.max(inn[0], inn[1])) - log(Math.min(out[0], out[1])) >= EDGE_STEP * apart) sharp++;
    }
  }
  const share = contacts ? sharp / contacts : 0;
  return { contacts, share, sharp: contacts >= MIN_CONTACTS && share >= SHARP_SHARE };
}
