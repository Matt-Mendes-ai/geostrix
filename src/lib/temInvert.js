// TASKS.csv #3440 (step 3 of 3) — what TEM line data's 1D inversion needs from the pane, in pure functions: the two things a file rarely says
// and that change the answer (when the gate times start, and the data's unit), each guessed with its reason; the system's waveform from a
// preset (approximate: the real numbers are in the survey's logistics report); the job request (lib: python-sidecar/app/geophys/tem1d.py
// run_job); and the finished stations gathered from the progress events, so a cancelled run keeps them.
import { mapUnitMetres } from "./metreUnits.js"; // TASKS.csv #5352
import { channelMatrix } from "./temLines.js";
import { layerMid } from "./fdem.js";
import { loopEquivalentRadius, loopCentroid } from "./cronePem.js"; // TASKS.csv #4132

// The current waveform per moment: a long on-time (a sharp switch-on, then flat), a linear ramp-off ending at t = 0. Approximate shapes for a
// first model, NOT a system's real waveform (SkyTEM / VTEM / a ground transmitter each have their own; the report gives them).
export const WAVEFORM_PRESETS = {
  step: { label: "Ideal step-off", onMs: null, rampUs: 0 },
  airLow: { label: "Airborne, low moment (approximate)", onMs: 0.8, rampUs: 5 },
  airHigh: { label: "Airborne, high moment (approximate)", onMs: 4, rampUs: 40 },
  ground: { label: "Ground loop (approximate)", onMs: 10, rampUs: 50 },
  // TASKS.csv #3485 — the measured waveform from the survey's report (SkyTEM and Workbench reports list it as time and normalized current)
  table: { label: "A table from the survey report", onMs: null, rampUs: null, table: true },
};

// TASKS.csv #3485 — a waveform table typed or pasted from a survey report: one "time (s), current" pair a line, times from the start of the
// ramp-down (the reports' zero, and the gate times'). The current is normalized to its peak; it must end off. -> { waveform (ending at
// t = 0, as the engine takes it), rampUs (the table's zero to the end of the turn-off), n } or { error }
export function parseWaveformTable(text) {
  const pts = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const nums = line.split(/[\s,;]+/).map(Number);
    if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) continue; // a heading or a caption
    pts.push([nums[0], nums[1]]);
  }
  if (pts.length < 3 || pts.some((q, k) => k && !(q[0] > pts[k - 1][0]))) return { error: "The table needs at least 3 lines of time (s) and current, the times increasing." };
  let peak = 0;
  for (const q of pts) peak = Math.max(peak, Math.abs(q[1]));
  if (!(peak > 0)) return { error: "The table needs at least 3 lines of time (s) and current, the times increasing." };
  const last = pts[pts.length - 1];
  if (Math.abs(last[1]) / peak > 0.01) return { error: "The table must end with the current off." };
  if (pts[pts.length - 1][0] - pts[0][0] > 1) return { error: "The table's times look like microseconds or milliseconds: give them in seconds." };
  const tEnd = last[0];
  const waveform = pts.map(([t, I], k) => [+(t - tEnd).toPrecision(10), k === pts.length - 1 ? 0 : +(I / peak).toPrecision(8)]);
  waveform[waveform.length - 1][0] = 0;
  return { waveform, rampUs: +(tEnd * 1e6).toPrecision(8), n: pts.length };
}
// -> [[t (s), I], …] ending at t = 0 with the current off, or null for an ideal step-off
export function waveformFrom(onMs, rampUs) {
  if (!(onMs > 0)) return null;
  const r = Math.max(0, Number(rampUs) || 0) * 1e-6, on = onMs * 1e-3;
  if (!(r > 0)) return [[-on - 1e-6, 0], [-on, 1], [-1e-7, 1], [0, 0]];
  return [[-(on + r) - 1e-6, 0], [-(on + r), 1], [-r, 1], [0, 0]];
}

// When the file's gate times start. Aarhus-processed exports (Workbench .xyz, and CSVs with time columns such as the USGS SkyTEM releases)
// measure them from the START of the ramp-down; times typed or read from a comment are taken as from the end of the turn-off.
// data: readTemText's result; group: the channel set. -> { zero: "rampStart" | "rampEnd", reason }
export function timeZeroGuess(data, group) {
  const timeCols = (data?.groups || []).some((g) => g.role === "time" && g.cols.length === group?.cols?.length);
  if (timeCols) return { zero: "rampStart", reason: "The gate times are columns of an Aarhus-processed export (as the USGS SkyTEM releases), which measure them from the start of the ramp-down." };
  if (/Workbench/i.test(data?.source || "")) return { zero: "rampStart", reason: "Aarhus Workbench measures gate times from the start of the ramp-down." };
  return { zero: "rampEnd", reason: "The times were typed or read from a comment: taken as from the end of the turn-off." };
}

// The data's unit: dB/dt per unit moment and receiver area is about 1e-6 to 1e-15 V / (A m^4) in SI, the same x 1e12 in pV. The median of
// the earliest gate with readings decides. -> { unit: "SI" | "pV", reason, early }
export function unitGuess(mat) {
  const m = mat?.m || 0, n = mat?.n || 0;
  for (let k = 0; k < m; k++) {
    const v = [];
    for (let i = 0; i < n; i++) { const x = Math.abs(mat.v[i * m + k]); if (x > 0 && Number.isFinite(x)) v.push(x); }
    if (v.length >= Math.max(3, n / 10)) {
      v.sort((a, b) => a - b);
      const med = v[Math.floor(v.length / 2)];
      return med < 1e-3
        ? { unit: "SI", reason: "The earliest gate reads about {v}: SI, V/(A·m⁴) (in pV it would be over 1).", early: med }
        : { unit: "pV", reason: "The earliest gate reads about {v}: pV/(A·m⁴) (in SI it would be under 0.001).", early: med };
    }
  }
  return { unit: "pV", reason: "No early readings to judge by: taken as pV/(A·m⁴).", early: null };
}

// TASKS.csv #4132 — a B-field reading (a fluxgate or SQUID receiver: Bz, not dB/dt) per amp of transmitter current, as ground receiver files
// give it (Maxwell's SMARTem files: UNITS pT/A, BFIELD:YES): the unit's factor to pT. The engine models Bz per unit moment, so a reading
// per amp is divided by the loop's moment per amp (area x turns).
export const B_UNITS = { "pT/A": 1, "nT/A": 1000 };
export const isBUnit = (unit) => Object.prototype.hasOwnProperty.call(B_UNITS, unit);

// TASKS.csv #4132 — the system from the file itself. The pane took every file as airborne (30 m up, the high moment's 4 ms on-time and 40 us
// ramp) and every reading as dB/dt: a Maxwell ground B-field file in pT/A (its header: CONFIG:INLOOP, TXAREA, TURNOFF 0.4 ms, BFREQ, BFIELD:YES)
// was inverted as an airborne dB/dt survey. A receiver file (one row a component: Maxwell, Crone, SMARTem) is a ground survey; its header's
// loop area (TXAREA, or LSIDE x LSIDEACROSS; a Crone file's loop corners) gives the central loop's radius, TXTURNS the turns, TURNOFF (ms) the
// ramp-off, ONTIME (ms) the on-time and BFREQ (Hz) the base frequency; BFIELD or the units say B-field.
// -> { ground, bfield, unit ("pT/A" | "nT/A" | null), loopR (m) | null, turns, onMs | null, rampUs | null, baseFreq | null }
// TASKS.csv #5352 — metres in one unit of the file's positions as they stand: the project's unit once they are its coordinates (its own, or tied to
// them); a local grid not tied yet is in metres. The loop's radius, a receiver's offset and the stations' spacing go to the engine in metres.
export const positionMetres = (data) => (data?.localGrid && data.placed !== "tie" ? 1 : mapUnitMetres());
export function fileSystemGuess(data) {
  const H = data?.header || {};
  const num = (k) => { const v = Number(String(H[k] ?? "").trim()); return String(H[k] ?? "").trim() !== "" && Number.isFinite(v) ? v : null; };
  const u = String(data?.units || "").replace(/\s+/g, "");
  const bUnit = /^nT\/A$/i.test(u) ? "nT/A" : /^pT\/A$/i.test(u) ? "pT/A" : null;
  const bfield = !!bUnit || /^(yes|y|true|1)$/i.test(String(H.BFIELD || "").trim());
  const area = num("TXAREA") > 0 ? num("TXAREA") : num("LSIDE") > 0 && num("LSIDEACROSS") > 0 ? num("LSIDE") * num("LSIDEACROSS") : null;
  const loopR = loopEquivalentRadius(data?.loop) * positionMetres(data) || (area ? Math.sqrt(area / Math.PI) : null);
  // TASKS.csv #4140 — a fixed loop's centre (of its area, in the file's coordinates), when the file gives the corners: each receiver
  // is then modelled at its own distance from it (an in-loop survey's receivers are not at the centre)
  const lp = Array.isArray(data?.loop) && data.loop.length >= 3 ? data.loop.filter((q) => Number.isFinite(q?.x) && Number.isFinite(q?.y)) : [];
  const centre = lp.length >= 3 ? loopCentroid(lp) : null; // #4954
  return { centre,
    ground: !!(data?.components || loopR), bfield, unit: bfield ? bUnit || "pT/A" : null, loopR, turns: num("TXTURNS") > 0 ? num("TXTURNS") : 1,
    onMs: num("ONTIME") > 0 ? num("ONTIME") : null, rampUs: num("TURNOFF") != null && num("TURNOFF") >= 0 ? +(num("TURNOFF") * 1000).toPrecision(6) : null /* #4955 — null >= 0 is true: a missing TURNOFF was a zero ramp */, baseFreq: num("BFREQ") > 0 ? num("BFREQ") : null,
  };
}

// TASKS.csv #3485 — a column of the receiver's height above the ground (SkyTEM: RX_ALTITUDE, the Z coil), else null
export function rxColumn(columns) {
  return (columns || []).find((c) => /^rx_?alt(itude)?$/i.test(String(c))) || null;
}

// TASKS.csv #3502 — the frame's pitch and roll columns (SkyTEM: TILT_X along the line, TILT_Y across), or { pitch: null, roll: null }
export function tiltColumns(columns) {
  const cs = columns || [];
  const find = (res) => { for (const re of res) { const c = cs.find((x) => re.test(String(x))); if (c) return c; } return null; };
  return { pitch: find([/^tilt_?x$/i, /^pitch$/i, /^tx_?pitch$/i]), roll: find([/^tilt_?y$/i, /^roll$/i, /^tx_?roll$/i]) };
}
// a tilt column's angle in degrees from level: SkyTEM's (as the USGS release's data dictionary describes it) is measured with 270 as
// level, z down; others are taken as degrees from level. The column's median decides.
export function tiltOffset(values) {
  const v = [];
  for (const x of values || []) if (Number.isFinite(x)) v.push(x);
  if (!v.length) return 0;
  v.sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)] > 180 ? 270 : 0;
}

// "210, 300" (kHz) -> [210000, 300000] (Hz), at most three; null when a value is not a number
export function parseFilters(text) {
  const parts = String(text || "").split(/[\s,;]+/).filter(Boolean);
  const v = parts.map(Number);
  if (v.some((x) => !(x >= 1 && x <= 1e5)) || v.length > 3) return null;
  return v.map((x) => x * 1000);
}

// A column of the system's height above the ground at each station (SkyTEM: TX_ALTITUDE, ALT, INVALT), else null
export function heightColumn(columns) {
  const cs = columns || [];
  for (const re of [/^tx_?alt(itude)?$/i, /^alt(itude)?$/i, /^(height|agl|radar_?alt(imeter)?|laser_?alt(imeter)?)$/i, /^inv_?alt$/i]) { const c = cs.find((x) => re.test(String(x))); if (c) return c; }
  return null;
}

// The job request. moments: [{ group, times (ms, the file's), waveform, rampUs, and from the survey report (TASKS.csv #3485): shiftUs (added to
// the file's gate times: raw to calibrated), frontUs (gates before it are left out; null: those at or before the end of the turn-off),
// baseFreq (Hz: a bipolar waveform's earlier half-periods), widthsUs (one per gate) }] (one, or two joined); timeZero: "rampStart" |
// "rampEnd"; unit: "SI" | "pV"; noise: { use, kind ("absolute" | "relative") } with the moments' uncertainty matrices (or null); every: 1, 2,
// 5 …; heightsCol, rxCol (the receiver's height: rz = rx - h a station); system { geom, r | a, h, rz, filters }; layers; errRel.
// -> { request, pick (the stations sent), dropped (gates left out), widthsMismatch (moments whose widths were not used) }
// TASKS.csv #3502: tilt { pitch, roll } columns: each station's factor cos(pitch) cos(roll), and without rxCol the receiver's height from the
// pitch (SkyTEM: rz cos(pitch) cos(roll) - r sin(pitch), the receiver r metres behind the loop's centre: the USGS file's RX_ALTITUDE less its
// TX_ALTITUDE follows it to 3 cm, median).
// TASKS.csv #1987 — prior: rows from parsePriorTable (a reference model with its uncertainty), put on the layers; free: { height, rz } (each
// the prior sd in metres, or null): the height and the receiver's rz solved for, the file's values as their prior means.
// TASKS.csv #4132 — unit "pT/A" | "nT/A": B-field readings per amp, divided by momentPerAmp (the loop's area x turns, m^2) to pT / (A m^2);
// the system then reads B (quantity "B") and only gates after the turn-off are kept (the engine does not model B inside it).
// TASKS.csv #4140 — loopCentre { x, y }: with a ground loop (geom "loop"), each station's distance from it goes as rxOffset.
// TASKS.csv #4956 — typed gate widths must be one a gate, none negative: they were dropped without a word and the engine sampled the centres only.
// -> { moment, need } or null
export function airHeight(v) {
  // TASKS.csv #4957 — `Number(h) || 30` made a typed 0 into 30 m; only a blank is the default. The engine needs the system above the ground
  return String(v ?? "").trim() !== "" && Number.isFinite(Number(v)) ? Math.max(0.01, Number(v)) : 30;
}
export function widthsProblem(moments) {
  const bad = moments.find((mo) => Array.isArray(mo.widthsUs) && mo.widthsUs.length && !(mo.widthsUs.length === mo.times.length && mo.widthsUs.every((w) => w >= 0)));
  return bad ? { moment: bad.group.prefix, need: bad.times.length } : null;
}
export function buildTemRequest(data, { moments, timeZero = "rampEnd", unit = "pV", momentPerAmp = null, loopCentre = null, noise = null, every = 1, heightsCol = null, rxCol = null, tilt = null, system, layers, errRel = 0.05, lateral = 0, prior = null, free = null }) {
  const bField = isBUnit(unit);
  if (bField && !(momentPerAmp > 0)) throw new Error("A B-field reading per amp needs the loop's size (its area and turns).");
  const scale = bField ? B_UNITS[unit] / momentPerAmp : unit === "SI" ? 1e12 : 1;
  const widthsMismatch = [];
  const ms = moments.map((mo) => {
    const shift = timeZero === "rampStart" ? (Number(mo.rampUs) || 0) * 1e-6 : 0;
    const dt = (Number(mo.shiftUs) || 0) * 1e-6;
    const front = mo.frontUs == null || mo.frontUs === "" || !Number.isFinite(Number(mo.frontUs)) ? null : Number(mo.frontUs) * 1e-6;
    const start = mo.waveform ? mo.waveform[0][0] : 0; // a gate may sit inside the turn-off, after the waveform's start
    const keep = [], gates = [];
    mo.times.forEach((t, k) => {
      const own = t / 1000 + dt; // the file's time, corrected, in its own reference
      const g = own - shift;
      const half = bField && Array.isArray(mo.widthsUs) && mo.widthsUs.length === mo.times.length ? (Number(mo.widthsUs[k]) || 0) * 0.5e-6 : 0;
      const ok = bField ? g - half > 1e-7 && (front == null || own >= front - 1e-12) : front == null ? g > 1e-7 : own >= front - 1e-12 && g > start + 1e-9; // #4132
      if (ok) { keep.push(k); gates.push(+g.toPrecision(8)); }
    });
    let widths = null;
    if (Array.isArray(mo.widthsUs) && mo.widthsUs.length) {
      if (mo.widthsUs.length === mo.times.length && mo.widthsUs.every((w) => w >= 0)) widths = keep.map((k) => +(mo.widthsUs[k] * 1e-6).toPrecision(6));
      else widthsMismatch.push(mo.group.prefix);
    }
    return { ...mo, keep, gates, widths, mat: channelMatrix(data, mo.group) };
  });
  const dropped = ms.reduce((s, mo) => s + (mo.times.length - mo.keep.length), 0);
  // stations: every Nth along each line, in file order
  const pick = [], count = new Map();
  for (let i = 0; i < data.n; i++) {
    if (!Number.isFinite(data.x[i]) || !Number.isFinite(data.y[i])) continue;
    const k = count.get(data.line[i]) || 0;
    count.set(data.line[i], k + 1);
    if (k % Math.max(1, every) === 0) pick.push(i);
  }
  const row = (i) => ms.flatMap((mo) => mo.keep.map((k) => { const v = mo.mat.v[i * mo.mat.m + k]; return Number.isFinite(v) ? +(v * scale).toPrecision(7) : null; }));
  const dataRows = pick.map(row);
  let std = null;
  if (noise?.use && noise.mats?.length === ms.length && noise.mats.every(Boolean)) {
    std = pick.map((i) => ms.flatMap((mo, j) => mo.keep.map((k) => {
      const sd = noise.mats[j].v[i * noise.mats[j].m + k], v = mo.mat.v[i * mo.mat.m + k];
      if (!Number.isFinite(sd) || !Number.isFinite(v) || v === 0) return null;
      return +(noise.kind === "absolute" ? Math.abs(sd / v) : Math.abs(sd)).toPrecision(5); // the job takes relative uncertainties
    })));
  } else if (noise?.useFloor && noise.floors?.length === ms.length && noise.floors.some(Boolean)) {
    // TASKS.csv #4142 — a receiver file's NOISE (one a station, the data's unit) as each reading's floor: sqrt((errRel x reading)^2 + NOISE^2).
    // On Carbo Creek the late gates sit far below the noise (NOISE 70 to 3,000 times the last gate): with 5 % alone they held the misfit at
    // chi 6.5, the early and middle gates fitted to 9 %; with the floor chi 0.9 and those gates to 1.4 and 2.6 %. The gate times' start and
    // widths, the base frequency and the waveform each moved chi by under 0.3.
    std = pick.map((i) => ms.flatMap((mo, j) => mo.keep.map((k) => {
      const f = noise.floors[j]?.[i], v = mo.mat.v[i * mo.mat.m + k];
      if (!Number.isFinite(f) || !Number.isFinite(v) || v === 0) return null;
      return +Math.sqrt(errRel * errRel + (f / v) ** 2).toPrecision(5);
    })));
  }
  // TASKS.csv #5779 — the noise level under each reading, in the readings' own unit, for the fit plot: the file's STD where it weighs them, else its NOISE,
  // else the uncertainty the user entered (noise.typed); null where there is none of them. It draws what the run was given and changes nothing in it.
  const level = (i, mo, j, k) => {
    const v = mo.mat.v[i * mo.mat.m + k];
    if (noise?.use && noise.mats?.[j]) { const sd = noise.mats[j].v[i * noise.mats[j].m + k]; return noise.kind === "absolute" ? sd : sd * v; }
    const f = noise?.useFloor ? noise.floors?.[j]?.[i] : null;
    return Number.isFinite(f) ? f : noise?.typed ? errRel * v : null;
  };
  const levels = pick.map((i) => ms.flatMap((mo, j) => mo.keep.map((k) => { const l = Math.abs(level(i, mo, j, k) ?? NaN) * scale; return l > 0 ? +l.toPrecision(5) : null; })));
  const hcol = heightsCol ? data.get(heightsCol) : null;
  const rxc = rxCol && hcol ? data.get(rxCol) : null;
  const u = positionMetres(data); // #5352
  const request = {
    system: bField ? { ...system, quantity: "B" } : system, moments: ms.map((mo) => ({ gates: mo.gates, waveform: mo.waveform || null, ...(mo.widths ? { widths: mo.widths } : {}), ...(Number(mo.baseFreq) > 0 ? { baseFreq: Number(mo.baseFreq) } : {}) })),
    data: dataRows, ...(std ? { std } : {}), errRel, layers, lateral,
    heights: hcol ? pick.map((i) => (Number.isFinite(hcol[i]) && hcol[i] >= 0 && hcol[i] <= 300 ? +hcol[i].toFixed(2) : null)) : undefined,
    line: pick.map((i) => String(data.line[i])), x: pick.map((i) => data.x[i] * u), y: pick.map((i) => data.y[i] * u),
  };
  if (!request.heights) delete request.heights;
  if (loopCentre && system?.geom === "loop") request.rxOffset = pick.map((i) => +(Math.hypot(data.x[i] - loopCentre.x, data.y[i] - loopCentre.y) * u).toFixed(2)); // #4140
  // TASKS.csv #3486 — the neighbour tie (the engine's second pass) skips a neighbour farther than gapM along the line: 100 m by default. Three
  // times the picked stations' median spacing instead, at most 500 m: measured on the USGS 2016 SkyTEM file, a tie across 727 m (every 20th
  // station) made the fit worse (chi 0.98 -> 3.22, models within x2 of the USGS's 92 -> 74 %), so a sparse first look ties nothing; at 146 m
  // a weak tie left the misfit as it was (1.01 -> 1.02) and a medium one raised it (1.38)
  if (lateral > 0) {
    const gaps = [];
    for (let k = 1; k < pick.length; k++) {
      const a = pick[k - 1], b = pick[k];
      if (String(data.line[a]) !== String(data.line[b])) continue;
      const d = Math.hypot(data.x[b] - data.x[a], data.y[b] - data.y[a]) * u;
      if (d > 0 && Number.isFinite(d)) gaps.push(d);
    }
    gaps.sort((p, q) => p - q);
    const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
    request.gapM = +Math.min(500, Math.max(100, 3 * med)).toFixed(1);
  }
  if (rxc) request.rz = pick.map((i) => { const d = rxc[i] - hcol[i]; return Number.isFinite(d) && Math.abs(d) <= 20 ? +d.toFixed(2) : null; });
  if (prior?.length && layers) {
    const pl = priorOnLayers(prior, layers);
    if (pl.condMs.some((v) => v != null)) request.prior = pl;
  }
  const fr = {};
  if (Number(free?.height) > 0) fr.height = { sd: Number(free.height) };
  if (Number(free?.rz) > 0 && system?.geom !== "loop") fr.rz = { sd: Number(free.rz) };
  if (Object.keys(fr).length) request.free = fr;
  const pc = tilt?.pitch ? data.get(tilt.pitch) : null, rc = tilt?.roll ? data.get(tilt.roll) : null;
  if (pc || rc) {
    const p0 = pc ? tiltOffset(pc) : 0, r0 = rc ? tiltOffset(rc) : 0, rad = Math.PI / 180;
    const ang = (col, i, off) => (col && Number.isFinite(col[i]) && Math.abs(col[i] - off) <= 45 ? (col[i] - off) * rad : 0);
    request.tilt = pick.map((i) => +(Math.cos(ang(pc, i, p0)) * Math.cos(ang(rc, i, r0))).toFixed(5));
    if (!rxc && pc && system && system.geom !== "loop") {
      const rz0 = Number(system.rz) || 0, r = Number(system.r) || 0;
      request.rz = pick.map((i) => { const p = ang(pc, i, p0), q = ang(rc, i, r0); return +(rz0 * Math.cos(p) * Math.cos(q) - r * Math.sin(p)).toFixed(2); });
    }
  }
  return { request, pick, dropped, gatesPerMoment: ms.map((mo) => mo.gates.length), scale, widthsMismatch, noise: levels.some((r) => r.some((l) => l != null)) ? levels : null };
}

// TASKS.csv #1987 — a reference model typed or pasted as rows of "depth from (m), resistivity (ohm m), uncertainty (decades)", one a line (a
// borehole log, a previous model): each row holds from its depth down to the next row's, the last one to the bottom. The uncertainty must
// be typed on every row (nothing is assumed). A first line that is not numbers is taken as a header.
// -> { rows: [{ depth, ohmm, sd }], error }
export function parsePriorTable(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows = [];
  for (let k = 0; k < lines.length; k++) {
    const v = lines[k].split(/[\s,;]+/).filter(Boolean).map(Number);
    if (k === 0 && !Number.isFinite(v[0])) continue; // a header
    if (v.length < 3 || !v.slice(0, 3).every(Number.isFinite)) return { rows: [], error: "Each line needs three numbers: depth from (m), resistivity (ohm m) and its uncertainty (decades)." };
    const [depth, ohmm, sd] = v;
    if (depth < 0 || depth > 2000) return { rows: [], error: "Depths must be 0 to 2,000 m." };
    if (!(ohmm >= 0.1 && ohmm <= 100000)) return { rows: [], error: "Resistivity must be 0.1 to 100,000 ohm m." };
    if (!(sd > 0 && sd <= 10)) return { rows: [], error: "The uncertainty must be above 0 and at most 10 decades (0.3 is a factor of 2)." };
    if (rows.length && depth <= rows[rows.length - 1].depth) return { rows: [], error: "Depths must increase down the table." };
    rows.push({ depth, ohmm, sd });
  }
  return { rows, error: null };
}
// the table on the inversion's layers: each layer takes the row in force at its middle (the half-space: half its last layer's thickness
// below the last top); a layer above the table's first depth has no prior. -> { condMs: [N] (mS/m or null), sdLog: [N] (decades or null) }
export function priorOnLayers(rows, layers) {
  const thick = layerThicknesses(Number(layers.n) || 20, Number(layers.first) || 3, Number(layers.bottom) || 300);
  const mids = [];
  let top = 0;
  for (const t of thick) { mids.push(top + t / 2); top += t; }
  mids.push(top + (thick.length ? thick[thick.length - 1] / 2 : 10));
  const condMs = [], sdLog = [];
  for (const z of mids) {
    let r = null;
    for (const row of rows) if (row.depth <= z) r = row;
    condMs.push(r ? +(1000 / r.ohmm).toPrecision(6) : null);
    sdLog.push(r ? r.sd : null);
  }
  return { condMs, sdLog };
}

// TASKS.csv #3486 — the inverted models as a table: one row a station and layer (the last layer is the half-space below the model, its bottom
// blank), the station's file row, line, position, ground elevation when the file has one, the layer's depths, conductivity (mS/m) and
// resistivity (ohm m), whether it is above the station's depth of investigation, the station's misfit. Stations without a model are left out.
export function modelsCsv(data, result, pick) {
  const tops = [0];
  for (const t of result.thick || []) tops.push(tops[tops.length - 1] + t);
  const z = data.z || null;
  const f = (v, d) => (v == null || !Number.isFinite(v) ? "" : String(+v.toFixed(d)));
  // TASKS.csv #1987 — the posterior sd of log10 conductivity per layer (linearised at the solution: it depends on the regularisation), and
  // the solved height / rz with their sd when they were solved for
  const geo = ["height", "rz"].filter((k) => Array.isArray(result[k + "M"]));
  const lines = ["file_row,line,x,y,ground_z,top_m,bottom_m,conductivity_mS_m,resistivity_ohm_m,above_doi,chi,doi_m,sd_log10_cond" + geo.map((k) => `,${k}_m,${k}_sd_m`).join("")];
  let rows = 0;
  (pick || []).forEach((i, j) => {
    const cond = result.condMs?.[j];
    if (!cond) return;
    const doi = result.doi?.[j], chi = result.chi?.[j], sdl = result.sdLog?.[j];
    const geoCells = geo.map((k) => `,${f(result[k + "M"][j], 2)},${f(result[k + "SdM"]?.[j], 2)}`).join("");
    cond.forEach((c, k) => {
      const top = tops[k], bottom = k < tops.length - 1 ? tops[k + 1] : null;
      const above = Number.isFinite(doi) ? (layerMid(result.thick, k) <= doi ? "yes" : "no") : ""; // #4959
      const line = String(data.line[i]).includes(",") ? `"${String(data.line[i]).replace(/"/g, '""')}"` : String(data.line[i]);
      lines.push([i + 1, line, f(data.x[i], 2), f(data.y[i], 2), z ? f(z[i], 2) : "", f(top, 2), bottom == null ? "" : f(bottom, 2), f(c, 4), c > 0 ? f(1000 / c, 3) : "", above, f(chi, 3), f(doi, 1), f(sdl?.[k], 3)].join(",") + geoCells);
      rows++;
    });
  });
  return { text: lines.join("\n") + "\n", rows };
}

// The finished stations from the progress events (each carries the last few batches; a later pass replaces an earlier one).
// state: { condMs: Map, chi: Map, doi: Map, pred: Map, pass: Map, [sdLog, heightM, heightSdM, rzM, rzSdM: Map] } (or null) -> the same, updated
const EXTRA = ["sdLog", "heightM", "heightSdM", "rzM", "rzSdM"]; // TASKS.csv #1987
export function mergePartials(state, partials) {
  const s = state || { condMs: new Map(), chi: new Map(), doi: new Map(), pred: new Map(), pass: new Map() };
  for (const p of partials || []) {
    for (const key of EXTRA) if (p[key] && !s[key]) s[key] = new Map();
    p.idx.forEach((j, k) => {
      if ((s.pass.get(j) ?? -1) > (p.pass ?? 0)) return;
      s.pass.set(j, p.pass ?? 0); s.condMs.set(j, p.condMs[k]); s.chi.set(j, p.chi[k]); s.doi.set(j, p.doi[k]); s.pred.set(j, p.pred[k]);
      for (const key of EXTRA) if (p[key]) s[key].set(j, p[key][k]);
    });
  }
  return s;
}
// gathered partials as a result shaped like the job's (stations not finished: null rows)
export function partialResult(state, n, thick) {
  const at = (m, j) => (m.has(j) ? m.get(j) : null);
  const out = { thick, condMs: Array.from({ length: n }, (_, j) => at(state.condMs, j)), chi: Array.from({ length: n }, (_, j) => at(state.chi, j)), doi: Array.from({ length: n }, (_, j) => at(state.doi, j)), pred: Array.from({ length: n }, (_, j) => at(state.pred, j)), partial: true, finished: state.condMs.size };
  for (const key of EXTRA) if (state[key]) out[key] = Array.from({ length: n }, (_, j) => at(state[key], j));
  return out;
}

// the engine's layer_thicknesses (python-sidecar/app/geophys/em1d.py), here so partial results can be drawn before the job returns its own:
// n - 1 layers from `first` thick down to `bottom`, growing geometrically, then the half-space
export function layerThicknesses(n = 20, first = 3, bottom = 300) {
  if (n < 2) return [];
  const k = n - 1;
  if (first * k >= bottom) return Array(k).fill(bottom / k);
  if (k === 1) return [bottom]; // #4949 — two layers: the one over the half-space is the whole depth asked for
  let lo = 1 + 1e-12, hi = 4, q = 2;
  while (first * (hi ** k - 1) / (hi - 1) < bottom) hi *= 2; // #4949 — few layers need a ratio over 4 (3 layers stopped at 15 m of 300)
  for (let it = 0; it < 200; it++) { q = 0.5 * (lo + hi); const s = first * (q ** k - 1) / (q - 1); if (s < bottom) lo = q; else hi = q; }
  return Array.from({ length: k }, (_, i) => first * q ** i);
}
