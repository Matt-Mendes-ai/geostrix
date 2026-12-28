// TASKS.csv #5947 — the survey panes, the grid run and the EM list moved out of GeophysicsModule.jsx into src/modules/geophysics/. A source pin on the Geophysics tab reads this: the module,
// then those files, with LF line ends, so that a pin finds the code where it now lives.
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../../src/modules/", import.meta.url), lf = (rel) => readFileSync(new URL(rel, dir), "utf8").replace(/\r\n/g, "\n");
export const geophysicsFiles = () => readdirSync(new URL("geophysics/", dir)).filter((f) => /\.jsx?$/.test(f)).sort();
export const geophysicsSource = () => [lf("GeophysicsModule.jsx"), ...geophysicsFiles().map((f) => lf(`geophysics/${f}`))].join("\n");
