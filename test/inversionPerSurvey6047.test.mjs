// #6047 (Matt's yes, 2026-12-29): the area to invert and "Leave out of this run" belong to one survey, as its heights and field do (#6040): the corners typed
// for one survey cut the next, and the tick for a second survey took the first one's away. Made-up surveys; what the engine gets is what is on screen.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, started, words } from "./helpers/inversionPane.mjs";

const put = async (p, l, v, step = "data") => { const f = p.field(l, step); assert.ok(f, l); f.onChange(v); await wait(250); };
const tick = (p, re, step = "data") => p.v.root.findAll((n) => n.type === "input" && n.props.type === "checkbox" && re.test(words(n.parent)))[0]?.props;
const run = async (p) => { const n = started.length; if (!tick(p, /^\s*Measured total field|These values are/).checked) { tick(p, /^\s*Measured total field|These values are/).onChange({ target: { checked: true } }); await wait(); }
  p.step().action.onClick(); await until(() => started.length > n, "the run"); return started.at(-1); };
async function open(spikes = {}) {
  const p = await pane(); p.v.s.setEpsg(26909); await wait(); p.v.s.addTerrain({ name: "flat", bbox: [499000, 6199000, 501500, 6201500], gridW: 2, gridH: 2, elevations: [800, 800, 800, 800] });
  const at = (src, top) => p.v.s.layers.geophys_pts.filter((r) => r._src === "mag.csv").map((r, i) => ({ ...r, value: r.value * top + (spikes[src] === i ? 900 : 0), _src: src }));
  p.v.s.setLayers((l) => ({ ...l, geophys_pts: [...at("mag.csv", 1), ...at("mag2.csv", 0.7), ...l.geophys_pts.filter((r) => r._src === "grav.csv")] })); p.v.s.updateGeophysSurvey("mag2.csv", { method: "mag" }); await wait(300); return p;
}
const ready = async (p, name) => { await p.choose(name); if (name !== "grav.csv") for (const [l, v] of [["Strength (nT)", 57000], ["Inclination (°)", 75], ["Declination (° true)", 19]]) await put(p, l, v, "field");
  await put(p, "Station heights", "ground"); await put(p, "Height above ground", 2); await put(p, "Core cell", 25, "fit"); await put(p, "Model depth", 400, "fit"); await put(p, "Uncertainty floor", name === "grav.csv" ? 0.02 : 2, "fit"); };
const CORNERS = ["East from", "East to", "North from", "North to"], area = (p) => [p.field("Area", "data").value, ...CORNERS.map((l) => p.field(l, "data")?.value ?? null)];

test("#6047 the area to invert is each survey's own, and only its stations go to the engine", async () => {
  const p = await open(), box = [500100, 500300, 6200050, 6200250], whole = ["all", null, null, null, null];
  await ready(p, "mag.csv"); assert.deepEqual(area(p), whole); await put(p, "Area", "typed"); for (const [i, v] of box.entries()) await put(p, CORNERS[i], v);
  const own = ["typed", ...box.map(String)]; assert.deepEqual(area(p), own);
  const cut = await run(p); assert.equal(cut.stations.length, 25); assert.ok(cut.stations.every(([x, y]) => x >= box[0] && x <= box[1] && y >= box[2] && y <= box[3]));
  await ready(p, "grav.csv"); assert.deepEqual(area(p), whole, "a survey not used yet is taken whole"); assert.equal((await run(p)).stations.length, 81);
  await p.choose("mag2.csv"); assert.deepEqual(area(p), whole); await put(p, "Area", "typed"); assert.deepEqual(area(p), ["typed", "", "", "", ""], "no corners of another survey");
  await p.choose("mag.csv"); assert.deepEqual(area(p), own); assert.equal((await run(p)).stations.length, 25);
});

test("#6047 the stations left out are remembered for each survey, and are not sent", async () => {
  const p = await open({ "mag.csv": 10, "mag2.csv": 70 }), LEAVE = /Leave out of this run/, spike = (r) => r.observed.filter((v) => v > 500).length;
  await ready(p, "mag.csv"); await until(() => tick(p, LEAVE), "the bad station named"); assert.equal(tick(p, LEAVE).checked, false); tick(p, LEAVE).onChange({ target: { checked: true } }); await wait(300);
  let sent = await run(p); assert.deepEqual([sent.stations.length, spike(sent)], [80, 0]);
  await ready(p, "mag2.csv"); await until(() => tick(p, LEAVE), "the second one's"); assert.equal(tick(p, LEAVE).checked, false, "not ticked for it"); sent = await run(p); assert.deepEqual([sent.stations.length, spike(sent)], [81, 1]);
  tick(p, LEAVE).onChange({ target: { checked: true } }); await wait(300); assert.equal((await run(p)).stations.length, 80);
  await p.choose("mag.csv"); await until(() => tick(p, LEAVE), "the first again"); assert.equal(tick(p, LEAVE).checked, true, "still ticked"); sent = await run(p); assert.deepEqual([sent.stations.length, spike(sent)], [80, 0]);
});
