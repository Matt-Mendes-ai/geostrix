// The magnetic / gravity pane's Forward model tab, over the real store with a stand-in engine. TASKS.csv #5913: ticking the planned station grid left Grid for Body.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, words, started } from "./helpers/inversionPane.mjs";

const squares = (p) => p.v.root.findAll((n) => n.type === "button" && n.props["data-square"] && ["Grid", "Body", "Geology", "Contacts"].includes(words(n)));
const lit = (p) => squares(p).filter((n) => n.props["aria-pressed"]).map(words);
const tick = (p) => p.v.root.findAll((n) => n.type === "input" && n.props.type === "checkbox").find((n) => /planned station grid/.test(words(n.parent)));
const box = (p, label) => p.v.root.findAll((n) => n.props?.label === label && n.props.onChange && "value" in n.props)[0].props;

test("#5913 with no survey, ticking the planned grid and typing its extent stays on Grid", async () => {
  const p = await pane();
  p.v.s.setLayers((l) => ({ ...l, geophys_pts: [] })); await wait();
  await until(() => squares(p).length === 4, "the forward models");
  assert.deepEqual(lit(p), ["Grid"]);
  tick(p).props.onChange({ target: { checked: true } }); await wait();
  assert.equal(tick(p).props.checked, true);
  assert.deepEqual(lit(p), ["Grid"], "ticked, with nothing to lay it out from yet");
  for (const [label, v] of [["E from", 500000], ["E to", 500800], ["N from", 6200000], ["N to", 6200400]]) { box(p, label).onChange(v); await wait(); assert.deepEqual(lit(p), ["Grid"], label); }
  assert.match(words(p.v.root), /\d+ stations on \d+ line/);
  squares(p).find((n) => words(n) === "Body").props.onClick(); await wait();
  assert.deepEqual(lit(p), ["Body"], "Body when it is pressed");
});

// #5779 (Matt's yes, 2026-12-29): the Body tab's one Contrast box kept its number when the method changed, 0.3 g/cc read as 0.3 SI, and a gravity result stayed on screen as the magnetic one
const plateBox = (p, k) => p.v.root.findAll((n) => n.props?.["data-plate-field"] === k)[0].findAll((n) => n.props?.onChange && "value" in n.props)[0].props;
const press = async (p, re) => { const b = p.v.root.findAll((n) => n.type === "button" && re.test(words(n)) && !n.props.disabled)[0]; assert.ok(b, `a button ${re}`); b.props.onClick(); await wait(); };
const PLATE = { cx: 500200, cy: 6200200, cz: 650, dipDirection: 90, dip: 60, thickness: 20, strikeLength: 200, dipExtent: 150 };

test("#5779 the plate's contrast is the method's own; its place and shape are both methods'", async () => {
  const p = await pane(); await p.choose("grav.csv"); await press(p, /^Forward model$/);
  if (!lit(p).includes("Body")) await press(p, /^Body$/);
  await until(() => p.v.root.findAll((n) => n.props?.["data-plate-field"] === "contrast").length, "the plate's boxes");
  for (const [k, v] of Object.entries({ ...PLATE, contrast: 0.3 })) { plateBox(p, k).onChange(v); await wait(); }
  assert.equal(plateBox(p, "contrast").value, "0.3");
  await p.choose("mag.csv"); await until(() => /Contrast \(SI\)|Contrast\s*SI/.test(words(p.v.root)), "the susceptibility box");
  assert.equal(plateBox(p, "contrast").value, "", "0.3 g/cc is not 0.3 SI");
  for (const [k, v] of Object.entries(PLATE)) assert.equal(plateBox(p, k).value, String(v), k);
  p.step().action.onClick(); await wait(); assert.match(p.said(), /Fill in every plate field/, "nothing runs on the other method's number");
  plateBox(p, "contrast").onChange(0.02); await wait(); assert.equal(plateBox(p, "contrast").value, "0.02");
  await p.choose("grav.csv"); assert.equal(plateBox(p, "contrast").value, "0.3");
  p.v.s.addTerrain({ bbox: [499000, 6199000, 502000, 6202000], gridW: 2, gridH: 2, elevations: [700, 700, 700, 700], noDataMask: null }); await wait(); await p.choose("mag.csv"); await p.choose("grav.csv");
  const all = (label, v) => { const b = p.v.root.findAll((n) => (n.props?.["aria-label"] || n.props?.label || "").startsWith(label) && n.props.onChange && "value" in n.props)[0]; assert.ok(b, label); b.props.onChange(v); };
  all("Core cell", 25); await wait(); all("Model depth", 400); await wait();
  p.v.root.findAll((n) => n.type === "input" && n.props.type === "checkbox").find((n) => /Bouguer/.test(words(n.parent))).props.onChange({ target: { checked: true } }); p.field("Station heights", "data").onChange("sensor"); await wait();
  p.step().action.onClick(); await until(() => started.length === 1 || p.said(), "the run"); assert.equal(started.length, 1, p.said());
  assert.deepEqual([started[0].method, (started[0].plates || [started[0].plate])[0].contrast], ["grav", 0.3], "the engine gets gravity's own");
  p.v.s.updateGeophysSurvey("grav.csv", { method: "" }); await wait(); // no label: the method is changed by hand, on the same survey
  await press(p, /^Magnetics/); assert.equal(plateBox(p, "contrast").value, "0.02"); await press(p, /^Gravity/); assert.equal(plateBox(p, "contrast").value, "0.3");
});

test("#5779 a result is on screen with its own method only, a forward model's and an inversion's, and is back with it", async () => {
  const at = { stations: [[500000, 6200000, 800], [500050, 6200000, 800]], observed: [0.1, 0.3] };
  const forward = { result: { kind: "forward", method: "grav", body: "plate", rmsObserved: 0.3, runs: [{ dip: 60, rmsResidual: 0.21, baseLevel: 0.1, plateCells: 40, predicted: [0.1, 0.2] }] }, prepared: at, meta: {} };
  const p = await pane(), shown = () => p.v.root.findAll((n) => Array.isArray(n.props?.steps) && "result" in n.props)[0].props.result;
  await p.choose("grav.csv"); await press(p, /^Forward model$/); p.kept.set("inversion.lastResult", forward); await press(p, /^Grid$/); await press(p, /^Body$/);
  await until(shown, "the gravity result"); assert.match(words(p.v.root), /Forward model result/);
  await p.choose("mag.csv"); assert.equal(!!shown(), false, "not as the magnetic one"); assert.equal(/Forward model result/.test(words(p.v.root)), false);
  await p.choose("grav.csv"); await until(shown, "back with its method");
  const inversion = { result: { kind: "inversion", method: "grav", rmsNormalized: 1, chiFactor: 1, iterations: 7, predicted: [0.1, 0.3], observedUsed: [0.1, 0.3], uncertainty: [0.02, 0.02], history: [] }, prepared: at, verdict: null };
  await press(p, /^Inversion$/); assert.equal(!!shown(), false, "a forward model is not an inversion"); p.kept.set("inversion.lastResult", inversion);
  await p.choose("mag.csv"); assert.equal(!!shown(), false, "nor the gravity inversion"); await p.choose("grav.csv"); await until(shown, "the gravity inversion is back");
});
