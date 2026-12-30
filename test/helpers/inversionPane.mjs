// The magnetic / gravity inversion pane over the real store, with a stand-in engine (TASKS.csv #5599, #5603). Made-up surveys.
import React from "react";
import { buildStore, mount, wait, until } from "./twoTabStore.mjs";

// what /health and /plan answer
const reply = { ok: true, reasons: [], nCells: 1000, meshShape: [10, 10, 10], nData: 81, nActiveEst: 500, sensitivityBytes: 1e6, peakRamEstimateBytes: 2e6, ramCapBytes: 4e9, buildSecondsEstimate: 1, capabilities: { potentialFields: { available: true, simpeg: "0" } } };
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => reply, text: async () => JSON.stringify(reply) }); // the engine is there, and its estimate says yes
export const started = [], ends = []; // ends: a run's onDone, to finish it by hand
globalThis.__start = (request, o) => { started.push(request); ends.push(o?.onDone); };
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__start(request, o); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
} };
const B = await buildStore([`export { default as Inversion } from "./src/components/InversionPanel.jsx";`, `export { keptIn, scopeOf } from "./src/lib/keptState.js"; export { surveyChecksKey } from "./src/lib/surveyChecksClient.js";`].join("\n"), { plugins: [fake] });

// a 9 x 9 grid over a body: mag 90 nT, gravity 0.95 mGal at the top
const survey = (src, top, z) => Array.from({ length: 81 }, (_, i) => {
  const x = 500000 + (i % 9) * 50, y = 6200000 + Math.floor(i / 9) * 50, r2 = (x - 500200) ** 2 + (y - 6200200) ** 2;
  return { x, y, z, value: top / (1 + r2 / 22500) ** 1.5, _src: src };
});
export const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
export async function pane(z = 800) {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  v.s.setLayers((l) => ({ ...l, geophys_pts: [...survey("mag.csv", 90, z), ...survey("grav.csv", 0.95, z)] }));
  v.s.updateGeophysSurvey("mag.csv", { method: "mag" }); v.s.updateGeophysSurvey("grav.csv", { method: "grav" });
  await wait();
  const kept = B.keptIn(B.scopeOf(v.s.getProjectToken()));
  v.put(() => React.createElement(B.Inversion, { numInput: {}, inPane: true }));
  // TASKS.csv #5708 — wait for the pane itself (a fixed time alone failed on a busy computer), then let it settle
  const picker = () => v.root.findAll((n) => n.type === "select" && n.findAll((o) => o.type === "option" && o.props.value === "grav.csv").length)[0];
  await until(picker, "the pane's survey list"); await wait(200);
  const step = () => v.root.findAll((n) => Array.isArray(n.props?.steps) && n.props.action)[0].props;
  const body = (key) => step().steps.find((s) => s.key === key).body;
  // the elements of a step's body, also while that step is folded
  const all = (el, out = []) => { if (Array.isArray(el)) el.forEach((e) => all(e, out)); else if (el?.props) { out.push(el); all(el.props.children, out); } return out; };
  const field = (label, key = "fit") => { const bare = (s) => String(s || "").replace(/ \([^()]*\)$/, ""), at = (e) => e.props["aria-label"] || e.props.label; return all(body(key)).find((e) => e.props.onChange && "value" in e.props && (at(e) === label || bare(at(e)) === label))?.props; }; // a box: UnitBox, StepBox or PickBox
  const choose = async (s) => { kept.set("inversion.survey", s); picker().props.onChange({ target: { value: s } }); await until(() => picker()?.props.value === s, `the pane on ${s}`); await wait(250); };
  const button = (key, re) => all(body(key)).find((e) => e.type === "button" && re.test(words(e.props.children)));
  const said = () => v.root.findAll((n) => typeof n.type === "string" && /^(status|alert)$/.test(n.props.role || "")).map(words).join(" ");
  // a finished run's record, put where the pane keeps it: with its survey's readings and method (TASKS.csv #6040)
  const keepResult = (survey, r) => kept.set(`inversion.lastResult|${B.surveyChecksKey("", v.s.layers.geophys_pts.filter((x) => x._src === survey))}|${r.result.method}`, r);
  return { v, step, field, keepResult, choose, all, body, button, said, kept };
}

