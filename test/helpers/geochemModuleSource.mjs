// The Geochem module's source as the tests that pin its wiring read it: GeochemModule.jsx and the parts moved out of it (TASKS.csv #5949: the calculated element card).
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
export const geochemModuleSource = () => read("modules/GeochemModule.jsx") + "\n" + read("components/GeochemCalcElement.jsx");
