// TASKS.csv #5604 — the colour range of a 1D-inverted EM section: the 2nd to 98th percentile of the layers the data see, those whose middle is above their
// station's depth of investigation (every layer when no station has one), as the DC / IP section does (#1096). Two stations' deepest layers, 220 m below
// that depth, had set the top of the scale 1.7 decades over anything real.
// result: { thick, condMs[j][layer] (mS/m), doi[j] (m) }; js: the stations drawn -> log10 { lo, hi } and whether a layer drawn is below / above it
export function sectionColourRange(result, js) { // thickBy: a sounding's own layers (#5627)
  const every = [], seen = [];
  for (const j of js) {
    const doi = result.doi?.[j], thick = result.thickBy?.[j] || result.thick, tops = [0];
    for (const d of thick) tops.push(tops[tops.length - 1] + d);
    (result.condMs[j] || []).forEach((v, i) => {
      if (!(v > 0)) return;
      const x = Math.log10(v), middle = i < thick.length ? tops[i] + thick[i] / 2 : tops[i]; // the last layer has no bottom: its top
      every.push(x);
      if (Number.isFinite(doi) && middle <= doi) seen.push(x);
    });
  }
  const use = (seen.length ? seen : every).sort((a, b) => a - b);
  if (!use.length) return { lo: -1, hi: 3, below: false, above: false };
  const q = (p) => use[Math.round(p * (use.length - 1))];
  let lo = q(0.02), hi = q(0.98);
  if (hi - lo < 0.1) { const m = (lo + hi) / 2; lo = m - 0.5; hi = m + 0.5; } // one value: a decade around it
  return { lo, hi, below: every.some((x) => x < lo - 1e-9), above: every.some((x) => x > hi + 1e-9) };
}
