// TASKS.csv #1995 — FGDC lithology patterns (FGDC-STD-013-2006, series 600 and 700; public domain, repackaged CC0 by
// davenquinn/geologic-patterns) over the lithology colours of a strip log, so a printed log reads like every other one, and in black
// and white. The chart's patterns ship as SVG tiles in public/patterns/fgdc and are fetched only when a log draws them (29 until
// TASKS.csv #4320, the whole 600 / 700 series since; a user can also make their own: see the recipes below).
//
// Which pattern a logged code gets, first match wins:
//   1. a pattern the user chose for the code (legendOverride.litho[code].pattern; "" = none),
//   2. the code itself against common abbreviations (LMST, SST, DACT, BSL ...),
//   3. the code's display name (the code dictionary's or the legend's label, e.g. "Meta-siltstone"),
//   4. the code's most frequent logged description ("mg qtz monz wt perv hem alt" -> a granitoid), by keywords.
// Codes that mean overburden, casing, a fault zone or no recovery get none: a pattern would claim a rock that is not there.
// Unmatched codes keep their plain colour. The assignments are GeoStrix's convention over the FGDC chart, not a standard of
// their own; the window shows each code's pattern and lets it be changed.

import { labLightness } from "./colorRamp.js";

export const FGDC_PATTERNS = {
  601: "Gravel or conglomerate", 605: "Breccia", 607: "Sand or sandstone", 616: "Silt or siltstone", 620: "Clay, shale or mudstone",
  624: "Carbonaceous shale", 627: "Limestone", 642: "Dolostone", 649: "Bedded chert", 654: "Subgraywacke", 658: "Coal",
  667: "Gypsum", 668: "Salt", 681: "Till or diamicton", 702: "Quartzite", 703: "Slate", 705: "Schist", 708: "Gneiss",
  710: "Soapstone, talc or serpentinite", 711: "Tuffaceous rock", 715: "Volcanic breccia or agglomerate", 717: "Basaltic flows",
  719: "Granite", 720: "Banded igneous rock", 721: "Igneous rock", 723: "Igneous rock (ultramafic)", 729: "Porphyritic rock",
  732: "Quartz", 733: "Ore",
  // TASKS.csv #4320 — the rest of the chart's 600 / 700 series (a user: "limited rock symbols and hatches"); names from the FGDC chart, shortened
  602: "Gravel or conglomerate (2nd option)", 603: "Crossbedded gravel or conglomerate", 606: "Breccia (2nd option)", 608: "Bedded sandstone",
  609: "Crossbedded sandstone", 610: "Crossbedded sandstone (2nd option)", 611: "Ripple-bedded sandstone", 612: "Shaly sandstone",
  613: "Calcareous sandstone", 614: "Dolomitic sandstone", 617: "Calcareous siltstone", 618: "Dolomitic siltstone", 619: "Sandy or silty shale",
  621: "Cherty shale", 622: "Dolomitic shale", 623: "Calcareous shale or marl", 625: "Oil shale", 626: "Chalk", 628: "Clastic limestone",
  629: "Fossiliferous clastic limestone", 630: "Nodular limestone", 631: "Limestone with dolomite fillings", 632: "Crossbedded limestone",
  633: "Cherty crossbedded limestone", 634: "Cherty sandy crossbedded limestone", 635: "Oolitic limestone", 636: "Sandy limestone",
  637: "Silty limestone", 638: "Shaly limestone", 639: "Cherty limestone", 640: "Cherty limestone (2nd option)", 641: "Dolomitic limestone",
  643: "Crossbedded dolostone", 644: "Oolitic dolostone", 645: "Sandy dolostone", 646: "Silty dolostone", 647: "Shaly dolostone",
  648: "Cherty dolostone", 650: "Bedded chert (2nd option)", 651: "Fossiliferous bedded chert", 652: "Fossiliferous rock", 653: "Diatomaceous rock",
  655: "Crossbedded subgraywacke", 656: "Ripple-bedded subgraywacke", 657: "Peat", 659: "Impure coal", 660: "Underclay", 661: "Flint clay",
  662: "Bentonite", 663: "Glauconite", 664: "Limonite", 665: "Siderite", 666: "Phosphatic-nodular rock", 669: "Sandstone and siltstone",
  670: "Sandstone and shale", 671: "Ripple-bedded sandstone and shale", 672: "Shale and silty limestone", 673: "Shale and limestone",
  674: "Shale and limestone (2nd option)", 675: "Calcareous shale and limestone", 676: "Silty limestone and shale", 677: "Limestone and shale",
  678: "Limestone and shale (2nd option)", 679: "Limestone and shale (limestone dominant)", 680: "Limestone and calcareous shale",
  682: "Till or diamicton (2nd option)", 683: "Till or diamicton (3rd option)", 684: "Loess", 685: "Loess (2nd option)", 686: "Loess (3rd option)",
  701: "Metamorphic rock", 704: "Schistose or gneissoid granite", 706: "Contorted schist", 707: "Schist and gneiss", 709: "Contorted gneiss",
  712: "Crystal tuff", 713: "Devitrified tuff", 714: "Volcanic breccia and tuff", 716: "Zeolitic rock", 722: "Igneous rock (2nd option)",
  724: "Igneous rock (4th option)", 725: "Igneous rock (5th option)", 726: "Igneous rock (6th option)", 727: "Igneous rock (7th option)",
  728: "Igneous rock (8th option)", 730: "Porphyritic rock (2nd option)", 731: "Vitrophyre",
};
// TASKS.csv #4320 — the picker's groups (a code in one group; 718 is missing upstream)
export const PATTERN_GROUPS = [
  ["Sedimentary", (c) => c >= 601 && c <= 680],
  ["Metamorphic", (c) => c >= 701 && c <= 710],
  ["Igneous", (c) => c === 719 || (c >= 721 && c <= 730)],
  ["Volcanic", (c) => (c >= 711 && c <= 717) || c === 720 || c === 731],
  ["Other", () => true], // till, loess, quartz, ore
];
export const groupOfPattern = (c) => PATTERN_GROUPS.find(([, f]) => f(Number(c)))[0];

// no pattern: not a rock, or not one rock
const NONE = /^(ob|obn|ovb|ovbd|overburden|cas|casing|nr|nrcv|norec|no recovery|flt|fault|fz|void|lost|cavity|gouge|ut|utg)$/i;
const NONE_TEXT = /\b(overburden|casing|no recovery|lost core|void|fault zone|fault gouge)\b/i;
// 2. abbreviations, the whole code
const CODES = [
  [733, ["ms", "msulf", "msul", "sms", "msx", "ore"]], [732, ["qv", "qtzv", "qzv", "vein", "qtz"]],
  [627, ["lst", "lmst", "ls", "lime", "marb"]], [642, ["dol", "dlst", "dolo", "dolst"]], [607, ["sst", "ss", "sndst", "sdst", "sand"]],
  [616, ["slst", "silt", "slt", "sltst"]], [620, ["sh", "shale", "mdst", "arg", "argl", "clst", "mud"]], [601, ["cgl", "cong", "congl"]],
  [605, ["bx", "brx", "brec", "silbx"]], [649, ["cht", "chert"]], [658, ["coal"]], [681, ["till", "dmct"]], [702, ["qtzt", "qzt"]],
  [703, ["sl", "slate", "phyl"]], [705, ["sch", "schist"]], [708, ["gn", "gns", "gneiss"]], [711, ["tf", "tuff", "vcl", "vclst"]],
  [717, ["bas", "bsl", "bslt", "basalt", "and", "ands", "ande", "andes"]], [720, ["dac", "dact", "rhy", "rhyo", "rhyl"]],
  [719, ["gr", "grt", "gran", "gdio", "grd", "monz", "qmz", "fint", "syen", "ton"]], [721, ["gab", "gbr", "dio", "dior", "diab", "mint", "dyk", "dyke"]],
  [729, ["porph", "qfp", "fp", "pph"]], [723, ["um", "pdt", "per", "dun"]], [710, ["serp", "talc"]],
];
const CODE_MAP = new Map(CODES.flatMap(([p, cs]) => cs.map((c) => [c, p])));
// TASKS.csv #4320 — more codes, read last: only when neither the code above nor the name or description gave a pattern, so a code
// that had one keeps it (META named 'Meta-siltstone' stays siltstone)
const LATE_CODES = [
  [701, ["hfs", "hfls", "hornf", "hornfels", "skn", "skarn", "amph", "amphib", "csil", "calcsil", "meta"]], [721, ["lamp", "lmp", "gbro", "intr"]],
  [723, ["kimb", "pyx", "pyxn"]], [720, ["trach", "trac"]], [711, ["lap", "lapt", "lapil"]], [715, ["agg", "aggl", "vbx"]],
  [649, ["jasp", "jasper"]], [664, ["gos", "gossan"]], [665, ["sid"]], [657, ["peat"]], [662, ["bent"]], [626, ["chk", "chalk"]],
  [623, ["marl"]], [684, ["loess"]], [731, ["vit", "vitro"]], [654, ["gwke", "grwk", "wacke"]], [607, ["ark", "arkose"]],
];
const LATE_MAP = new Map(LATE_CODES.flatMap(([p, cs]) => cs.map((c) => [c, p])));
// 3-4. keywords in a name or a description, most specific first
const RULES = [
  [733, /massive sul(ph|f)ide|semi-?massive|\bmsulf/i],
  [732, /quartz vein|qtz vein|vein quartz|white (massive )?quartz/i],
  [715, /(volcanic|andesit\w*|and\.|basalt\w*|dacit\w*|rhyolit\w*|polymictic\s+and\.?)\s*breccia|agglomerate|hyaloclast/i],
  [711, /tuff|lapilli|volcaniclastic|volc\w*\.?\s*clast|\bv-clast|pyroclastic|epiclastic/i], // "Fg And V-clast", "Andesitic Volc Clast" (Woodjam)
  [729, /porphyr|\bporph\b|phyric|\bqfp\b/i],
  [710, /serpentin|\btalc\b|soapstone/i],
  [723, /peridotite|dunite|pyroxenite|ultramafic|komatiite/i],
  [719, /granit|granodiorit|\bgdio\b|monzonit|\bmonz\b|syenit|tonalit|aplit|apilit|pegmatit|felsic intrusive/i],
  [721, /gabbro|\bgab\b|diorit|diabase|dolerite|norite|mafic intrusive|\bdyke?\b/i],
  [717, /basalt|andesit|\band\.|mafic volcanic|mafic flow|pillow/i],
  [720, /rhyolit|dacit|felsic volcanic|obsidian/i],
  [708, /gneiss|migmatit/i], [705, /schist/i], [703, /phyllit|\bslate\b/i], [702, /quartzite/i],
  [605, /breccia|\bbx\b/i],
  [601, /conglomerat|\bgravel\b|\bcgl\b/i],
  [654, /gr[ae]ywacke|\bwacke\b/i],
  [624, /graphitic|carbonaceous|black shale/i],
  [616, /siltstone|\bslst\b|\bsilt\b/i],
  [607, /sandstone|\bsst\b|\bsand\b|arenite|arkose/i],
  [620, /shale|mudstone|claystone|argillite|\bclay\b|pelite/i],
  [642, /dolostone|dolomite/i],
  [627, /limestone|\blst\b|calcarenite|\bmarble\b/i],
  [649, /chert/i], [658, /\bcoal\b|lignite/i], [667, /gypsum|anhydrite/i], [668, /halite|\bsalt\b/i], [681, /\btill\b|diamict/i],
];
// TASKS.csv #4320 — more rocks, read after RULES on both the name and the description, so a code one of RULES read keeps its pattern
const LATE_RULES = [
  [649, /jasper/i], [731, /vitrophyr|perlit|pitchstone/i], [716, /zeolit/i], [723, /kimberlit|lamproit/i],
  [720, /trachyt|latit|phonolit/i], [721, /lamprophyr/i], // not 'intrusive': #2215 leaves 'Intermediate intrusive, dyke-like' unpatterned
  [701, /hornfels|skarn|calc-?silicate|amphibolit|metamorphic|metasediment|metavolcanic|granulite|eclogite/i],
  [657, /\bpeat\b/i], [662, /bentonit/i], [663, /glauconit/i], [664, /limonit|gossan/i], [665, /siderit/i], [666, /phosphat|phosphorit/i],
  [653, /diatom/i], [626, /\bchalk\b/i], [623, /\bmarl\b/i], [668, /evaporit/i], [684, /\bloess\b/i], [652, /fossiliferous|coquina/i],
];
const byText = (text, rules = RULES) => { const s = String(text || ""); if (!s.trim() || NONE_TEXT.test(s)) return null; const r = rules.find(([, re]) => re.test(s)); return r ? r[0] : null; };

// -> FGDC code (number) or null. name / description: the unit's display name and its most frequent logged description
export function patternForUnit(code, name = "", description = "") {
  const c = String(code ?? "").trim();
  if (!c || NONE.test(c)) return null;
  const k = c.toLowerCase();
  if (CODE_MAP.has(k)) return CODE_MAP.get(k);
  const n = String(name || "").replace(new RegExp(`^${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[—-]\\s*`), ""); // "S5 — Meta-siltstone" -> "Meta-siltstone"
  if (NONE_TEXT.test(n)) return null;
  const lead = leadOf(description);
  return byText(n) ?? byText(lead) ?? byText(n, LATE_RULES) ?? byText(lead, LATE_RULES) ?? LATE_MAP.get(k) ?? null;
}
// TASKS.csv #2215 (review #2174, WA lode gold) — a code's most frequent logged description was searched whole, so a passing word picked the
// pattern: 'Schist with minor quartz veining' gave 732 Quartz, '…dyke-like' 721 Igneous rock, printed on the log as if logged. Only the
// description's lead (its rock name: up to the first comma, colon, bracket, sentence end or 'with / minor / cut by …' — not 'and', a log's andesite — six words at
// most) is read; the unit's own name is still read whole.
export function leadOf(description) {
  const s = String(description || "").trim();
  if (!s) return "";
  const head = s.split(/\.\s+(?=[A-Z])/)[0].split(/[,;:(]|\s(?:with|minor|trace|cut by|containing|crosscut by|overprinted by|after|w\/)\s/i)[0];
  return head.trim().split(/\s+/).slice(0, 6).join(" ");
}

// rows (litho intervals: { value, description? }), nameOf(code), override ({ code: { pattern } }) -> { code: FGDC code | null }
export function lithoPatternMap(rows, nameOf = (v) => v, override = null) {
  const desc = new Map();
  for (const r of rows || []) {
    if (!r?.description) continue;
    const m = desc.get(r.value) || new Map();
    m.set(r.description, (m.get(r.description) || 0) + 1);
    desc.set(r.value, m);
  }
  const out = {};
  for (const v of new Set((rows || []).map((r) => r.value))) {
    const o = override?.[v]?.pattern;
    if (o !== undefined && o !== null) { out[v] = o === "" ? null : typeof o === "object" ? registerCustom(o) : Number(o); continue; } // an object: the user's own pattern (#4320)
    const d = desc.get(v);
    const top = d ? [...d.entries()].sort((a, b) => b[1] - a[1])[0][0] : "";
    out[v] = patternForUnit(v, nameOf(v), top);
  }
  return out;
}

// The tiles' inner shapes, defensively reduced to plain shapes (the shipped files are vetted; this keeps it so if one is replaced).
const SHAPES = /^(g|line|path|polyline|polygon|circle|rect|ellipse)$/i;
export function sanitizeTile(svgText) {
  const vb = String(svgText).match(/viewBox="([-\d.\s]+)"/);
  const body = String(svgText).replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
    .replace(/<(script|style|foreignObject)\b[\s\S]*?<\/\1\s*>/gi, ""); // their content too, not only the tags
  const clean = body.replace(/<\/?([a-zA-Z]+)([^>]*)>/g, (m, tag, attrs) => {
    if (!SHAPES.test(tag)) return "";
    if (m.startsWith("</")) return `</${tag}>`;
    const keep = [...attrs.matchAll(/\s([a-zA-Z0-9:-]+)="([^"]*)"/g)].filter(([, a, v]) => /^(x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|d|points|style|transform)$/.test(a) && !/url\(|javascript:|expression/i.test(v));
    return `<${tag}${keep.map(([, a, v]) => ` ${a}="${v}"`).join("")}${m.endsWith("/>") ? "/>" : ">"}`;
  }).replace(/>[^<]+</g, "><").replace(/^[^<]+|(?<=>)[^<>]+$/g, ""); // no loose text between shapes, nor before the first or after the last (#4320)
  return vb ? { viewBox: vb[1].trim().split(/\s+/).map(Number), inner: clean } : null;
}

const cache = new Map(); // code -> Promise<tile | null>
const fetchText = (url) => fetch(url).then((r) => (r.ok ? r.text() : null));
// codes -> { code: { viewBox, inner } } for the ones that load; fetcher is injectable for tests. A "u…" code is a user's pattern (#4320), built
// from its registered recipe (over an FGDC tile when it has one as its base).
export async function loadPatternTiles(codes, fetcher = fetchText) {
  const out = {};
  await Promise.all([...new Set(codes.filter((c) => c != null))].map(async (c) => {
    if (isCustomKey(c)) {
      const spec = registry.get(c);
      if (!spec) return;
      if (!cache.has(c)) cache.set(c, (spec.base === "fgdc" ? loadPatternTiles([spec.fgdc], fetcher).then((t) => t[spec.fgdc] || null) : Promise.resolve(null)).then((b) => customTile(spec, b)).catch(() => null));
    } else if (!cache.has(c)) cache.set(c, fetcher(`patterns/fgdc/${c}.svg`).then((t) => (t ? sanitizeTile(t) : null)).catch(() => null));
    const t = await cache.get(c);
    if (t) out[c] = t;
  }));
  return out;
}
// every shipped FGDC code, in chart order (the picker's list)
export const ALL_FGDC = Object.keys(FGDC_PATTERNS).map(Number).sort((a, b) => a - b);

// ---- TASKS.csv #4320 — the user's own patterns ("if is it possible anyone can modify the symbol accordingly")
// A recipe, saved in the project's legend as legendOverride.litho[code].pattern (an object; a number is an FGDC pattern, "" none):
//   { base: "fgdc" | "hatch" | "svg" | "plain", fgdc, line, bg, scale, angle, spacing, style: "solid" | "dash" | "none", cross, dots, svg: { viewBox, inner } }
//   line: the lines' colour (null: black, white over a dark colour, as FGDC); bg: a background over the code's colour (null: the code's colour).
// Its key is "u" + a hash of the cleaned recipe: the same recipe on two codes is one <pattern>, and a changed recipe is a new one (no stale tile).
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export const CUSTOM_TILE_MAX = 300000; // characters of an imported tile's shapes
export function cleanCustom(spec) {
  if (!spec || typeof spec !== "object") return null;
  const base = ["fgdc", "hatch", "svg", "plain"].includes(spec.base) ? spec.base : null;
  if (!base) return null;
  const out = { base, line: HEX.test(spec.line) ? spec.line.toLowerCase() : null, bg: HEX.test(spec.bg) ? spec.bg.toLowerCase() : null, scale: clamp(spec.scale, 0.25, 4, 1) };
  if (base === "fgdc") { const c = Number(spec.fgdc); if (!FGDC_PATTERNS[c]) return null; out.fgdc = c; }
  if (base === "hatch") {
    Object.assign(out, { angle: clamp(spec.angle, -180, 180, 45), spacing: clamp(spec.spacing, 2, 40, 8), style: ["solid", "dash", "none"].includes(spec.style) ? spec.style : "solid", cross: !!spec.cross, dots: !!spec.dots });
    if (out.style === "none" && !out.dots) return null; // nothing to draw
  }
  if (base === "svg") {
    const t = spec.svg && Array.isArray(spec.svg.viewBox) && typeof spec.svg.inner === "string" && spec.svg.inner.length <= CUSTOM_TILE_MAX
      ? sanitizeTile(`<svg viewBox="${spec.svg.viewBox.map(Number).join(" ")}">${spec.svg.inner}</svg>`) : null; // a project file is not trusted: cleaned again
    if (!t || t.viewBox.length !== 4 || !t.viewBox.every(Number.isFinite) || !(t.viewBox[2] > 0) || !(t.viewBox[3] > 0)) return null;
    out.svg = t;
  }
  if (base === "plain" && !out.bg) return null; // plain over the code's own colour is no pattern
  return out;
}
const hash = (s) => { let a = 0x811c9dc5, b = 0x01000193 ^ s.length; for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); a = Math.imul(a ^ ch, 0x01000193); b = Math.imul(b ^ ch, 0x5bd1e995) ^ (b >>> 13); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
export const isCustomKey = (c) => typeof c === "string" && /^u[0-9a-z]+$/.test(c);
const registry = new Map(); // key -> cleaned recipe
// -> its key (registered for loadPatternTiles / patternFill), or null when the recipe draws nothing
export function registerCustom(spec) {
  const s = cleanCustom(spec);
  if (!s) return null;
  const key = `u${hash(JSON.stringify(s))}`;
  if (!registry.has(key)) registry.set(key, s);
  return key;
}
export const customRecipe = (key) => registry.get(key) || null;
// the recipes of these keys, for a window of its own (a section) to register: { key: recipe }
export function customRecipes(keys) {
  const out = {};
  for (const k of keys) if (isCustomKey(k) && registry.has(k)) out[k] = registry.get(k);
  return out;
}
export function registerCustomRecipes(recipes) { for (const s of Object.values(recipes || {})) registerCustom(s); }
// a legend's user patterns ({ code: { pattern } }), registered (Layout's legend swatches after a project is opened)
export function registerLegendPatterns(byCode) { for (const o of Object.values(byCode || {})) if (o?.pattern && typeof o.pattern === "object") registerCustom(o.pattern); }
// "601" -> 601, "u…" stays: a pattern code read back from a string
export const patternKey = (c) => (isCustomKey(c) ? c : /^\d+$/.test(String(c ?? "")) ? Number(c) : null);

const f3 = (v) => +Number(v).toFixed(3);
// a recipe -> a tile { viewBox, inner, px, k?, transform?, fixed? }. px: the tile's width where an FGDC tile is 40 px; k: its stroke scale (FGDC's
// doubled strokes are for the 54-unit chart tiles; a hatch is drawn in screen px); fixed: a colour of its own (no white variant).
export function customTile(spec, baseTile = null) {
  const s = spec;
  let tile;
  if (s.base === "hatch") {
    const w = f3(10 / s.spacing), lines = [], st = `fill:none;stroke:#000000;stroke-width:${w};stroke-linecap:butt;`;
    if (s.style !== "none") {
      const len = s.style === "dash" ? 6 : 10;
      lines.push(`<line style="${st}" x1="0" y1="5" x2="${len}" y2="5"/>`);
      if (s.cross) lines.push(`<line style="${st}" x1="5" y1="0" x2="5" y2="${len}"/>`);
    }
    if (s.dots) { const r = f3(Math.min(3, 12 / s.spacing)); for (const [x, y] of [[0, 0], [10, 0], [0, 10], [10, 10]]) lines.push(`<circle style="fill:#000000;stroke:none;" cx="${x}" cy="${y}" r="${r}"/>`); }
    tile = { viewBox: [0, 0, 10, 10], inner: lines.join(""), px: s.spacing, k: 1, transform: s.angle ? `rotate(${f3(-s.angle)})` : null };
  } else if (s.base === "fgdc") {
    if (!baseTile) return null;
    tile = { ...baseTile };
  } else if (s.base === "svg") tile = { viewBox: s.svg.viewBox, inner: s.svg.inner, k: 1 };
  else tile = { viewBox: [0, 0, 10, 10], inner: "", px: 10, k: 1 };
  tile.px = (tile.px ?? PATTERN_TILE_PX) * s.scale;
  if (s.line) { tile.inner = recolour(tile.inner, s.line); tile.fixed = true; }
  if (s.bg) { const [x, y, w, h] = tile.viewBox; tile.inner = `<rect style="fill:${s.bg};stroke:none;" x="${x}" y="${y}" width="${w}" height="${h}"/>${tile.inner}`; }
  return tile;
}
// every colour of a tile's lines and dots in one colour (white masks kept: FGDC 659 hides its lines under white)
const recolour = (inner, c) => inner.replace(/((?:fill|stroke):\s*)(#[0-9a-f]{3,6}|[a-z]+)\b/gi, (m, p, v) => (/^(none|#fff|#ffffff|white)$/i.test(v) ? m : `${p}${c}`));

// an SVG file a user picked -> a recipe's svg ({ viewBox, inner }) or null: its colours moved into style (fill="red" kept as style="fill:red"),
// comments dropped, then sanitizeTile (plain shapes only, no links, images, scripts or text). A missing viewBox is read from width / height.
const PRES = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity", "fill-rule"];
export function importSvgTile(text) {
  let s = String(text || "");
  if (!s || s.length > 2 * CUSTOM_TILE_MAX) return null;
  s = s.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "")
    .replace(/\s([a-zA-Z:-]+)\s*=\s*'([^'"]*)'/g, ' $1="$2"'); // fill='red' as fill="red"
  const head = s.match(/<svg\b[^>]*>/i);
  if (!head) return null;
  const vbm = head[0].match(/viewBox\s*=\s*"([^"]+)"/i), num = (a) => { const m = head[0].match(new RegExp(`\\s${a}\\s*=\\s*"([\\d.]+)(px)?"`, "i")); return m ? Number(m[1]) : null; };
  let vb = vbm ? vbm[1].trim().split(/[\s,]+/).map(Number) : null;
  if (!vb || vb.length !== 4 || !vb.every(Number.isFinite)) { const w = num("width"), h = num("height"); vb = w > 0 && h > 0 ? [0, 0, w, h] : null; }
  if (!vb || !(vb[2] > 0) || !(vb[3] > 0)) return null;
  const body = s.slice(s.indexOf(head[0]) + head[0].length).replace(/<(\w+)((?:\s[^>]*?)?)(\/?)>/g, (m, tag, attrs, close) => {
    const st = [];
    const rest = attrs.replace(/\s([a-z-]+)\s*=\s*"([^"]*)"/gi, (a, k, v) => { if (PRES.includes(k.toLowerCase())) { st.push(`${k.toLowerCase()}:${v}`); return ""; } return a; });
    if (!st.length) return m;
    const withStyle = /\sstyle="/.test(rest) ? rest.replace(/\sstyle="([^"]*)"/, (x, v) => ` style="${st.join(";")};${v}"`) : `${rest} style="${st.join(";")};"`;
    return `<${tag}${withStyle}${close}>`;
  });
  const t = sanitizeTile(`<svg viewBox="${vb.join(" ")}">${body}`);
  if (!t || !/<(line|path|polyline|polygon|circle|rect|ellipse)\b/.test(t.inner) || t.inner.length > CUSTOM_TILE_MAX) return null;
  return { viewBox: vb, inner: t.inner };
}

// a pattern set file: the codes' choices, to reuse in another project. { format, version, patterns: { code: FGDC number | "" | recipe } }
export const PATTERN_SET_FORMAT = "geostrix-pattern-set";
export function patternSetOf(byCode) {
  const patterns = {};
  for (const [code, o] of Object.entries(byCode || {})) {
    const p = o?.pattern;
    if (p === "" || (p != null && typeof p !== "object" && FGDC_PATTERNS[Number(p)])) patterns[code] = p === "" ? "" : Number(p);
    else if (p && typeof p === "object") { const s = cleanCustom(p); if (s) patterns[code] = s; }
  }
  return { format: PATTERN_SET_FORMAT, version: 1, patterns };
}
// a set file's text -> { patterns: { code: choice } } (each choice checked as a project's would be) or null when it is not one
export function readPatternSet(text) {
  let j;
  try { j = JSON.parse(String(text)); } catch { return null; }
  if (!j || j.format !== PATTERN_SET_FORMAT || typeof j.patterns !== "object" || !j.patterns) return null;
  const patterns = {};
  for (const [code, p] of Object.entries(j.patterns).slice(0, 5000)) {
    if (p === "") patterns[code] = "";
    else if (typeof p === "number" && FGDC_PATTERNS[p]) patterns[code] = p;
    else if (p && typeof p === "object") { const s = cleanCustom(p); if (s) patterns[code] = s; }
  }
  return { patterns };
}
// a set's choices for this project's codes: an exact code first, then the same code in other case -> { apply: { code: choice }, missing: [codes] }
export function matchPatternSet(set, codes) {
  const lower = new Map(codes.map((c) => [String(c).toLowerCase(), c]));
  const apply = {}, missing = [];
  for (const [code, p] of Object.entries(set?.patterns || {})) {
    const c = codes.includes(code) ? code : lower.get(code.toLowerCase());
    if (c == null) missing.push(code); else apply[c] = p;
  }
  return { apply, missing };
}

// <pattern> definitions, a tile drawn `size` px across; id "fgdc-<code>" (black lines) and "fgdc-<code>-w" (white lines, for dark colours:
// black limestone lines vanished on Silvertip's dark blue LMST)
// The tiles (~54 units) are drawn for print with 0.3-0.8 unit strokes: at 24 px a tile's lines were 0.13-0.35 px, hairlines a
// screen hardly shows. A tile is drawn 40 px across with its strokes doubled (0.44-1.2 px; twice that in a 2x PNG).
export const PATTERN_TILE_PX = 40;
export const PATTERN_STROKE_SCALE = 2;
// size: the tile's width in px; a smaller tile keeps the 40 px tile's line widths (strokes scaled up by 40 / size), so a section's or a
// legend swatch's lines stay visible. prefix: the ids' prefix, for an SVG that holds two tile sizes.
export function patternDefs(tiles, size = PATTERN_TILE_PX, prefix = "fgdc") {
  return Object.entries(tiles).map(([c, t]) => {
    const k = (t.k ?? PATTERN_STROKE_SCALE) * Math.max(1, PATTERN_TILE_PX / size);
    const pw = (size * (t.px ?? PATTERN_TILE_PX)) / PATTERN_TILE_PX; // #4320 — a user's tile has a size of its own (hatch spacing, scale)
    const [, , w, h] = t.viewBox, ph = (pw * h) / w;
    const head = (id) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${+pw.toFixed(3)}" height="${+ph.toFixed(3)}" viewBox="${t.viewBox.join(" ")}"${t.transform ? ` patternTransform="${t.transform}"` : ""}>`;
    const inner = t.inner.replace(/stroke-width:([\d.]+)/g, (m, v) => `stroke-width:${+(Number(v) * k).toFixed(3)}`);
    // white lines; a white mask turns black (659); a tile with a colour of its own (#4320) keeps it
    const white = t.fixed ? inner : inner.replace(/#000000\b|#000\b|#ffffff\b|#fff\b/gi, (m) => (/^#0/.test(m) ? "#ffffff" : "#000000"));
    return `${head(`${prefix}-${c}`)}${inner}</pattern>${head(`${prefix}-${c}-w`)}${white}</pattern>`;
  }).join("");
}
// the fill for a pattern over a background colour: white lines when the colour is dark (CIELAB L* under 45); a user's pattern with a
// background of its own is judged on that (#4320)
export function patternFill(code, bg, prefix = "fgdc") {
  const own = isCustomKey(code) ? registry.get(code)?.bg : null;
  const c = own || bg;
  const L = typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? labLightness(c) : null;
  return `url(#${prefix}-${code}${L != null && L < 45 ? "-w" : ""})`;
}
// a legend swatch as an SVG data URL: the colour with a size-px window of the strip log's 40 px tile over it (Layout's HTML legend).
// A whole tile squeezed into 14 px merged its dots and dashes into a near-black square.
export function patternSwatchUrl(tile, code, bg, size = 16) {
  if (!tile) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs>${patternDefs({ [code]: tile }, PATTERN_TILE_PX, "s")}</defs>`
    + `<rect width="${size}" height="${size}" fill="${bg || "#ffffff"}"/><rect width="${size}" height="${size}" fill="${patternFill(code, bg, "s")}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
// a section's tile: about three hole widths across (a 12 px ribbon, 36 px tiles), 12 to 40 px
export const sectionTilePx = (holeWidth) => Math.max(12, Math.min(PATTERN_TILE_PX, 3 * (Number(holeWidth) || 5)));

// TASKS.csv #1995 — a section's payload with each lithology interval's pattern (pat) and its legend rows' (a 4th element: the 3rd holds
// the grouped legend's options, which groupSectionLegend fills from it). byCode: lithoPatternMap's result. The section window draws
// them only when its Patterns box is ticked.
export function withSectionPatterns(payload, byCode) {
  if (!payload?.intervals || !byCode) return payload;
  const byKey = new Map();
  const intervals = payload.intervals.map((r) => {
    const pat = r.layer === "litho" && r.code != null ? byCode[r.code] : null;
    if (pat == null) return r;
    byKey.set(`${r.label}|${r.color}`, pat);
    return { ...r, pat };
  });
  if (!byKey.size) return payload;
  const legendItems = payload.legendItems?.map((it) => { const p = byKey.get(`${it[0]}|${it[1]}`); return p != null ? [it[0], it[1], it[2] ?? null, p] : it; });
  const recipes = customRecipes(byKey.values()); // #4320 — a section window registers the user's patterns it draws
  return { ...payload, intervals, ...(legendItems ? { legendItems } : {}), ...(Object.keys(recipes).length ? { patternRecipes: recipes } : {}) };
}
