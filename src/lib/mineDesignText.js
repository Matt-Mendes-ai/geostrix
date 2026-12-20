// TASKS.csv #5288 — one sentence three Mine Design panes said in the same words (the pit shell, the pit design, the nested pits): collars that look like underground drill
// positions give no ground surface, so no pit is cut. One string, so its words are counted once.
import { t as tr } from "./i18n.js";

export const undergroundCollarsText = (r) => tr("The collars look like underground drill positions ({upward} hole(s) drilled upward, {stacked} pair(s) of collars stacked over each other): no ground surface is known, so no pit is cut from them. Load a terrain (Maps > Terrain) for the real surface.", { upward: r.underground?.upward ?? 0, stacked: r.underground?.stacked ?? 0 });
