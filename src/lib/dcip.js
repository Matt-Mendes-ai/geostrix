// TASKS.csv #322 — 2D DC resistivity / IP line data: reading the CSV, placing the line, and turning the
// inverted section into 3D block-model cells. Pure functions (the panel is DcipPanel.jsx; the inversion is
// python-sidecar/app/geophys/dcip2d.py).
//
// The CSV is one row per reading with the four electrode positions as DISTANCES ALONG THE LINE (m): A and B
// (current), M and N (potential). A pole-dipole or pole-pole survey leaves B and/or N blank (at "infinity").
// Apparent resistivity in ohm.m; chargeability (optional) in mV/V. The line itself is placed by its start
// and end coordinates in the project CRS (distance 0 = start).
import { terrainElevationAt } from "./inversion.js";
import { arrMax, arrMin, median } from "./arrayStats.js"; // TASKS.csv #1114
import { supportEnvelope } from "./supportEnvelope.js"; // TASKS.csv #681 — the shown / hidden rule in the CSV
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { isTqipdbPlot, parseTqipdbPlot, tqipdbLineName, isZongeGdd, parseZongeGdd } from "./tqipdbPlot.js"; // TASKS.csv #4077 — Zonge TQIPdb plot-point tables

const norm = (h) => String(h).trim().replace(/^["']+|["']+$/g, "").toLowerCase().replace(/[\s()\[\]./-]+/g, "_").replace(/_+$/, ""); // #4065: a quoted header ("F1x")
// TASKS.csv #600 — contractor TDIP files (IRIS / Geosoft-style .dat / .ipg, e.g. a BC ARIS pole-dipole survey):
// T1X / T2X current, R1X / R2X potential, RHO, and MX = the chargeability (mV/V). "mx" used to be an alias of
// the M electrode, which would have read the chargeability column as an electrode position.
// TASKS.csv #4059 — Zonge TQIPdb .dat (C1X C2X P1X P2X C1Z … C1Y … RxDipole PltPt Nlevel SP I Vp Res Phz SD Nstack): the X columns are the electrodes' chainage along the
// line (c1x ... p2x below); its Y columns hold the line's name and its Z columns the elevations (0 in a plain line file), neither a position along the line
const ALIASES = {
  // TASKS.csv #4065 — f1x f2x m1x m2x (MIMDAS, and the Zonge files that name the dipoles that way), f1 f2 m1 m2 (the older IPBASE files), 'ResMeas' (the measured resistivity of a Zonge table that also holds a calculated one), t1y t2y r1y r2y (the same IRIS file along y)
  a: ["a", "c1", "t1x", "a_x", "ax", "a_pos", "tx1", "c1_x", "c1x", "f1x", "t1y", "f1"],
  b: ["b", "c2", "t2x", "b_x", "bx", "b_pos", "tx2", "c2_x", "c2x", "f2x", "t2y", "f2"],
  m: ["m", "p1", "r1x", "m_x", "m_pos", "rx1", "p1_x", "p1x", "m1x", "r1y", "m1"],
  n: ["n", "p2", "r2x", "n_x", "nx", "n_pos", "rx2", "p2_x", "p2x", "m2x", "r2y", "m2"],
  rho: ["rho", "rho_a", "rhoa", "app_res", "apparent_resistivity", "resistivity", "res", "rhoa_ohm_m", "rho_ohm_m", "ra", "ra_ohm_m", "app_rho", "2drho", "appres", "apprho", "resmeas"], // ra: #1660 (SJ Geophysics)
  ip: ["ip", "m_mv_v", "chargeability", "charg", "chg", "mv_v", "ma", "mx", "eta", "ip_mv_v"],
  // TASKS.csv #4059 — FREQUENCY-domain IP: a phase in mrad (Zonge's Phz), not a chargeability. Read into the IP column with ipKind "phase" (below), never as mV/V.
  phase: ["phz", "phase", "phz_mrad", "phase_mrad", "ip_phase", "ip_phase_mrad", "fd_phase", "phs"],
  // TASKS.csv #683 — a per-reading error column (what it measures differs between receivers, so the panel asks)
  err: ["sd", "dev", "std", "stdev", "std_dev", "error", "err", "rho_err", "rho_sd", "mx_sd", "m_sd", "ip_err"],
};

// TASKS.csv #600 — a line file that is not a plain CSV: contractor TDIP exports put metadata lines first
// (DATATYPE:TDIP, LINE:... ARRAY:PLDP ...) and then a WHITESPACE-separated table with '*' for an electrode at
// infinity. Finds the header line (the first one naming an A and an M electrode column), splits the rest on
// whitespace, keeps rows with the header's column count. Returns { headers, rows, note } or null when the text
// has no such header (then it is read as an ordinary CSV).
export const threeDError = (n, offline) => tr("This is a 3D IP survey: electrodes on {n} lines, {offline} reading(s) with current and potential on different lines. Read it with \"3D array\" below, or load the contractor's 3D model under Block models.", { n, offline }); // #1660 / #1784
export function parseDcipWhitespaceText(text, { currentUnit = null } = {}) {
  if (isZongeGdd(text)) return parseZongeGdd(text); // TASKS.csv #4082 — a raw Zonge dump: the electrodes as recorded, the repeats averaged
  if (isTqipdbPlot(text)) return parseTqipdbPlot(text); // TASKS.csv #4077 — Zonge TQIPdb "Line PltPt Nlevel Res Mx": plot points, the electrodes rebuilt from the array
  const lines = String(text).split(/\r?\n/);
  const isA = (t) => ALIASES.a.includes(norm(t)), isM = (t) => ALIASES.m.includes(norm(t));
  const hi = lines.findIndex((l) => { const t = l.trim().split(/\s+/); return t.length >= 4 && t.some(isA) && t.some(isM); });
  if (hi < 0) return null;
  // TASKS.csv #4065 — a TAB-delimited table with empty cells (an IP[0] .. IP[13] block of which the first are blank) lost every row to the whitespace split
  const tabbed = lines[hi].includes("\t"), cut = (l) => (tabbed ? l.replace(/\r$/, "").split("\t").map((x) => x.trim()) : l.trim().split(/\s+/));
  const headers = cut(lines[hi]);
  // TASKS.csv #1784 — the 3D check (#1660, below) first, from the two line columns alone: Kodiak's 19 MB 3D export built 19,000
  // row objects (about 270 ms) only to be refused
  const ci = headers.findIndex((h) => norm(h) === "c1_line"), pi = headers.findIndex((h) => norm(h) === "p1_line");
  if (ci >= 0 && pi >= 0) {
    const seen = new Set(); let offline = 0;
    for (let k = hi + 1; k < lines.length; k++) {
      const l = lines[k].trim();
      if (!l || l.startsWith("/")) continue;
      const t = tabbed ? cut(l) : l.split(/\s+/);
      if (t.length !== headers.length) continue;
      seen.add(t[ci]); seen.add(t[pi]); if (t[ci] !== t[pi]) offline++;
    }
    if (seen.size > 1) return { headers, rows: [], note: "", error: threeDError(seen.size, offline) };
  }
  const rows = [];
  let skipped = 0;
  for (const l of lines.slice(hi + 1)) {
    if (!l.trim() || l.trim().startsWith("/")) continue;
    const t = cut(l);
    if (t.length !== headers.length) { skipped++; continue; }
    rows.push(Object.fromEntries(headers.map((h, i) => [h, t[i]])));
  }
  const meta = lines.slice(0, hi).map((l) => l.trim()).filter(Boolean).join(" · ");
  // TASKS.csv #1660 (review #1646, Kodiak) — a 3D IP export (SJ Geophysics: C1_line ... P2_line, offline currents) is not one 2D line: chained
  // along its local X it gave nonsense. Said, and nothing is read from it here.
  const lineCol = (k) => headers.find((h) => norm(h) === `${k}_line`);
  const c1l = lineCol("c1"), p1l = lineCol("p1");
  if (c1l && p1l) {
    const lines3d = new Set(); let offline = 0;
    for (const r of rows) { lines3d.add(r[c1l]); lines3d.add(r[p1l]); if (r[c1l] !== r[p1l]) offline++; }
    if (lines3d.size > 1) return { headers, rows: [], note: "", error: threeDError(lines3d.size, offline) };
  }
  // TASKS.csv #1326 — a Geosoft IP file can hold Vp and I but no apparent resistivity: nothing could be imported from it
  const made = addRhoFromVpI(headers, rows, meta, currentUnit);
  const note = tr("Whitespace-separated line file{v}; {rows} readings{v2}.", { v: meta ? ` (${meta.slice(0, 160)})` : "", rows: rows.length, v2: !made && skipped ? tr(", {skipped} line(s) with a different column count skipped", { skipped }) : "" });
  if (made) {
    if (made.need) return { headers, rows, note, needsCurrentUnit: made.need }; // #5499 — no unit anywhere: the caller asks, then reads again
    return { headers: [...headers, "RHO"], rows, currentUnit: made.unit, note: `${note} ${computedRhoNote(made.unit)}${negativeVoltageNote(made.negative)}` };
  }
  return { headers, rows, note };
}
// Apparent resistivity = K x V / I, K = 2 pi / (1/AM - 1/BM - 1/AN + 1/BN), an electrode at infinity leaving its terms out. Vp in mV and I in A, as these files state them:
// 28944Z's 10050N.IPG gives 5,427 ohm.m on its first reading, and the contractor's own 10050N.ARW lists 5,424 for it.
export function apparentResistivity(a, b, m, n, vpMv, iA, signed = false) {
  if (a == null || m == null || !(iA > 0)) return null;
  const g = electrodeFactor(a, b, m, n);
  if (!Number.isFinite(g) || g === 0) return null;
  return ((2 * Math.PI) / (signed ? g : Math.abs(g))) * ((vpMv / 1000) / iA);
}
function electrodeFactor(a, b, m, n) {
  const inv = (p, q) => (p == null || q == null ? 0 : Math.abs(p - q) > 1e-9 ? 1 / Math.abs(p - q) : NaN);
  return inv(a, m) - inv(b, m) - inv(a, n) + inv(b, n);
}
// TASKS.csv #5500 — potential electrodes written the other way round give a negative voltage and a negative factor: the same reading. Where the
// file's voltage signs follow its electrode order (95 % of the readings or more) the signed factor is used; else its size, as before, and a
// negative voltage is left out. Never flipped one by one: a truly negative reading is noise. list: [[a, b, m, n, vp]]
export function signsFollowElectrodes(list) {
  const x = list.map(([a, b, m, n, v]) => ({ v, g: a == null || m == null ? NaN : electrodeFactor(a, b, m, n) })).filter((r) => Number.isFinite(r.g) && r.g && r.v);
  return x.some((r) => r.v < 0) && x.filter((r) => r.v < 0 === r.g < 0).length >= 0.95 * x.length;
}
export function computedRhoNote(u) {
  const note = tr("Resistivity computed from Vp (mV), I ({u}) and electrode positions.", { u });
  return note;
}
export function negativeVoltageNote(n) {
  const note = n ? ` ${tr("{n} negative-voltage reading(s) left out.", { n })}` : "";
  return note;
}
// TASKS.csv #5499 — the current's unit, from the column's own name ("I(mA)", "Current [A]") or the header block ("Tx current: milliamps").
// A current in mA read as amperes gives a resistivity 1,000 times too low, so nothing is guessed from the size of the numbers.
const unitOf = (s) => (/^(ma|milli-?a|milli-?amp(ere)?s?)$/i.test(s) ? "mA" : /^(a|amps?|amperes?)$/i.test(s) ? "A" : null);
function currentColumn(headers) {
  for (const h of headers) {
    const m = String(h).trim().replace(/^["']+|["']+$/g, "").match(/^(?:tx[\s_]*)?(?:i|current)(?:[\s_/:.-]*[([{]\s*(?:in\s+)?([a-z-]+)\s*[)\]}]|[\s_/:.-]+(?:in[\s_]+)?([a-z-]+))?$/i);
    if (!m) continue;
    const said = m[1] || m[2], unit = said ? unitOf(said) : null;
    if (!said || unit) return { name: h, unit };
  }
  return null;
}
function blockCurrentUnit(meta) {
  const ma = /\b(?:i|current)\b[^·,;]{0,12}?\b(?:milli-?amp(?:ere)?s?|ma)\b/i.test(meta);
  // a bare "in A" only with a capital A: "current in a dipole" declares nothing
  const a = /\b(?:i|current)\b(?:\s+units?)?\s*(?:[([{]\s*(?:in\s+)?(?:a|amps?|amperes?)\s*[)\]}]|(?:is\s+)?(?:[:=]\s*)?(?:in\s+)?(?:amps?|amperes?)(?![a-z-]))/i.test(meta) || /\b(?:[Ii]|[Cc][Uu][Rr][Rr][Ee][Nn][Tt])\b\s*(?:is\s+)?in\s+A(?![A-Za-z-])/.test(meta);
  if (ma || a) return ma === a ? null : ma ? "mA" : "A";
  return /\bI\b[^·]{0,20}\bmA\b/.test(meta) ? "mA" : null; // "I and Vp in mA" (#1660)
}
// -> false (nothing to compute) | { unit } (rows now hold RHO) | { need } (no unit declared and none given)
function addRhoFromVpI(headers, rows, meta, asked) {
  const g = guessDcipColumns(headers);
  const vp = headers.find((h) => norm(h) === "vp"), cur = currentColumn(headers);
  if (g.rho || !vp || !cur || !g.a || !g.m) return false;
  const unit = cur.unit || blockCurrentUnit(meta) || asked;
  const at = (r) => [num(r[g.a]), g.b ? num(r[g.b]) : null, num(r[g.m]), g.n ? num(r[g.n]) : null, num(r[vp])];
  const signed = signsFollowElectrodes(rows.map(at));
  const rhoAt = (r, k) => apparentResistivity(...at(r), num(r[cur.name]) * k, signed);
  if (!unit) {
    const rhoA = rows.map((r) => rhoAt(r, 1)).filter((v) => v > 0);
    if (!rhoA.length) return false;
    return { need: { median: median(rows.map((r) => num(r[cur.name])).filter((x) => x > 0)), lo: rhoA.reduce((s, v) => Math.min(s, v)), hi: rhoA.reduce((s, v) => Math.max(s, v)) } }; // resistivities with the current in A
  }
  let negative = 0;
  for (const r of rows) { const v = rhoAt(r, unit === "mA" ? 1 / 1000 : 1); r.RHO = v == null ? "" : String(v); if (v < 0) negative++; }
  return { unit, negative };
}
// TASKS.csv #5570 — files whose currents clearly differ (A beside mA is 1,000 times) get their own question: in order of median current,
// apart where one is more than 30 times the next
export function groupCurrentNeeds(needs) {
  const groups = [];
  let last = 0;
  for (const n of [...needs].sort((a, b) => a.median - b.median)) {
    if (!groups.length || n.median > 30 * last) groups.push([]);
    groups.at(-1).push(n);
    last = n.median;
  }
  return groups;
}
// TASKS.csv #5499 — one question per import: the median currents and the resistivities of every file that needs the unit, taken together
export function joinCurrentNeeds(needs) {
  return needs.reduce((s, x) => ({ iLo: Math.min(s.iLo, x.median), iHi: Math.max(s.iHi, x.median), lo: Math.min(s.lo, x.lo), hi: Math.max(s.hi, x.hi) }), { iLo: Infinity, iHi: -Infinity, lo: Infinity, hi: -Infinity });
}
// Two passes: the full header (units included: "M (mV/V)" -> m_mv_v, a chargeability) first, then the header
// without a bracketed unit ("Rho_a (ohm.m)" -> rho_a). A header is used for one field only.
// TASKS.csv #4059 — what the IP column holds: a time-domain chargeability (mV/V) or a frequency-domain phase (mrad)
export const IP_KINDS = { chargeability: { name: "Chargeability", unit: "mV/V" }, phase: { name: "IP phase", unit: "mrad" } };
export const ipKindOfColumn = (col) => (col != null && ALIASES.phase.includes(norm(String(col).replace(/\(.*?\)|\[.*?\]/g, "")).replace(/_+$/, "")) ? "phase" : "chargeability");
export function guessDcipColumns(headers) {
  const out = {};
  const used = new Set();
  const forms = [(h) => norm(h), (h) => norm(String(h).replace(/\(.*?\)|\[.*?\]/g, ""))];
  for (const form of forms) {
    for (const [key, names] of Object.entries(ALIASES)) {
      if (out[key]) continue;
      const hit = headers.find((h) => !used.has(h) && names.includes(form(h)));
      if (hit) { out[key] = hit; used.add(hit); }
    }
  }
  if (out.phase) { if (!out.ip) out.ip = out.phase; delete out.phase; } // #4059 — a phase column is the IP column when there is no chargeability one
  return out;
}

const num = (v) => { if (v == null || String(v).trim() === "" || /^(\*|na|nan|null|inf)$/i.test(String(v).trim())) return null; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };

// #4969 — a cell that is neither a number nor "no electrode" is damage, not a pole
const unreadable = (v) => v != null && String(v).trim() !== "" && num(v) == null && !/^(\*|na|nan|null|-?inf(inity)?)$/i.test(String(v).trim());

// rows: objects keyed by header. Returns { readings: [[a, b|null, m, n|null]], rho, ip|null, skipped, spacing, span, array }.
// TASKS.csv #2704 — ip holds null where a reading has a resistivity but no chargeability ('*'); ipRequest() turns that into the
// sidecar's chargeability + ipUse
export function ipRequest(ip) {
  if (!Array.isArray(ip) || !ip.some((v) => v != null)) return null;
  const use = ip.map((v) => v != null);
  return { chargeability: ip.map((v) => (v == null ? 0 : v)), ...(use.every(Boolean) ? {} : { ipUse: use }) };
}
export function parseDcipRows(rows, mapping) {
  const readings = [], rho = [], ip = [], err = [];
  let skipped = 0, noIp = 0; // noIp: TASKS.csv #2076 / #2704 — readings with a resistivity but no chargeability: kept (ip null), for the resistivity model only
  const useIp = !!mapping.ip, useErr = !!mapping.err; // err: #683 — null where a reading has none
  for (const r of rows) {
    let a = num(r[mapping.a]), b = mapping.b ? num(r[mapping.b]) : null, m = num(r[mapping.m]), n = mapping.n ? num(r[mapping.n]) : null;
    if ([mapping.a, mapping.b, mapping.m, mapping.n].some((k) => k && unreadable(r[k]))) { skipped++; continue; }
    // #600 — a pole written in the FIRST column ('*' in T1X, the electrode in T2X) is the same pole array
    if (a == null && b != null) { a = b; b = null; }
    if (m == null && n != null) { m = n; n = null; }
    const v = num(r[mapping.rho]);
    const c = useIp ? num(r[mapping.ip]) : null;
    if (a == null || m == null || !(v > 0)) { skipped++; continue; }
    if (useIp && c == null) noIp++; // #2704 — kept: the DC model uses it, the IP model does not (the request's ipUse)
    readings.push([a, b, m, n]); rho.push(v); if (useIp) ip.push(c);
    if (useErr) { const e = num(r[mapping.err]); err.push(e != null && e >= 0 ? e : null); }
  }
  const pos = [...new Set(readings.flat().filter((x) => x != null))].sort((p, q) => p - q);
  let spacing = Infinity;
  for (let i = 1; i < pos.length; i++) { const d = pos[i] - pos[i - 1]; if (d > 1e-6 && d < spacing) spacing = d; }
  const poleB = readings.some((r) => r[1] == null), poleN = readings.some((r) => r[3] == null);
  const array = poleB && poleN ? "pole-pole" : poleB ? "pole-dipole" : poleN ? "dipole-pole" : "dipole-dipole (or any 4-electrode array)";
  // #4980 — an IP column with nothing in it is no IP
  const anyIp = ip.some((v) => v != null);
  return { readings, rho, ip: anyIp ? ip : null, ipKind: anyIp ? ipKindOfColumn(mapping.ip) : null /* #4059 */, err: useErr ? err : null, skipped, noIp: anyIp ? noIp : 0, spacing: Number.isFinite(spacing) ? spacing : null, span: pos.length ? [pos[0], pos[pos.length - 1]] : null, array };
}

// TASKS.csv #602 — `scale` = ground metres per file metre (the chaining scale fitted from the stations, e.g.
// 0.985): the 3D placement of distance s is start + u·s·scale, so the section lines up with the surveyed stations
// end to end. The inversion itself still works in the file's distances (they are what the readings were computed in).
export function lineGeometry(start, end, scale = 1) {
  const dx = end[0] - start[0], dy = end[1] - start[1], len = Math.hypot(dx, dy);
  if (!(len > 0)) return null;
  const u = [dx / len, dy / len];
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const azimuth = ((Math.atan2(u[0], u[1]) * 180) / Math.PI + 360) % 360;
  return { u, length: len, azimuth, scale: k, at: (s) => [start[0] + u[0] * s * k, start[1] + u[1] * s * k] };
}

// TASKS.csv #634 — the line placed from two points the user knows, each at a position along the line (normally the
// first and last electrode, looked up in a GPS / station list): returns the stored form (x0/y0 = position 0, x1/y1 =
// position s2, chaining scale = ground metres per file metre), so at(s1) and at(s2) land exactly on the two points.
// null when the points coincide or the positions are equal.
export function lineFromTwoPoints({ s1, x1, y1, s2, x2, y2 }) {
  const v = [s1, x1, y1, s2, x2, y2].map((t) => (t === "" || t == null ? NaN : Number(t)));
  if (!v.every(Number.isFinite) || v[0] === v[3]) return null;
  const [a, ax, ay, b, bx, by] = v;
  const d = Math.hypot(bx - ax, by - ay);
  if (!(d > 0)) return null;
  const sign = b > a ? 1 : -1, u = [sign * (bx - ax) / d, sign * (by - ay) / d], k = d / Math.abs(b - a);
  const x0 = ax - u[0] * k * a, y0 = ay - u[1] * k * a;
  // #4972 — the stored end must be at a positive chainage: at b <= 0 the line came out reversed, or collapsed on its start
  const end = b > 0 ? b : Math.abs(b - a);
  return { x0, y0, x1: x0 + u[0] * k * end, y1: y0 + u[1] * k * end, scale: k };
}

// Ground profile along the line from the terrain, from s0 to s1 (m along the line), for the mesh's air/ground
// boundary; null when the line leaves the terrain (the caller then asks for a flat ground elevation).
export function terrainProfile(terrain, geom, s0, s1, n = 120) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = s0 + ((s1 - s0) * i) / (n - 1);
    const [x, y] = geom.at(s);
    const z = terrainElevationAt(terrain, x, y);
    if (!Number.isFinite(z)) return null;
    out.push([+s.toFixed(3), +z.toFixed(3)]);
  }
  return out;
}

// Pseudo-section position of each reading (for the data preview): centre of the electrodes along the line,
// pseudo-depth = half the distance between the current and potential dipole centres (a common convention).
export function pseudoPositions(readings) {
  return readings.map(([a, b, m, n]) => {
    const ab = b == null ? a : (a + b) / 2, mn = n == null ? m : (m + n) / 2;
    return { s: (ab + mn) / 2, depth: Math.abs(mn - ab) / 2 };
  });
}

// TASKS.csv #5696 — the engine's mesh runs two cells past each end of the line, so the shown model was a block where the data are a trapezoid:
// what is shown as observed (section, PNG, CSV, voxel) is the columns between the first and last electrode the run used. The run's own result
// keeps every cell (the extrapolated voxel). An imported inversion keeps no electrodes and is left as it is.
export function observedResult(result) {
  const x = (result?.electrodes || []).map((e) => e[0]);
  if (x.length < 2) return result;
  const lo = arrMin(x), hi = arrMax(x), c = result.cells;
  const keep = [];
  c.s.forEach((s, i) => { if (s >= lo && s <= hi) keep.push(i); });
  if (keep.length === c.s.length) return result;
  return { ...result, cells: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Array.isArray(v) ? keep.map((i) => v[i]) : v])) };
}

// TASKS.csv #5697 — the outline of the readings on the section, [[s, elevation]] from the first electrode to the last: below the ground by the
// deepest pseudo-depth at each place (a notch narrower than 1.5 electrode spacings, the saw teeth of alternate levels, filled), cut at the
// model's bottom. `obs`: the line as read (file positions); they are put where the run put the electrodes (#539, slope chaining). null when
// there is nothing to draw from.
export function readingsOutline(result, obs) {
  const elec = [...(result?.electrodes || [])].sort((a, b) => a[0] - b[0]);
  const used = obs?.readings?.length ? leaveOutNoFactor(obs, obs.leftOut).readings : [];
  if (elec.length < 2 || !used.length) return null;
  const c = result.cells, bottom = c.z.reduce((m, z, i) => Math.min(m, z - c.dz[i] / 2), Infinity);
  const inFile = [...new Set(used.flat().filter((v) => v != null))].sort((a, b) => a - b);
  const same = inFile.every((v) => elec.some((e) => Math.abs(e[0] - v) < 0.01));
  const moved = !same && inFile.length === elec.length ? new Map(inFile.map((v, i) => [v, elec[i][0]])) : null;
  const deep = new Map(); // station -> the deepest pseudo-depth there
  for (const p of pseudoPositions(moved ? used.map((r) => r.map((v) => (v == null ? v : moved.get(v)))) : used)) {
    const s = Math.round(p.s * 1000) / 1000;
    deep.set(s, Math.max(deep.get(s) || 0, p.depth));
  }
  const gaps = elec.slice(1).map((e, i) => e[0] - elec[i][0]).sort((a, b) => a - b), near = 1.5 * gaps[gaps.length >> 1];
  const at = [...deep.keys()].sort((a, b) => a - b);
  const most = (s, side) => at.reduce((m, t) => ((t - s) * side >= 0 && Math.abs(t - s) <= near ? Math.max(m, deep.get(t)) : m), 0);
  const ground = (s) => {
    const k = elec.findIndex((e) => e[0] >= s);
    if (k <= 0) return elec[k < 0 ? elec.length - 1 : 0][1];
    const [a, b] = [elec[k - 1], elec[k]];
    return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]);
  };
  const raw = [[elec[0][0], ground(elec[0][0])], ...at.map((s) => [s, ground(s) - Math.max(deep.get(s), Math.min(most(s, -1), most(s, 1)))]), [elec.at(-1)[0], ground(elec.at(-1)[0])]];
  const out = [];
  raw.forEach(([s, z], i) => {
    const [s0, z0] = raw[i - 1] || [s, z];
    if ((z0 - bottom) * (z - bottom) < 0) out.push([s0 + ((s - s0) * (z0 - bottom)) / (z0 - z), bottom]); // where the segment meets the bottom
    out.push([s, Math.max(z, bottom)]);
  });
  return out;
}

// The inverted 2D section as 3D block-model cells: each 2D cell becomes a box centred on the line at its
// distance, `thickness` m wide across the line. Cells are axis-aligned boxes (the block-model renderer's
// shape), so on an oblique line each box is the axis-aligned box around the rotated one — positions are
// exact, box outlines approximate.
export function sectionCells(result, geom, field, thickness) {
  const c = result.cells;
  const vals = c[field];
  if (!vals) return [];
  const ax = Math.abs(geom.u[0]), ay = Math.abs(geom.u[1]);
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    const [x, y] = geom.at(c.s[i]);
    const along = c.ds[i] * geom.scale; // #4978 — the centres are scaled (at), so the widths along the line are too
    out.push({ x, y, z: c.z[i], dx: ax * along + ay * thickness, dy: ay * along + ax * thickness, dz: c.dz[i], value: vals[i], support: c.support[i] });
  }
  return out;
}

// TASKS.csv #683 — observed vs predicted, per reading (file order, as the engine returns them since #652): position in
// the pseudosection, both values and the normalised residual (obs - pred) / std. Readings missing any of the three
// get r = null, and one left out of the run (#5403) has no observed value here either. The list of the worst ones is what makes an ordering or geometry error visible at a glance.
export function dataFitRows(readings, obs, pred, std, leftOut = null) { // leftOut: #5598
  const pos = pseudoPositions(readings), out = new Set(leftOut || []);
  return readings.map((rd, i) => {
    const o = noGeometricFactor(rd) || out.has(i) ? null : obs?.[i], p = pred?.[i], sd = std?.[i];
    const r = Number.isFinite(o) && Number.isFinite(p) && Number.isFinite(sd) && sd > 0 ? (o - p) / sd : null;
    return { i, reading: rd, s: pos[i].s, depth: pos[i].depth, obs: o, pred: p, std: sd, r };
  });
}
export function worstReadings(rows, k = 3) {
  return rows.filter((x) => x.r != null && Math.abs(x.r) > k).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
}
// TASKS.csv #5598 — the readings to offer for leaving out when a run missed its target: over 3 errors off, and over 3 times the usual misfit of this run
// (so an uncertainty typed too small names none). On synthetic lines (4 or 8 bad of 229) it named every planted one, with good ones among them; [] when
// that is over a quarter of the readings: not a few bad readings then
export function suspectReadings(rows) {
  const a = rows.filter((x) => x.r != null).map((x) => Math.abs(x.r)).sort((p, q) => p - q);
  if (!a.length) return [];
  const mid = (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2, far = worstReadings(rows, 3 * Math.max(1, 1.4826 * mid));
  return far.length > a.length / 4 ? [] : far;
}
// TASKS.csv #5403 — a potential electrode on a current electrode (or both potential electrodes as far from it) gives no
// geometric factor, and one such reading refused the whole run: it is left out. a, b, m, n: positions along the line,
// null = at infinity
export function noGeometricFactor([a, b, m, n]) {
  const t = [[a, m, 1], [a, n, -1], [b, m, -1], [b, n, 1]].map(([p, q, sign]) => (p == null || q == null ? 0 : sign / Math.abs(p - q)));
  return !t.every(Number.isFinite) || Math.abs(t[0] + t[1] + t[2] + t[3]) <= 1e-9 * Math.max(Math.abs(t[0]), Math.abs(t[1]), Math.abs(t[2]), Math.abs(t[3]));
}
// The readings a run takes, the values in step with them; keep = their places in the line; leftOut / dropped: the user's own (#5598)
export function leaveOutNoFactor(line, leftOut = null) {
  const factor = line.readings.map((r, i) => (noGeometricFactor(r) ? -1 : i)).filter((i) => i >= 0), out = new Set(leftOut || []);
  const keep = factor.filter((i) => !out.has(i)), dropped = factor.filter((i) => out.has(i));
  const left = line.readings.length - factor.length;
  const pick = (a) => (keep.length < line.readings.length && a ? keep.map((i) => a[i]) : a);
  return { keep, left, dropped, readings: pick(line.readings), rho: pick(line.rho), ip: pick(line.ip), err: pick(line.err) };
}
// TASKS.csv #5449 — where the `made` block models go beside the project's: { add: those not there yet (a taken name gets a
// number), there: the project's own that already hold what the others would }. "The same" within what a saved result keeps
// (5 figures, mm: #322)
const sameCells = (a, b) => a.length === b.length && a.every((c, i) => Math.abs(c.x - b[i].x) < 0.01 && Math.abs(c.y - b[i].y) < 0.01 && Math.abs(c.z - b[i].z) < 0.01 && Math.abs(c.value - b[i].value) <= 1e-3 * Math.abs(b[i].value));
export function placeBlockModels(models, made) {
  const add = [], there = [];
  for (const m of made) {
    for (let n = 1; ; n++) {
      const name = n > 1 ? `${m.name} (${n})` : m.name, named = models.filter((v) => v.name === name);
      const same = named.find((v) => sameCells(v.cells, m.cells));
      if (same) there.push(same); else if (!named.length) add.push({ ...m, name });
      if (same || !named.length) break;
    }
  }
  return { add, there };
}
// The run's per-reading results back against every reading of the line (null for one left out)
export function spreadResult(result, keep, total) {
  if (keep.length === total) return result;
  const at = (a) => { const out = new Array(total).fill(null); keep.forEach((i, k) => { out[i] = a[k]; }); return out; };
  const one = (r) => ({ ...r, ...(r.predicted ? { predicted: at(r.predicted) } : {}), ...(r.standardDeviation ? { standardDeviation: at(r.standardDeviation) } : {}) });
  return { ...one(result), ...(result.ip ? { ip: one(result.ip) } : {}) };
}
// 5 significant digits: enough for a residual plot, a fraction of the JSON of a full double
const sig5 = (arr) => (Array.isArray(arr) ? arr.map((v) => (Number.isFinite(v) ? Number(v.toPrecision(5)) : null)) : undefined);

// TASKS.csv #322 — what a saved line keeps of a result: the section (cells + electrodes) and the fit, not the
// per-iteration history (re-run the inversion for that). #683 — the predicted data and their standard deviations
// are kept (5 significant digits), so a restored line still shows its observed / predicted / residual pseudosections.
export function slimDcipResult(result) {
  const c = result.cells;
  // #322 (a) — compact: the mesh to the millimetre, the values to 5 significant digits (a full double was ~18 JSON
  // characters a number; an 8,190-cell line was 0.5-1.2 MB in the project file)
  const mm = (arr) => (Array.isArray(arr) ? arr.map((v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null)) : arr);
  const cells = { s: mm(c.s), z: mm(c.z), ds: mm(c.ds), dz: mm(c.dz), resistivity: sig5(c.resistivity), support: sig5(c.support), ...(c.chargeability ? { chargeability: sig5(c.chargeability) } : {}), ...(c.doi ? { doi: sig5(c.doi) } : {}) }; // doi: #772
  return { kind: "dcip2d", cells, electrodes: result.electrodes, phi_d: result.phi_d, target: result.target, reachedTarget: result.reachedTarget,
    iterations: result.iterations, ip: result.ip ? Object.fromEntries(Object.entries({ phi_d: result.ip.phi_d, target: result.ip.target /* #2704 — the readings the IP model used */, reachedTarget: result.ip.reachedTarget, iterations: result.ip.iterations, fitChoice: result.ip.fitChoice, zeroModel: result.ip.zeroModel /* #5986 */, predicted: sig5(result.ip.predicted), standardDeviation: sig5(result.ip.standardDeviation) }).filter(([, v]) => v !== undefined)) : null,
    ...(Array.isArray(result.predicted) ? { predicted: sig5(result.predicted), standardDeviation: sig5(result.standardDeviation) } : {}), mesh: result.mesh, versions: result.versions, ...(result.geometricFactor ? { geometricFactor: result.geometricFactor } : {}), ...(result.doiMethod ? { doiMethod: result.doiMethod } : {}), ...(result.supportReference ? { supportReference: result.supportReference } : {}) /* #5876 */, ...(result.ipKind ? { ipKind: result.ipKind } : {}), ...(result.fitChoice?.how === "stalled" ? { fitChoice: result.fitChoice } : {}) /* #5598 */ }; // ip fields: #581; ipKind: #4059; geometricFactor: #580; doiMethod: #772
}

// A saved line back into the panel's import shape: one row per reading under fixed headers, so the normal
// column-mapping / parse path (parseDcipRows) is reused unchanged. B / N blank = pole, as in an imported file.
export const SAVED_LINE_HEADERS = ["A", "B", "M", "N", "Apparent resistivity", "Chargeability"];
export function savedLineToFile(entry) {
  const ip = entry.ip && entry.ip.length === entry.readings.length;
  const ipHead = entry.ipKind === "phase" ? "IP phase (mrad)" : "Chargeability"; // #4059
  const headers = ip ? [...SAVED_LINE_HEADERS.slice(0, 5), ipHead] : SAVED_LINE_HEADERS.slice(0, 5); // a copy: an Error header may be added (#683)
  const err = entry.err && entry.err.length === entry.readings.length; // #683
  if (err) headers.push("Error");
  const rows = entry.readings.map((r, i) => {
    const o = { A: r[0], B: r[1] ?? "", M: r[2], N: r[3] ?? "", "Apparent resistivity": entry.rho[i] };
    if (ip) o[ipHead] = entry.ip[i];
    if (err) o.Error = entry.err[i] ?? "";
    return o;
  });
  const mapping = { a: "A", b: "B", m: "M", n: "N", rho: "Apparent resistivity", ...(ip ? { ip: ipHead } : {}), ...(err ? { err: "Error" } : {}) };
  return { file: { name: entry.name, headers, rows }, mapping };
}

// TASKS.csv #5876 — a section's support cut-off, and which of the two measures its support holds. A result with supportReference (dcip2d.py) says how
// each cell compares with the ground at the depth the deepest tenth of the readings sense: 0.5 is that depth at any cell size (opts.seenCutoff). One
// without it, a section saved before this, holds the sensitivity over that of the best-seen cell: it keeps the cut-off it was saved with (0.02).
export const oldSupport = (result) => !!result && !result.supportReference && !(result.imported || result.mesh?.imported); // a contractor's model: every cell shown
export const sectionCut = (result, opts) => Number(oldSupport(result) ? opts.supportCutoff : opts.seenCutoff ?? 0.5) || 0;

// The inverted section as table rows: distance along the line, its x / y in the project CRS, elevation,
// cell size, values and support (normalised sensitivity).
export function sectionTableRows(result, geom, cutoff = null, ipKind = "chargeability") {
  const c = observedResult(result).cells; // #5696
  const out = [];
  // #681 — the CSV says which rule decided each cell, so the figure can be reproduced from the export
  const env = supportEnvelope(c.s, c.z, c.support);
  for (let i = 0; i < c.s.length; i++) {
    const [x, y] = geom.at(c.s[i]);
    const row = { distance_m: c.s[i], x: +x.toFixed(3), y: +y.toFixed(3), z: c.z[i], ds_m: c.ds[i], dz_m: c.dz[i], resistivity_ohmm: c.resistivity[i] };
    if (c.chargeability) row[ipKind === "phase" ? "ip_phase_mrad" : "chargeability_mVV"] = c.chargeability[i]; // #4059 — the cells hold the IP column's values, named for what they are
    row.support = c.support[i];
    row.envelope_support = +env[i].toFixed(4);
    if (Number.isFinite(cutoff)) row.shown = env[i] >= cutoff ? "yes" : "no";
    if (c.doi) row.doi_index = c.doi[i]; // #772
    out.push(row);
  }
  return out;
}

// TASKS.csv #772 — how deep the data reach in each column of a section, by a per-cell test: the bottom of the deepest
// cell that passes (the same "deepest well-seen cell" rule as the support envelope, #641). Used for the
// Oldenburg & Li DOI index (doi <= 0.2 passes) and, for comparison, the support cutoff. Returns the columns
// left to right as { s, zBottom (null: nothing passes), depth below the column's top } and the median depth.
export function columnReach(cells, pass) {
  const cols = new Map();
  for (let i = 0; i < cells.s.length; i++) {
    let a = cols.get(cells.s[i]);
    if (!a) cols.set(cells.s[i], (a = []));
    a.push(i);
  }
  const out = [];
  for (const [s, idx] of cols) {
    let top = -Infinity, bottom = Infinity;
    for (const i of idx) {
      top = Math.max(top, cells.z[i] + cells.dz[i] / 2);
      if (pass(i)) bottom = Math.min(bottom, cells.z[i] - cells.dz[i] / 2);
    }
    out.push({ s, zBottom: Number.isFinite(bottom) ? bottom : null, depth: Number.isFinite(bottom) ? top - bottom : 0 });
  }
  out.sort((a, b) => a.s - b.s);
  return { cols: out, median: out.length ? median(out.map((o) => o.depth)) : 0 }; // median: arrayStats.js (#1114)
}

// TASKS.csv #4070 part 2 — a section's reach for the DC / IP Result step, in metres: the median depth of the deepest cell each column's support
// still sees (a missing support passes: an imported section has none); null when no column reaches below its top.
export function dataReachM(cells, cutoff = 0) {
  const r = columnReach(cells, (i) => !(cells.support?.[i] < cutoff));
  return r.cols.length && r.median > 0 ? Math.round(r.median) : null;
}

// #772 — the DOI line as drawn: a running median over `w` columns. Per column, "the deepest passing cell" spikes
// where one isolated deep cell passes (Woodjam 115N: single columns plunging 100+ m into the unresolved zone); a
// DOI result is read as a contour, so the drawn line is smoothed. The reported median depth is not.
export function smoothReachLine(cols, w = 5) {
  const pts = cols.filter((o) => o.zBottom != null);
  const h = Math.floor(w / 2);
  return pts.map((o, i) => {
    const win = pts.slice(Math.max(0, i - h), i + h + 1).map((p) => p.zBottom).sort((a, b) => a - b);
    return { s: o.s, z: win[Math.floor(win.length / 2)] };
  });
}

// ---------------------------------------------------------------------------------------------
// TASKS.csv #539 — electrode positions chained ALONG THE GROUND (slope distance) instead of horizontally. The engine
// puts each electrode at x = its distance (horizontal) and drapes it onto the ground; on a 30° slope a position
// chained 400 m down the line is only 346 m out horizontally, so it was placed 54 m too far, and the geometric
// factors and the section geometry inherited that. These map a slope distance s (from the line start, distance 0)
// to the horizontal distance h. Both return f(s) -> h, monotonic, identity-slope (1) beyond the data.

// From a ground profile [[h, z]] in horizontal distance (a terrain profile): L(h) = ∫ sqrt(1 + z'²) dh from h = 0.
export function slopeToHorizontalFromProfile(profile) {
  const p = (profile || []).filter(([h, z]) => Number.isFinite(h) && Number.isFinite(z)).sort((a, b) => a[0] - b[0]);
  if (p.length < 2) return (s) => s;
  const L = [0];
  for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  // slope length at h = 0 (the line start), so s is measured from there
  const L0 = interp1(p.map((q) => q[0]), L, 0);
  return (s) => interp1(L.map((v) => v - L0), p.map((q) => q[0]), s);
}

// From surveyed stations: each station's file distance s_i and its TRUE horizontal distance along the fitted line,
// h_i = (station − start) · u. Piecewise linear between stations; beyond them, the end segments' ratio.
export function slopeToHorizontalFromStations(stations, start, u) {
  const pts = (stations || []).filter((p) => Number.isFinite(p.s) && Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => [p.s, (p.x - start[0]) * u[0] + (p.y - start[1]) * u[1]]).sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return null;
  const S = pts.map((q) => q[0]), H = pts.map((q) => q[1]);
  return (s) => {
    if (s <= S[0]) { const r = (H[1] - H[0]) / (S[1] - S[0] || 1); return H[0] + (s - S[0]) * r; }
    if (s >= S[S.length - 1]) { const n = S.length - 1, r = (H[n] - H[n - 1]) / (S[n] - S[n - 1] || 1); return H[n] + (s - S[n]) * r; }
    return interp1(S, H, s);
  };
}

// linear interpolation in a sorted x array, linear (slope 1 in the caller's sense) extrapolation using the end values
function interp1(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0] + (x - xs[0]);
  if (x >= xs[n - 1]) return ys[n - 1] + (x - xs[n - 1]);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  const t = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + t * (ys[hi] - ys[lo]);
}

// readings [[a, b|null, m, n|null]] through f; returns { readings, maxShift }
export function readingsToHorizontal(readings, f) {
  let maxShift = 0;
  const conv = (v) => { if (v == null) return v; const h = +f(v).toFixed(3); maxShift = Math.max(maxShift, Math.abs(v - h)); return h; };
  return { readings: readings.map((r) => r.map(conv)), maxShift };
}

// TASKS.csv #680 — the default model depth from the ARRAY's reach, not the line length. It was a quarter of the line:
// 575 m on the 2.3 km Woodjam lines, where the deepest cell the data see (support >= 0.02) lies 149-188 m down on
// average and 238 m at most, so ~70 % of every section was regularisation; and 1,700 m on the 6.8 km tie lines (48k
// cells, >85 min) with the same array. How deep a reading sees depends on the current-to-potential separation:
// 0.3 x the largest one (1,250 m at Woodjam -> 375 m) stays above the measured DOI with a margin; never more than a
// quarter of the line, never less than four cells. readings: [[A, B|null, M, N|null]] in metres along the line.
// TASKS.csv #683 follow-up (Matt: "the final voxel is so shallow compared to the depth we got data to") — the deepest
// pseudo-depth of the readings: half the largest current-to-potential separation, the depth the pseudosection plots
// it at. A plotting convention, not a depth the data resolve (the median depth of investigation is nearer 0.2-0.3 x
// the separation), so a model this deep is mostly extrapolated below the depth of investigation.
export function deepestPseudoDepth(readings) {
  let d = 0;
  for (const p of pseudoPositions(readings || [])) if (Number.isFinite(p.depth) && p.depth > d) d = p.depth;
  return Math.round(d);
}
export function suggestModelDepth(readings, span, cell) {
  let maxSep = 0;
  for (const [a, b, m, n] of readings || []) {
    if (!Number.isFinite(a) || !Number.isFinite(m)) continue;
    const c = Number.isFinite(b) ? (a + b) / 2 : a, p = Number.isFinite(n) ? (m + n) / 2 : m;
    maxSep = Math.max(maxSep, Math.abs(c - p));
  }
  const lineCap = span && span[1] > span[0] ? (span[1] - span[0]) / 4 : Infinity;
  const floor = Number.isFinite(cell) && cell > 0 ? 4 * cell : 0;
  const d = maxSep > 0 ? Math.min(lineCap, 0.3 * maxSep) : lineCap;
  return Math.round(Math.max(floor, Number.isFinite(d) ? d : floor));
}

// TASKS.csv #2020 (review #2013, Woodjam) — 3850_all.dat stayed unplaced although its header says LINE:3850E: the contractor's line name in a
// line file's header ('LINE:3850E', 'Line = 3850E'), the first hint for finding its stations. null when there is none.
export function lineTagOf(text) {
  const m = /^[ \t]*LINE[ \t]*[:=][ \t]*([A-Za-z0-9._+-]+)/im.exec(String(text || "").slice(0, 4000));
  return m ? m[1] : tqipdbLineName(text); // #4077 — a TQIPdb table whose header block was cut short: the line's number in its first row
}
