// TASKS.csv #5796 — a sample project saved by v0.2.43 or before kept no data credit, so its sheets named no source. A file from those versions has no
// `savedBy` stamp (#5763, from v0.2.44). On opening one, a project whose every hole is a bundled sample's (id and place) gets that sample's credit,
// and each of its pages prints it. Only samples v0.2.43 gave no credit: nothing a person typed or cleared is ever replaced. In the saveLazy chunk.
import { loadSampleFiles } from "./desktop.js";
import { SAMPLE_CREDITS } from "./sampleCreditLines.js";
import { withCreditPages } from "./creditLine.js";
import { refitStarter } from "./layoutCredits.js";

// sample (its folder under sample_data) -> the CRS it loads in; null: a local grid
export const UNCREDITED_SAMPLES = {
  wa_gold: 28351, wa_uranium: 28351, wa_iron: 28350, wa_zinc_copper: 28350, wa_lead_zinc: 28352, qld_century: 7854, geomet: null,
  gsq_cloncurry: 28354, gsq_carbo_creek: 28354, gsq_altia_south: 28354, gsq_black_mountain: 20255, gsq_edinburgh_park: 28355,
};

// collars.csv -> Map(hole id -> [x, y]). The bundled tables' first columns are plain numbers and ids, never quoted
function collarPlaces(text) {
  const [head, ...lines] = text.split(/\r?\n/);
  const cols = head.split(","), at = (n) => cols.indexOf(n), id = at("hole_id"), x = at("x"), y = at("y");
  return new Map(lines.filter(Boolean).map((l) => { const c = l.split(","); return [c[id], [Number(c[x]), Number(c[y])]]; }));
}
const isSampleHoles = (collars, places) => collars.every((c) => { const p = places.get(String(c.hole_id)); return p && Math.abs(Number(c.x) - p[0]) < 1 && Math.abs(Number(c.y) - p[1]) < 1; });

async function sampleOf(collars, project, readText) {
  for (const [key, epsg] of Object.entries(UNCREDITED_SAMPLES)) {
    if (epsg ? Number(project.epsg) !== epsg : project.crsSet !== false) continue; // another CRS: not read at all
    try { if (isSampleHoles(collars, collarPlaces(await readText(key)))) return key; } catch { /* a sample that cannot be read is not matched */ }
  }
  return null;
}

const filled = new WeakMap(); // the data as filled -> the credit given to it, for the open's notes
export const creditFilled = (data) => filled.get(data) || null;

// data: an opened file's payload, tables as rows -> the same object, or a copy with the credit on the project and its pages
export async function oldSampleCredit(data, readText = async (key) => (await loadSampleFiles(key, ["collars.csv"]))[0].text()) {
  const collars = data?.collars;
  if (data?.savedBy || data?.project?.dataCredit || !Array.isArray(collars) || !collars.length) return data;
  const key = await sampleOf(collars, data.project || {}, readText);
  if (!key) return data;
  const credit = SAMPLE_CREDITS[key];
  // the starter's scale bar and credit still where a credit-less page put them make room for the lines (as Layout does when a credit arrives)
  const layoutPages = data.layoutPages && withCreditPages(data.layoutPages, credit).map((pg) => ({ ...pg, elements: refitStarter(pg.elements, pg.format, pg.format, credit, "") }));
  const out = { ...data, project: { ...data.project, dataCredit: credit }, ...(layoutPages ? { layoutPages } : {}) };
  filled.set(out, credit);
  return out;
}
