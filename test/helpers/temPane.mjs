// The TEM line data pane over the real store (TASKS.csv #5897). Made-up stations.
import React from "react";
import { buildStore, mount, wait, until } from "./twoTabStore.mjs";

const B = await buildStore(`export { default as Tem } from "./src/components/TemPane.jsx";`);
export { wait, until };
const events = new EventTarget(); // a tab asks for its card through a window event
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
export const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
export async function temPane({ project = {}, projectIsEmpty = false, on = {} } = {}) { // on: the pane's callbacks a test listens to
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  v.put(() => React.createElement(B.Tem, { setLayers() {}, updateGeophysSurvey() {}, addRaster() {}, addBoundary() {}, rasters: [], project, setEpsg() {}, projectIsEmpty, onClose() {}, ...on }));
  const file = () => v.root.findAll((n) => n.type === "input" && n.props.type === "file")[0];
  await until(file, "the pane"); await wait();
  const card = (k) => v.root.findAll((n) => n.props?.["data-step-body"] === k)[0];
  const open = (k) => !card(k).findAll((n) => n.props?.className === "cp-body")[0].props.hidden;
  const choose = async (name, text) => { file().props.onChange({ target: { files: [{ name, text: async () => text }], value: name } }); await wait(150); };
  const times = () => v.root.findAll((n) => n.type === "input" && n.props["aria-label"] === "Gate times in milliseconds")[0];
  const type = async (text) => { times().props.onChange({ target: { value: text } }); await wait(); };
  const button = (text) => v.root.findAll((n) => n.type === "button" && words(n) === text)[0];
  const head = (k) => card(k).findAll((n) => n.type === "button" && /cp-head/.test(n.props.className))[0];
  const said = () => v.root.findAll((n) => typeof n.type === "string" && /^(status|alert)$/.test(n.props.role || "")).map(words).join(" ");
  return { v, open, choose, type, button, head, said, card };
}
