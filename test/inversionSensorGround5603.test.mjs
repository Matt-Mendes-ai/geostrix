// TASKS.csv #5603 — magnetic / gravity inversion with 'z column is the sensor elevation' and no terrain: the ground made from the stations sat AT the sensor
// (clearance 0.0 m) and the engine refused every station, naming a height setting this mode did not show. Made-up surveys; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, started, words } from "./helpers/inversionPane.mjs";

const mode = (p, k) => p.all(p.body("data")).filter((e) => e.type === "input" && e.props.name === "inv-z")[k].props.onChange(); // 0 sensor, 1 ground, 2 drape
const height = (p) => p.field("Height above ground", "data");
const ground = (p) => p.button("fit", /^Ground from the stations' own elevations…$/);
const shown = (p) => p.all(p.body("fit")).map((e) => words(e.props.children)).join(" ");

test("the sensor height is asked for, and the ground goes that far below the sensor", async () => {
  const p = await pane(802); // z: the sensor, 2 m over flat ground at 800 m
  await p.choose("mag.csv"); p.v.s.setEpsg(26909); await wait();
  p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } });
  mode(p, 0); await wait();
  assert.ok(height(p), "the height is shown in this mode when there is no terrain");
  ground(p).props.onClick(); await wait();
  assert.match(shown(p), /First enter Height above ground \(Data step\)\./); assert.ok(ground(p), "and no ground is made at the sensor");
  height(p).onChange(2); await wait(); ground(p).props.onClick(); await wait(); assert.ok(!ground(p), "the ground is made");
  for (const [l, v] of [["Strength (nT)", 56000], ["Inclination (°)", 70], ["Declination (° true)", 18]]) { p.field(l, "field").onChange(v); await wait(); }
  p.field("Uncertainty floor").onChange(2); await wait(); p.field("Core cell").onChange(25); await wait(); p.field("Model depth").onChange(400); await wait();
  p.step().action.onClick(); await until(() => started.length === 1, "the run");
  const r = started[0], under = r.topo.filter(([x, y]) => x > 500050 && x < 500350 && y > 6200050 && y < 6200350);
  assert.ok(r.stations.every((s) => s[2] === 802)); assert.ok(under.length > 80); assert.ok(under.every((t) => Math.abs(t[2] - 800) < 1e-6), "ground 2 m under the sensor");
  height(p).onChange(5); await wait(); assert.ok(ground(p), "another height: that ground goes, to be made again");
});

test("gravity asks for nothing: a station may sit on its ground", async () => {
  const p = await pane(800);
  await p.choose("grav.csv"); mode(p, 0); await wait(); assert.ok(!height(p));
  ground(p).props.onClick(); await wait(); assert.ok(!ground(p), "the ground is made, as before");
});

test("with a terrain under the survey the sensor mode asks for nothing more", async () => {
  const p = await pane(802);
  p.v.s.addTerrain({ name: "flat", bbox: [499000, 6199000, 501500, 6201500], gridW: 2, gridH: 2, elevations: [800, 800, 800, 800] });
  await p.choose("mag.csv"); mode(p, 0); await wait();
  assert.ok(!height(p));
});
