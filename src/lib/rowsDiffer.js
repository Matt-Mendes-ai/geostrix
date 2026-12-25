// TASKS.csv #5766 — what a tool that adds up blocks says, and stops at, when a block model lists a block twice with different values: no value is picked by the order
// of the rows (lib/repeatedBlocks.js). Asked of every model the tool reads -> the sentence, naming the model and the block, or null
import { t as tr } from "./i18n.js";
import { blocksOnce, blockAt } from "./repeatedBlocks.js";

export function rowsDiffer(...models) {
  for (const m of models) {
    const r = blocksOnce(m?.cells);
    if (!r.differ) continue;
    const problem = tr("{name}: {why}", { name: m.name, why: tr("{n} block(s) listed twice with different values (first at {p}).", { n: r.differ.toLocaleString(), p: blockAt(r.at) }) });
    return problem;
  }
  return null;
}
