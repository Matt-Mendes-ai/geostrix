// TASKS.csv #4108 (the geoscience-correctness review, Geochem area) — each tool's numbers against a known answer, worked by hand from SYNTHETIC data (no sample, no value of anyone's
// project): the unit conversions and the oxide factors (from IUPAC atomic weights, not from the app's table), the readings of below-detection / over-range cells, means and percentiles
// (equal and length-weighted), the threshold rules (Mean + 2 SD, Median + 2 MAD, Tukey, the percentiles), QAQC (control limits, bias against a certified value, blanks, duplicates' RPD),
// levelling (a Huber line through exact ties, the median ratio), fixed-length compositing, and the Isocon slope. Each test says what is expected and why; a disagreement is a finding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { oxideOfHeader, convertUnit, readAssayCell, columnDetectionLimit, blankDetectionLimit, valueIn, makeRangeAverager, compositeDownhole, lengthWeightedPercentile } from "../src/lib/geochem.js";
import { toDisplay, fromDisplay, displayFactor } from "../src/lib/displayUnits.js";
import { populationSummary, candidateThresholds } from "../src/lib/thresholds.js";
import { quantileLinear, percentile, median } from "../src/lib/arrayStats.js";
import { controlLimits, standardSeries, blankRows, duplicatePairs } from "../src/lib/qaqc.js";
import { huberLine, fitLevelling } from "../src/lib/levelling.js";

const close = (got, want, tol, msg) => assert.ok(Math.abs(got - want) <= tol, `${msg || ""} got ${got}, expected ${want} (±${tol})`);

// ---- 1. units
test("units: ppm, g/t, ppb and % convert by the definitions (1 % = 10,000 ppm; 1 g/t = 1 ppm; 1 ppm = 1,000 ppb)", () => {
  const table = [[5000, "ppm", "%", 0.5], [0.5, "%", "ppm", 5000], [1, "g/t", "ppm", 1], [1000, "ppb", "ppm", 1], [2, "%", "g/t", 20000], [3, "ppm", "ppb", 3000], [1, "%", "ppb", 1e7], [250, "ppb", "g/t", 0.25], [0.01, "%", "ppb", 1e5]];
  for (const [v, a, b, want] of table) close(convertUnit(v, a, b), want, 1e-9 * Math.max(1, want), `${v} ${a} -> ${b}`);
  for (const u of ["ppm", "g/t", "ppb", "%"]) close(convertUnit(convertUnit(7.3, u, "ppm"), "ppm", u), 7.3, 1e-9, `round trip ${u}`);
  assert.equal(convertUnit(null, "ppm", "%"), null);
});
test("units: the display factor and toDisplay / fromDisplay agree with convertUnit and invert each other", () => {
  for (const [from, to] of [["ppm", "%"], ["%", "g/t"], ["ppb", "ppm"], ["g/t", "ppb"]]) {
    close(toDisplay(12.5, from, to), convertUnit(12.5, from, to), 1e-9 * 1e7, `toDisplay ${from} -> ${to}`);
    close(fromDisplay(toDisplay(12.5, from, to), from, to), 12.5, 1e-9, `round trip ${from} -> ${to}`);
    close(displayFactor(from, to) * 12.5, convertUnit(12.5, from, to), 1e-9 * 1e7, `factor ${from} -> ${to}`);
  }
});
test("oxide factors: every oxide / element mass ratio the import uses is the one the IUPAC atomic weights give (to 0.07 %)", () => {
  const W = { Li: 6.94, O: 15.999, Fe: 55.845, Si: 28.085, Ti: 47.867, Al: 26.9815, Mn: 54.938, Mg: 24.305, Ca: 40.078, Na: 22.9898, K: 39.0983, P: 30.9738, Cr: 51.9961, Ba: 137.327, Sr: 87.62, Zr: 91.224, Ta: 180.948, Nb: 92.906, Rb: 85.4678, Cs: 132.905, Sn: 118.71, As: 74.9216, Ni: 58.6934, Pb: 207.2, Sb: 121.76, Zn: 65.38, Co: 58.9332, Th: 232.038, Cu: 63.546, U: 238.029, La: 138.905, Bi: 208.98, W: 183.84, Hf: 178.49, Ce: 140.116, Y: 88.9058, V: 50.9415, S: 32.06 };
  const F = { SiO2: "Si1O2", TiO2: "Ti1O2", Al2O3: "Al2O3", Fe2O3: "Fe2O3", FeO: "Fe1O1", MnO: "Mn1O1", MgO: "Mg1O1", CaO: "Ca1O1", Na2O: "Na2O1", K2O: "K2O1", P2O5: "P2O5", Cr2O3: "Cr2O3", BaO: "Ba1O1", SrO: "Sr1O1", ZrO2: "Zr1O2", Li2O: "Li2O1", Ta2O5: "Ta2O5", Nb2O5: "Nb2O5", Rb2O: "Rb2O1", Cs2O: "Cs2O1", SnO2: "Sn1O2", As2O3: "As2O3", NiO: "Ni1O1", PbO: "Pb1O1", Sb2O3: "Sb2O3", ZnO: "Zn1O1", CoO: "Co1O1", ThO2: "Th1O2", CuO: "Cu1O1", U3O8: "U3O8", La2O3: "La2O3", Bi2O3: "Bi2O3", WO3: "W1O3", HfO2: "Hf1O2", CeO2: "Ce1O2", Y2O3: "Y2O3", V2O5: "V2O5", SO3: "S1O3" };
  for (const [ox, f] of Object.entries(F)) {
    const m = f.match(/^([A-Z][a-z]?)(\d)O(\d)$/), el = m[1], n = Number(m[2]), o = Number(m[3]);
    const truth = (n * W[el] + o * W.O) / (n * W[el]), lib = oxideOfHeader(ox);
    assert.equal(lib.symbol, el, `${ox} is an oxide of ${el}`);
    assert.ok(Math.abs(lib.factor - truth) / truth < 0.0007, `${ox}: app ${lib.factor}, atomic weights ${truth.toFixed(4)}`);
  }
  // an element read as its oxide and back: 1 % Fe is 1.4297 % Fe2O3 (and 100 % of Fe2O3 is 69.94 % Fe)
  close(convertUnit(1, "%", "% Fe2O3"), 1.4297, 0.001, "Fe -> Fe2O3");
});

// ---- 2. below detection, over range, no data
test("a cell below detection is read at half its limit, with the '<' qualifier; over range at its ceiling with '>'; blank and text codes are no value", () => {
  const eq = (raw, want, ...rest) => { const r = readAssayCell(raw, ...rest); assert.equal(r.value, want.value, `${JSON.stringify(raw)} value`); assert.equal(r.qualifier, want.qualifier, `${JSON.stringify(raw)} qualifier`); };
  eq("<0.5", { value: 0.25, qualifier: "<" }); eq("< 2", { value: 1, qualifier: "<" }); eq("<0.005", { value: 0.0025, qualifier: "<" });
  eq(">1000", { value: 1000, qualifier: ">" }); eq("3.2", { value: 3.2, qualifier: null }); eq("0", { value: 0, qualifier: null }); eq("", { value: null, qualifier: null });
  eq("-0.5", { value: 0.25, qualifier: "<" }); // a negative code is the lab's "<0.5"
  eq("ND", { value: 0.05, qualifier: "<" }, "bdl", 0, 0.1); // text below detection, with the column's limit 0.1
  eq("NA", { value: null, qualifier: null }); eq("n/a", { value: null, qualifier: null }); // not assayed is not zero
  assert.equal(columnDetectionLimit(["<0.5", "<0.5", "<1", 3, 4]), 0.5, "the most common '<x' is the column's limit");
  assert.equal(columnDetectionLimit([-0.01, -0.01, -0.02, 1, 2]), 0.01, "else the most common small negative code");
  assert.deepEqual(blankDetectionLimit(["<0.2", "<0.2", "5", ""]), { limit: 0.2, basis: "lt" });
  assert.deepEqual(blankDetectionLimit(["3", "0.7", ""]), { limit: 0.7, basis: "min" });
});

// ---- 3. means, percentiles, length weighting
const A = (hole, from, to, values, extra = {}) => ({ hole_id: hole, from, to, values, ...extra });
test("length-weighted mean over a window: metres with a result, weighted by length; a gap is excluded, not zero", () => {
  const units = { Au: "g/t" };
  // 0-1 m 1 g/t, 1-3 m 4 g/t, (3-4 m not sampled), 4-5 m 2 g/t: mean over 0-5 = (1*1 + 4*2 + 2*1) / 4 m assayed = 11 / 4 = 2.75 (NOT 11/5)
  const rows = [A("H1", 0, 1, { Au: 1 }), A("H1", 1, 3, { Au: 4 }), A("H1", 4, 5, { Au: 2 })];
  const avg = makeRangeAverager(rows, units);
  close(avg("H1", 0, 5, "Au", "g/t"), 2.75, 1e-9, "0-5 m");
  close(avg("H1", 0, 3, "Au", "g/t"), 3, 1e-9, "0-3 m = (1 + 8) / 3");
  close(avg("H1", 0.5, 2, "Au", "g/t"), (0.5 * 1 + 1 * 4) / 1.5, 1e-9, "a window that cuts two intervals: only the metres inside count");
  assert.equal(avg("H1", 3.2, 3.8, "Au", "g/t"), null, "no assay in the window: no answer, not 0");
  // the same in another unit: 4 g/t is 0.0004 %
  close(avg("H1", 1, 3, "Au", "%"), 0.0004, 1e-12, "converted to %");
});
test("quantiles: the linear (type 7, spreadsheet) percentile on equal weights, the plotting-position one on lengths — by hand", () => {
  // 1 2 3 4: P50 = 2.5; P25 = 1 + 0.75 * 1 = 1.75; P90 = 3 + 0.7 = 3.7 (type 7: h = (n-1)p)
  close(quantileLinear([4, 1, 3, 2], 0.5), 2.5, 1e-12); close(quantileLinear([4, 1, 3, 2], 0.25), 1.75, 1e-12); close(quantileLinear([4, 1, 3, 2], 0.9), 3.7, 1e-12);
  close(median([5, 1, 9, 3]), 4, 1e-12, "even count: the mean of the two middle values");
  // populationSummary on 1..9 (n 9): median 5; weighted with lengths 1,1,2 over values 1,3,5 (Hazen positions .125 .375 .75): P50 between 3 and 5 at t = (0.5-0.375)/(0.375) = 1/3 -> 3.6667
  assert.equal(populationSummary([1, 2, 3, 4, 5, 6, 7, 8, 9]).median, 5);
  close(populationSummary([1, 3, 5], 0, [1, 1, 2]).median, 3 + 2 / 3, 1e-9, "length-weighted median");
});
test("the length-weighted percentile of the cap audit is the first value whose cumulative length reaches p of the total", () => {
  // 1 g/t over 1 m, 3 g/t over 1 m, 5 g/t over 2 m (total 4 m): P50 target 2 m -> the cumulative 1, 2 reaches it at 3 g/t; P90 target 3.6 m -> 5 g/t; P10 target 0.4 m -> 1 g/t
  const rows = [A("H", 0, 1, { Au: 1 }), A("H", 1, 2, { Au: 3 }), A("H", 2, 4, { Au: 5 })];
  assert.equal(lengthWeightedPercentile(rows, "Au", "g/t", { Au: "g/t" }, 50), 3);
  assert.equal(lengthWeightedPercentile(rows, "Au", "g/t", { Au: "g/t" }, 90), 5);
  assert.equal(lengthWeightedPercentile(rows, "Au", "g/t", { Au: "g/t" }, 10), 1);
});

// ---- 4. thresholds
test("threshold rules on 1..10: the percentiles, Mean + 2 SD (log), Median + 2 MAD (log), Tukey (log), Mean + 2 SD (values) — each worked by hand", () => {
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], s = populationSummary(v), c = candidateThresholds(s).values;
  close(c.p90, 9.1, 1e-9, "P90 (type 7: 1 + 9 * 0.9 = 9.1)"); close(c.p95, 9.55, 1e-9, "P95"); close(c.p98, 9.82, 1e-9, "P98");
  const L = v.map(Math.log10), mean = L.reduce((a, b) => a + b, 0) / 10, sd = Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / 9);
  close(c.mean2sd, 10 ** (mean + 2 * sd), 1e-9 * c.mean2sd, "Mean + 2 SD of the logs (SD with n - 1)");
  const medL = (L[4] + L[5]) / 2, mad = 1.4826 * median(L.map((x) => Math.abs(x - medL)));
  close(c.median2mad, 10 ** (medL + 2 * mad), 1e-9 * c.median2mad, "Median + 2 MAD (MAD scaled by 1.4826)");
  const q1 = quantileLinear(L, 0.25), q3 = quantileLinear(L, 0.75);
  close(c.tukey, 10 ** (q3 + 1.5 * (q3 - q1)), 1e-9 * c.tukey, "Q3 + 1.5 IQR of the logs");
  const m = 5.5, sdv = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / 9);
  close(c.amean2sd, m + 2 * sdv, 1e-9, "Mean + 2 SD of the values = 5.5 + 2 * 3.0277 = 11.555");
  close(c.amean2sdLow, null === c.amean2sdLow ? 0 : m - 2 * sdv, 1e-9, "Mean - 2 SD (depletion) is 5.5 - 6.055 < 0: no threshold");
  assert.equal(c.amean2sdLow, null);
});

// ---- 5. QAQC
test("QAQC: control limits are mean +/- 2 and 3 SD (n - 1); against a certified value the bias is (observed mean - certified) / certified", () => {
  const v = [9, 10, 11, 10, 10], mean = 10, sd = Math.sqrt((1 + 0 + 1 + 0 + 0) / 4);
  const cl = controlLimits(v);
  close(cl.mean, mean, 1e-12); close(cl.sd, sd, 1e-12); close(cl.ucl2, mean + 2 * sd, 1e-12); close(cl.lcl3, mean - 3 * sd, 1e-12);
  const rows = v.map((x, i) => A("STD", i, i + 1, { Au: x }));
  const s = standardSeries(rows, "Au", { Au: "g/t" }, { mean: 9.5, sd: 0.5 });
  close(s.biasPct, ((10 - 9.5) / 9.5) * 100, 1e-9, "bias +5.26 %");
  assert.equal(s.limits.certified, true); close(s.limits.ucl2, 10.5, 1e-12, "the certified mean + 2 SD");
  assert.deepEqual(s.points.map((p) => p.outside2sd), [false, false, true, false, false], "only 11 is above 10.5 (and 9 is on the limit 8.5..10.5: inside)");
});
test("QAQC: a blank above the threshold is flagged, at it is not; the duplicate pair's RPD is |a - b| / mean x 100", () => {
  const units = { Au: "g/t" };
  const blanks = blankRows([A("B1", 0, 1, { Au: 0.05 }, { sample_type: "Blank" }), A("B2", 0, 1, { Au: 0.2 }, { sample_type: "Blank" }), A("H", 0, 1, { Au: 9 })], "Au", units, 0.1);
  assert.deepEqual(blanks.map((b) => b.flagged), [false, true]);
  const pairs = duplicatePairs([A("H", 0, 1, { Au: 4 }), A("H", 0, 1, { Au: 6 }, { sample_type: "Duplicate" })], "Au", units);
  assert.equal(pairs.length, 1); close(pairs[0].rpd, (2 / 5) * 100, 1e-9, "RPD of 4 and 6 = 2 / 5 = 40 %"); assert.equal(pairs[0].v1, 4); assert.equal(pairs[0].v2, 6);
});

// ---- 6. levelling
test("levelling: a Huber line through ties that lie exactly on y = 2x + 0.1 (log10) finds slope 2 and intercept 0.1; one wild tie moves it by under 5 %", () => {
  const xs = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4], ys = xs.map((x) => 2 * x + 0.1);
  const exact = huberLine(xs, ys);
  close(exact.b, 2, 1e-9, "slope"); close(exact.a, 0.1, 1e-9, "intercept");
  const wild = huberLine(xs, ys.map((y, i) => (i === 3 ? y + 3 : y)));
  assert.ok(Math.abs(wild.b - 2) / 2 < 0.05 && Math.abs(wild.a - 0.1) < 0.1, `Huber is not dragged by one tie: slope ${wild.b}, intercept ${wild.a}`);
  assert.equal(wild.downweighted >= 1, true);
});
test("levelling: ties give the median ratio reference / survey; fewer than five ties is no level", () => {
  const mk = (id, src, x, v) => ({ sample_id: id, x, y: 0, z: null, medium: "soil", attrs: { source: src }, values: { Au: v } });
  const ref = [], sur = [];
  for (let i = 0; i < 6; i++) { ref.push(mk(`r${i}`, "A", i * 100, 10 * (i + 1))); sur.push(mk(`s${i}`, "B", i * 100 + 5, 5 * (i + 1))); } // each reference sample is exactly twice the survey sample 5 m away
  const fit = fitLevelling([...ref, ...sur], { symbol: "Au", medium: "soil", column: "source", reference: "A", survey: "B", radiusM: 25 });
  assert.equal(fit.ties.n, 6); assert.equal(fit.ties.ok, true); close(fit.ties.factor, 2, 1e-9, "median ratio");
  const few = fitLevelling([...ref.slice(0, 3), ...sur.slice(0, 3)], { symbol: "Au", medium: "soil", column: "source", reference: "A", survey: "B", radiusM: 25 });
  assert.equal(few.ties.ok, false);
});

// ---- 7. compositing
test("fixed-length compositing: 2 m composites are length-weighted over the metres sampled, never past a domain contact, and report their coverage", () => {
  const units = { Au: "g/t" };
  // H: 0-1 m 1 g/t, 1-2 m 3 g/t  -> composite 0-2 = 2.0;  (2-3 not sampled) 3-4 m 6 g/t -> composite 2-4 = 6 over 1 of 2 m (coverage 0.5)
  const rows = [A("H", 0, 1, { Au: 1 }), A("H", 1, 2, { Au: 3 }), A("H", 3, 4, { Au: 6 })];
  const out = compositeDownhole(rows, "Au", "g/t", units, { length: 2, minCoverage: 0.4 });
  assert.equal(out.length, 2);
  const grade = (c) => c.grade ?? c.value ?? c.avgGrade;
  close(grade(out[0]), 2, 1e-9, "0-2 m"); close(grade(out[1]), 6, 1e-9, "2-4 m: the unsampled metre is left out, not averaged in as zero");
  assert.equal(out[0].from, 0); assert.equal(out[0].to, 2); close(out[1].coverage, 0.5, 1e-9);
  // a contact at 1 m (domain A 0-1, domain B 1-4): the composite breaks there: 0-1 = 1.0, 1-3 = 3 (its one sampled metre; 2-3 is a gap)
  const split = compositeDownhole(rows, "Au", "g/t", units, { length: 2, minCoverage: 0.4, domainRows: [{ hole_id: "H", from: 0, to: 1, value: "A" }, { hole_id: "H", from: 1, to: 4, value: "B" }] });
  assert.deepEqual(split.map((c) => [c.from, c.to, +grade(c).toFixed(6)]).slice(0, 2), [[0, 1, 1], [1, 3, 3]]);
  // a cap applies to each SAMPLE before averaging: cap 4 turns the 6 into 4: 2-4 m = 4
  const capped = compositeDownhole(rows, "Au", "g/t", units, { length: 2, minCoverage: 0.4, capValue: 4 });
  close(grade(capped[1]), 4, 1e-9, "capped per sample");  // cap 4: the 6 becomes 4
});
test("compositing keeps the answer in the unit asked for (a % composite of g/t samples)", () => {
  const rows = [A("H", 0, 2, { Au: 20000 })];
  const out = compositeDownhole(rows, "Au", "%", { Au: "ppm" }, { length: 2 });
  const g = out[0].grade ?? out[0].value ?? out[0].avgGrade;
  close(g, 2, 1e-9, "20,000 ppm = 2 %");
});
test("valueIn reads a stored value in another unit, null stays null", () => {
  assert.equal(valueIn({ values: { Cu: 5000 } }, "Cu", "%", { Cu: "ppm" }), 0.5);
  assert.equal(valueIn({ values: {} }, "Cu", "%", { Cu: "ppm" }), null);
  assert.equal(valueIn({ values: { Cu: 0.5 } }, "Cu", "ppm", { Cu: "%" }), 5000);
});

// ---- 8. Isocon
test("Isocon (Grant 1986): the slope is the mean ratio of the immobile elements; each element's change is 100 x (ratio / slope - 1); the bulk mass change is (1 / slope - 1)", async () => {
  const { isoconBalance } = await import("../src/lib/isoconGroups.js");
  // precursor: Al 8, Ti 0.4, Zr 100, K 2, Na 3, Cu 50; altered: Al 9.6 (x1.2), Ti 0.56 (x1.4), Zr 130 (x1.3), K 5.2 (x2.6), Na 1.5 (x0.5), Cu 50 (x1)
  const P = { values: { Al: 8, Ti: 0.4, Zr: 100, K: 2, Na: 3, Cu: 50 }, ns: {}, lts: {} }, Q = { values: { Al: 9.6, Ti: 0.56, Zr: 130, K: 5.2, Na: 1.5, Cu: 50 }, ns: {}, lts: {} };
  const r = isoconBalance(P, Q, ["Al", "Ti", "Zr", "K", "Na", "Cu"], new Set(["Al", "Ti", "Zr"]));
  close(r.slope, (1.2 + 1.4 + 1.3) / 3, 1e-12, "mean of 1.2, 1.4, 1.3 = 1.3"); close(r.bulkMassChangePct, (1 / 1.3 - 1) * 100, 1e-9, "-23.077 %");
  const by = Object.fromEntries(r.table.map((t) => [t.symbol, t.pct]));
  close(by.K, 100 * (2.6 / 1.3 - 1), 1e-9, "K gained 100 %"); close(by.Na, 100 * (0.5 / 1.3 - 1), 1e-9, "Na lost 61.5 %"); close(by.Cu, 100 * (1 / 1.3 - 1), 1e-9, "Cu constant in concentration lost 23.1 % in mass");
  for (const s of ["Al", "Ti", "Zr"]) close(by[s], 100 * ({ Al: 1.2, Ti: 1.4, Zr: 1.3 }[s] / 1.3 - 1), 1e-9, `${s} (immobile) departs from the isocon by its own ratio`);
  close(r.spread, Math.sqrt(((1.2 - 1.3) ** 2 + (1.4 - 1.3) ** 2 + 0) / 3) / 1.3, 1e-12, "spread of the immobile ratios about the slope");
  assert.equal(r.table[0].symbol, "Na", "the table runs from the largest loss up");
  // one immobile element: the slope is its ratio and it plots on the isocon (0 % change)
  const one = isoconBalance(P, Q, ["Al", "K"], new Set(["Al"]));
  close(one.slope, 1.2, 1e-12); close(one.table.find((t) => t.symbol === "Al").pct, 0, 1e-9); assert.equal(one.spread, 0);
  // no immobile element with data in both groups: no balance, said so
  assert.ok(isoconBalance(P, Q, ["K"], new Set(["Zr"])).error);
});

// ---- 9. alteration indices (Large et al. 2001) — from the published definitions, with oxides from the atomic weights
test("Ishikawa AI = 100 (K2O + MgO) / (K2O + MgO + Na2O + CaO) and CCPI = 100 (MgO + FeO) / (MgO + FeO + Na2O + K2O), worked on element wt % -> oxide wt %", async () => {
  const { addCalculatedElement, CALC_PRESETS } = await import("../src/lib/calcElement.js");
  const els = ["K", "Mg", "Na", "Ca", "Fe"].map((s) => ({ symbol: s, unit: "%" }));
  const row = { hole_id: "H", from: 0, to: 1, values: { K: 2, Mg: 1, Na: 1, Ca: 2, Fe: 3 } };
  const oxide = { K: 94.196 / (2 * 39.0983), Mg: 40.304 / 24.305, Na: 61.979 / (2 * 22.9898), Ca: 56.077 / 40.078, Fe: 71.844 / 55.845 }; // K2O, MgO, Na2O, CaO, FeO per element
  const K2O = 2 * oxide.K, MgO = 1 * oxide.Mg, Na2O = 1 * oxide.Na, CaO = 2 * oxide.Ca, FeO = 3 * oxide.Fe;
  const run = (name) => { const p = CALC_PRESETS.find((x) => x.name === name); return addCalculatedElement([row], els, name, p.expr, "index", { readUnits: p.units }).assays[0].values[name]; };
  close(run("AI"), (100 * (K2O + MgO)) / (K2O + MgO + Na2O + CaO), 0.05, "AI");
  close(run("CCPI"), (100 * (MgO + FeO)) / (MgO + FeO + Na2O + K2O), 0.05, "CCPI");
});

// ---- 10. correlation
test("correlation: Pearson, Spearman (ties take the mean rank) and log10 Pearson, by hand; the matrix drops a pair's missing rows (pairwise), not the whole row", async () => {
  const { pearson, correlate, correlationMatrix } = await import("../src/lib/correlation.js");
  close(pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1, 1e-12); close(pearson([1, 2, 3, 4], [8, 6, 4, 2]), -1, 1e-12);
  assert.equal(pearson([1, 1, 1], [1, 2, 3]), null, "no spread: no coefficient");
  // x = 1 2 2 4 (ranks 1, 2.5, 2.5, 4), y = 1 3 2 4 (ranks 1 3 2 4): sxy = 4.5, sxx = 4.5, syy = 5 -> r = 4.5 / sqrt(22.5) = 0.948683
  close(correlate([1, 2, 2, 4], [1, 3, 2, 4], "spearman").r, 4.5 / Math.sqrt(22.5), 1e-12, "Spearman with a tie");
  // y = x^2 on 1..5: Spearman 1 (monotone), Pearson of the logs 1 (log y = 2 log x), raw Pearson < 1
  const x = [1, 2, 3, 4, 5], y = x.map((v) => v * v);
  close(correlate(x, y, "spearman").r, 1, 1e-12); close(correlate(x, y, "log").r, 1, 1e-12); assert.ok(correlate(x, y, "pearson").r < 0.99);
  assert.equal(correlate([0, 1, 2, 3], [5, 4, 3, 2], "log").n, 3, "a zero cannot be logged: dropped");
  const m = correlationMatrix({ A: [1, 2, 3, 4, null], B: [2, 4, 6, 8, 100], C: [4, 3, 2, 1, null] }, ["A", "B", "C"], "pearson");
  const get = (a, b) => { const c = m.matrix ? m.matrix[a]?.[b] : m[a]?.[b]; return c && typeof c === "object" ? c : { r: c }; };
  close(get("A", "B").r, 1, 1e-12, "the 5th row has no A: it is not used for A-B (B's 100 does not spoil it)"); close(get("A", "C").r, -1, 1e-12);
});

// ---- 11. levelling applied, compositing weighted by density
test("a levelled value: the median-ratio method multiplies by the factor; the Huber method applies the fitted line in log10", async () => {
  const { leveller } = await import("../src/lib/levelling.js");
  const fit = { ties: { ok: true, factor: 2, huber: { a: 0.1, b: 1 } }, stats: { ok: false } };
  close(leveller(fit, "ties")(10), 20, 1e-12); close(leveller(fit, "huber")(10), 10 ** (0.1 + 1), 1e-9); assert.equal(leveller({ ties: { ok: false }, stats: { ok: false } }, "ties"), null);
});
test("compositing weighted by density: grade = sum(g x l x rho) / sum(l x rho)", () => {
  const rows = [A("H", 0, 1, { Au: 1 }), A("H", 1, 2, { Au: 3 })];
  const rho = (hole, from) => (from < 1 ? 2 : 4); // 2 t/m3 for the first metre, 4 for the second
  const out = compositeDownhole(rows, "Au", "g/t", { Au: "g/t" }, { length: 2, densityAt: rho });
  const g = out[0].grade ?? out[0].value ?? out[0].avgGrade;
  close(g, (1 * 1 * 2 + 3 * 1 * 4) / (1 * 2 + 1 * 4), 1e-9, "(2 + 12) / 6 = 2.3333");
});

// ---- 12. Layout: a scale bar against the map scale
test("Layout: a bar's printed length x the map's scale is the distance it says — viewports, snapshots and drill plans (96 px per paper inch)", async () => {
  const { viewPxPerMetre, bindScaleBar, withLiveScaleBars } = await import("../src/lib/layoutLinks.js");
  const { viewportScaleText, metresPerPagePx } = await import("../src/lib/layoutGeometry.js");
  const { pxPerMetre, PAGE_PX_PER_PAPER_M } = await import("../src/lib/pagePxScale.js");
  const MM_PER_PX = 25.4 / 96;
  // a captured 3D view 500 px tall on the sheet that shows 1,000 m of ground: 0.5 px per metre, so 1 px = 2 m, and the map scale is 2 m / (25.4 / 96 mm) = 1 : 7,559
  const vp = { id: "v", type: "viewport", src: "x", x: 0, y: 0, w: 500, h: 500, capW: 500, capH: 500, worldHeightAtTarget: 1000 };
  close(viewPxPerMetre(vp), 0.5, 1e-12, "px per metre"); close(metresPerPagePx(vp), 2, 1e-12);
  const scale = (1 / viewPxPerMetre(vp)) / (MM_PER_PX / 1000);
  assert.equal(Number(viewportScaleText(vp).split(":")[1].replace(/[^\d]/g, "")), Math.round(scale), `the frame says ${viewportScaleText(vp)}, the arithmetic ${scale.toFixed(0)}`);
  const bar = withLiveScaleBars([vp, { ...bindScaleBar({ id: "b", type: "scale", meters: 100 }, vp), boundTo: "v", meters: 100 }])[1];
  const barMm = bar.meters * bar.pxPerMeter * MM_PER_PX; // the bar's printed length
  close((barMm / 1000) * scale, bar.meters, 0.01 * bar.meters, "the bar's length on paper at the map's scale is its distance (within 1 %)");
  // a plan drawn at 1 : 5,000: 100 m is 20 mm on paper = 75.59 px
  const ppm = pxPerMetre(5000);
  close(ppm, PAGE_PX_PER_PAPER_M / 5000, 1e-9); close(100 * ppm * MM_PER_PX, 20, 1e-6, "100 m at 1 : 5,000 is 20 mm");
  // a bound bar follows its view: the same view re-captured at twice the ground (1 : 15,118) halves the pixels per metre and the bar's length follows
  const vp2 = { ...vp, worldHeightAtTarget: 2000 };
  const bar2 = withLiveScaleBars([vp2, { id: "b", type: "scale", boundTo: "v", meters: 100, pxPerMeter: 0.5 }]);
  close(bar2[1].pxPerMeter, 0.25, 1e-12, "live scale bar");
  // a bar too short / long to draw (outside 40-600 px) takes a round length near the default: 100 m at 0.01 px/m would be 1 px
  const tiny = withLiveScaleBars([{ ...vp, worldHeightAtTarget: 50000 }, { id: "b", type: "scale", boundTo: "v", meters: 100, pxPerMeter: 0.5 }])[1];
  assert.ok(tiny.meters * tiny.pxPerMeter >= 40 && tiny.meters * tiny.pxPerMeter <= 600, `a re-captured view keeps a drawable bar: ${tiny.meters} m x ${tiny.pxPerMeter} = ${tiny.meters * tiny.pxPerMeter} px`);
});

// ---- 13. robust z, the cap's effect
test("robust z = (log10 value - median of logs) / (1.4826 x MAD of logs); a cap's effect is the metal (grade x length) above it as a share of the total", async () => {
  const { robustZ } = await import("../src/lib/thresholds.js");
  const { capEffect } = await import("../src/lib/probPlot.js");
  const v = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], s = populationSummary(v), L = v.map(Math.log10);
  const medL = median(L), mad = 1.4826 * median(L.map((x) => Math.abs(x - medL)));
  close(robustZ(200, s), (Math.log10(200) - medL) / mad, 1e-9, "z of 200");
  close(robustZ(Math.pow(10, medL), s), 0, 1e-9, "z at the median is 0");
  // values 1 and 10, 1 m each, capped at 5: the 10 loses 5 of the 11 g/t x m = 45.45 % of the metal
  const e = capEffect([1, 10], [1, 1], 5);
  assert.equal(e.above, 1);
  close(e.pctMetalRemoved, (5 / 11) * 100, 1e-9, "share of the metal removed, in per cent");
});
