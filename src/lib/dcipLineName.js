// Loaded with the DC/IP pane only (dcipBind.js is in the startup bundle).
import { sameReadings, sameData } from "./dcipBind.js";

// TASKS.csv #5323 — the name an imported line is saved under. A second grid with the same line names replaced the first one's readings and inversion in
// silence: the same data is a re-import and keeps the name; other data goes beside it as "name (2)". `data`: { readings, rho, ip, err?, section? }.
export function lineNameFor(lines, name, data) {
  const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( \\(\\d+\\))?$`), family = (lines || []).filter((l) => re.test(l.name));
  // other errors, or another imported section, would drop the section a line holds (mergeSavedLine): not the same line then
  const same = (l) => sameReadings(l, data) && (!l.section || (data.section ? JSON.stringify(l.section.result) === JSON.stringify(data.section.result) : sameData(l, data, "err")));
  const hit = family.find(same);
  if (hit) return hit.name;
  if (!family.some((l) => l.name === name)) return name;
  let n = 2;
  while (family.some((l) => l.name === `${name} (${n})`)) n++;
  return `${name} (${n})`;
}
