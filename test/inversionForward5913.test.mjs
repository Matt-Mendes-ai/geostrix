// The magnetic / gravity pane's Forward model tab, over the real store with a stand-in engine. TASKS.csv #5913: ticking the planned station grid left Grid for Body.
// #5914: how a run ended, when its project was closed meanwhile.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, started, ends, words } from "./helpers/inversionPane.mjs";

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

const RESULT = { kind: "inversion", method: "grav", cells: { x: [500100, 500200], y: [6200100, 6200100], z: [700, 700], dx: [25, 25], dy: [25, 25], dz: [25, 25], value: [0.1, 0.3], support: [1, 1] }, phi_d: 81, target: 81, reachedTarget: true, iterations: 5, history: [],
  predicted: Array(81).fill(0.1), standardDeviation: Array(81).fill(0.02) };
test("#5914 an inversion whose project was closed says so on the tab the pane is on then", async () => {
  const p = await pane(); started.length = ends.length = 0;
  p.v.s.addTerrain({ name: "flat", bbox: [499000, 6199000, 501500, 6201500], gridW: 2, gridH: 2, elevations: [800, 800, 800, 800] });
  await p.choose("grav.csv");
  p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } });
  p.field("Station heights", "data").onChange("ground"); await wait();
  p.field("Height above ground", "data").onChange(0.5); p.field("Core cell").onChange(25); await wait(); p.field("Model depth").onChange(400); await wait();
  p.field("Uncertainty floor").onChange(0.02); await wait();
  p.step().action.onClick(); await until(() => ends.length === 1, "the run");
  p.v.s.newProject(); await wait(200); // the same tab: the pane stays, and with no survey it is on Forward model
  assert.equal(p.v.root.findAll((n) => n.type === "button" && words(n) === "Forward model")[0].props["aria-pressed"], true);
  ends[0](RESULT); await wait();
  assert.match(p.said(), /Run it again: its project was closed/);
  p.v.root.findAll((n) => n.type === "button" && words(n) === "Inversion")[0].props.onClick(); await wait();
  assert.match(p.said(), /Run it again: its project was closed/, "on its own tab too");
});
