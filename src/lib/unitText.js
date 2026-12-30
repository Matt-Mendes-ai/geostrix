// TASKS.csv #6081 (Codex's desktop campaign, finding 5) — "Resistivity (ohm·m) — L563600 · unit not stated": a model GeoStrix inverted keeps its unit in its property's
// name, and the legend asked its params only. What a text in brackets says is a unit only when it is one: "(along a surface)", "(copy)" and "(chg)" are not. Pure.
const PER = "[ ·⋅•*.-]?"; // ohm·m, ohm.m, ohm-m, ohm m
const UNITS = [
  `(?:log ?10 )?(?:[Oo]hms?|OHM|Ω)${PER}(?:m|M|met(?:er|re)s?)`, // resistivity
  "(?:log ?10 )?[mμu]?S/m", "mS", "V/V", "mV(?:/V)?", "mrad", "ms", "μs", "us", "[μun]V", "[np]T(?:/(?:k?m|s))?", "pV/\\(?A·m4\\)?", // conductivity, IP, magnetics, EM
  "[mμu][Gg]al(?:/k?m)?", "Eo", "Eotvos", "Eötvös", // gravity
  "(?:[x×]? ?10\\^?-[36] ?|1?0?[eE]-[36] ?|m|μ|u)?SI(?: units?)?(?: ?[x×] ?10\\^?-[36])?", "[μu]?cgs", "m?A/m", // susceptibility, magnetization
  "g/(?:cc|cm\\^?3|m[lL])", "(?:t|kg)/m\\^?3", "lb/ft\\^?3", "MPa", "GPa", "k?m/s", "k?m", "ft", "°C?", "deg(?:rees)?", "cps", "API", "nGy/h", "bits",
  "(?:[A-Z][A-Za-z0-9]{0,6} )?(?:g/t|gpt|oz/s?t|opt|ppm|ppb|ppt|%|(?:wt|mol)\\.? ?%|pct|kg/t|lb/t|mg/kg|[μu]g/g)(?: [A-Z][A-Za-z0-9]{0,6})?", // grades: "Cu ppm", "% Fe"
].map((u) => `(?:${u})`).join("|");
const WHOLE = new RegExp(`^(?:${UNITS})$`), LAST = new RegExp(`(?:^|[\\s,])(${UNITS})$`);
const plain = (s) => String(s ?? "").normalize("NFKC").replace(/[−–]/g, "-").trim(); // Ω and µ in their two spellings, m³ as m3, 10⁻³ as 10-3
export const isUnit = (text) => WHOLE.test(plain(text));

// the unit a name says in brackets, as it is written: 'DC line 4 (Resistivity (ohm.m))' -> 'ohm.m'; "" when no bracket holds one
export const unitIn = (name) => { for (const m of String(name ?? "").matchAll(/[([]([^()[\]]*)[)\]]/g)) if (isUnit(m[1])) return m[1].trim(); return ""; };
// one more spelling for a property: also written after it with no brackets, "Phase, mrad"
const propertyUnit = (p) => unitIn(p) || (LAST.exec(plain(p))?.[1] ?? "");

// "Chargeability (mV/V)" read by the import from a file's or a column's name (guessVoxelProperty): the file gives no unit, and until the user says what the values are nobody has
const guessed = (m) => (m.source === "csv" || m.source === "ubc") && !m.propertyChosen;
const NONE = /^(?:none|unit ?less|unknown|undefined|n\/?a|-+|\?+)$/i; // a GOCAD property's unit that says there is none

// a block model's unit: its own record (an estimate's), else its property's, else its file's (GOCAD), else the one in its name; "" when nothing says
export function modelUnit(m) {
  const file = String(m?.unit ?? "").trim();
  return String(m?.params?.unit ?? "").trim() || (!m?.property || guessed(m) ? "" : propertyUnit(m.property)) || (m?.property && m.propertyChosen || NONE.test(file) ? "" : file) || unitIn(m?.name);
}
