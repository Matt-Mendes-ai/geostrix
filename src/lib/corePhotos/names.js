// TASKS.csv #5296 (core and RC chip-tray photos along holes) — reading a photo's hole and depths from its NAME. "Each company has their own format" (Matt, 2026-12-20), so
// the way to say it is a pattern, written as a template of fields, never a regular expression:
//   {hole} {from} {to} {box} {label} {skip}   and any letters, digits and separators between them, for example  {hole}_{from}_{to}   or   PRJ12_{hole}_Box{box}_{from}-{to}m_{label}
// guessTemplate reads a folder listing and OFFERS the likely pattern with three example parses and what it could not read; it never applies anything by itself.
// Pure (no DOM, no Electron): the import dialog, the tests and the Help examples all use this file. Only .jpg .jpeg .png are read in v1 (records.js counts the others).
export const PICTURE_EXT = /\.(jpe?g|png)$/i;
const FIELDS = ["hole", "from", "to", "box", "label", "skip"];
const NUM = "(\\d+(?:[.,]\\d+)?)";

// "120.5" and "120,5" are 120.5, "007" is 7; anything else is not a number
export function parseNumber(s) {
  if (s == null) return null;
  const t = String(s).trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(",", "."));
}

// ---- hole names: the same hole whatever the case and separators (DDH-014 = ddh_014 = DDH 014); a different zero padding (DDH14) is only SUGGESTED
export const normHole = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const looseHole = (s) => normHole(s).replace(/\d+/g, (d) => String(Number(d)));
export function holeMatch(raw, ids) {
  const list = ids || [];
  if (list.includes(raw)) return { id: raw, how: "exact" };
  const n = normHole(raw);
  if (n) {
    let same = [...new Set(list.filter((id) => normHole(id) === n))];
    // TASKS.csv #5419 — two collars (AB-1, AB_1) fit "AB1": neither is taken for the person; a case-only match still wins
    if (same.length > 1) { const cased = same.filter((id) => String(id).toLowerCase() === String(raw).toLowerCase()); if (cased.length !== 1) return { id: null, suggest: null, choices: same }; same = cased; }
    if (same.length) return { id: same[0], how: "same name" };
  }
  const l = looseHole(raw);
  if (l) { const like = list.filter((id) => looseHole(id) === l); if (like.length === 1) return { id: null, suggest: like[0] }; }
  return { id: null, suggest: null };
}

// ---- templates
const cache = new Map();
export function templateCheck(template, { holeFromFolder = false, fixedHole = "" } = {}) {
  const t = String(template ?? "");
  if (!t.trim()) return { ok: false, error: "Write a pattern, for example {hole}_{from}_{to}." };
  const fields = [], re = /\{([^{}]*)\}/g; let m, rest = t;
  while ((m = re.exec(t))) { if (!FIELDS.includes(m[1])) return { ok: false, error: `Unknown field {${m[1]}}. The fields are ${FIELDS.map((f) => `{${f}}`).join(" ")}.` }; fields.push(m[1]); }
  rest = t.replace(/\{[^{}]*\}/g, "");
  if (/[{}]/.test(rest)) return { ok: false, error: "Unbalanced { } in the pattern." };
  if (/[\\^$*+?()[\]|]/.test(rest)) return { ok: false, error: "A pattern is letters, digits, separators and {fields}: regular expressions are not read." };
  const has = (f) => fields.includes(f);
  for (const f of ["hole", "from", "to", "box"]) if (fields.filter((x) => x === f).length > 1) return { ok: false, error: `{${f}} can be used once in a pattern ({skip} and {label} may repeat).` };
  if (has("from") !== has("to")) return { ok: false, error: "A depth interval needs both {from} and {to}." };
  if (!has("from") && !has("box")) return { ok: false, error: "Say where the depths ({from} and {to}) or the box number ({box}) are." };
  if (!has("hole") && !holeFromFolder && !fixedHole && !has("box")) return { ok: false, error: "Say where the hole name is: {hole}, or take it from the folder." };
  return { ok: true, fields };
}

function compile(template) {
  const hit = cache.get(template); if (hit) return hit;
  const names = [], parts = String(template).split(/(\{[^{}]*\})/g);
  let src = "";
  for (const p of parts) {
    const f = /^\{(.*)\}$/.exec(p);
    if (!f) src += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else { names.push(f[1]); src += f[1] === "from" || f[1] === "to" ? NUM : f[1] === "box" ? "(\\d+)" : "([^/]+?)"; }
  }
  const out = { re: new RegExp(`^${src}$`, "i"), names, folders: String(template).includes("/") };
  if (cache.size > 200) cache.clear();
  cache.set(template, out); return out;
}

const dirOf = (rel) => { const i = rel.lastIndexOf("/"); return i < 0 ? "" : rel.slice(0, i); };
const baseOf = (rel) => rel.slice(rel.lastIndexOf("/") + 1);
const stemOf = (name) => name.replace(PICTURE_EXT, "");

// -> { hole, from, to, box, label } for a picture whose name fits the template, else null. from / to are numbers or null; box is the text as written ("007").
// knownHoles (a Set of normHole names): a template such as {hole}-{from}-{to} cannot tell DDH-014-0.0-4.5 from a hole called DDH with a depth of 14, so when the first
// reading names a hole that is not in the project, the name is read again with each run of letters and digits that IS a collar tried as the hole.
export function applyTemplate(template, rel, { holeFromFolder = false, fixedHole = "", knownHoles = null } = {}) {
  if (!PICTURE_EXT.test(rel)) return null;
  const c = compile(template);
  const target = c.folders ? stemOf(rel) : stemOf(baseOf(rel));
  const m = c.re.exec(target); if (!m) return null;
  const out = read(c, m);
  if (knownHoles && knownHoles.size && c.names.includes("hole") && out.hole && !knownHoles.has(normHole(out.hole))) {
    const tk = tokens(target); let at = 0; const span = tk.map((t) => { const a = at; at += t.s.length; return [a, at]; });
    for (let i = 0; i < tk.length; i++) {
      if (tk[i].c === "S") continue;
      let acc = "";
      for (let j = i; j < tk.length && j - i < 8; j++) {
        acc += tk[j].s.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (tk[j].c === "S" || !knownHoles.has(acc)) continue;
        const lit = target.slice(span[i][0], span[j][1]), c2 = compileHole(template, lit), m2 = c2.re.exec(target);
        if (m2) { const o2 = read(c2, m2); o2.hole = lit; return o2; }
      }
    }
  }
  if (!out.hole) { if (fixedHole) out.hole = fixedHole; else if (holeFromFolder) out.hole = baseOf(dirOf(rel)); }
  return out;
}
function read(c, m) {
  const out = { hole: "", from: null, to: null, box: "", label: "" };
  c.names.forEach((n, i) => { const v = m[i + 1]; if (n === "from" || n === "to") out[n] = parseNumber(v); else if (n === "box" || n === "label" || n === "hole") out[n] = v; });
  return out;
}
// the template with {hole} fixed to this exact text (cached per template and hole)
function compileHole(template, lit) {
  const key = `${template}\u0000${lit.toLowerCase()}`, hit = cache.get(key); if (hit) return hit;
  const names = [], parts = String(template).split(/(\{[^{}]*\})/g); let src = "";
  for (const p of parts) {
    const f = /^\{(.*)\}$/.exec(p);
    if (!f) src += p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else if (f[1] === "hole") src += lit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else { names.push(f[1]); src += f[1] === "from" || f[1] === "to" ? NUM : f[1] === "box" ? "(\\d+)" : "([^/]+?)"; }
  }
  const out = { re: new RegExp(`^${src}$`, "i"), names, folders: String(template).includes("/") };
  if (cache.size > 5000) cache.clear();
  cache.set(key, out); return out;
}
export function applyTemplates(templates, rel, opts) {
  for (let i = 0; i < templates.length; i++) { const p = applyTemplate(templates[i], rel, opts); if (p) return { ...p, tpl: i }; }
  return null;
}

// ---- the guess
// the pattern of a list of parts { c, text, role } (role: hole from to box label skip literal sep). A separator between two parts of one role (hole, skip, label) is part of that
// field, so marking "PRJ12" and "DDH-014" both as the hole makes one {hole}; neighbours of one role join into one field.
export function templateFromParts(parts) {
  const ps = parts.map((p) => ({ ...p }));
  for (let i = 1; i < ps.length - 1; i++) {
    if (ps[i].role !== "sep") continue;
    let a = i - 1, b = i + 1;
    while (a >= 0 && ps[a].role === "sep") a--;
    while (b < ps.length && ps[b].role === "sep") b++;
    if (a >= 0 && b < ps.length && a === i - 1 && b === i + 1 && ps[a].role === ps[b].role && ["hole", "skip", "label"].includes(ps[a].role)) ps[i].role = ps[a].role;
  }
  let out = "", last = null;
  for (const p of ps) {
    if (p.role === "sep" || p.role === "literal") { out += p.text; last = null; continue; }
    if (p.role === last && ["hole", "skip", "label"].includes(p.role)) continue;
    out += `{${p.role}}`; last = p.role;
  }
  return out;
}
const TOK = /(\d+(?:[.,]\d+)?)|([A-Za-z]+)|([^A-Za-z\d]+)/g;
function tokens(stem) {
  const out = []; let m; TOK.lastIndex = 0;
  while ((m = TOK.exec(stem))) out.push(m[1] != null ? { c: "N", s: m[1] } : m[2] != null ? { c: "A", s: m[2] } : { c: "S", s: m[3] });
  return out;
}
const shapeOf = (tk) => tk.map((t) => (t.c === "S" ? `S${t.s}` : t.c)).join("|");
const isInt = (s) => /^\d+$/.test(s);

// the longest run of tokens that spells a collar name (ignoring case and separators)
function holeSpan(tk, byNorm) {
  let best = null;
  for (let i = 0; i < tk.length; i++) {
    if (tk[i].c === "S") continue;
    let acc = "";
    for (let j = i; j < tk.length; j++) {
      acc += tk[j].s.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (tk[j].c !== "S" && byNorm.has(acc) && (!best || j - i > best[1] - best[0])) best = [i, j];
      if (acc.length > 40) break;
    }
  }
  return best;
}

export function guessTemplate(names, holeIds = []) {
  const pics = (names || []).filter((n) => PICTURE_EXT.test(n));
  const of = pics.length, none = { template: "", sure: false, fits: 0, of, left: pics.slice(0, 50), examples: [], holeFromFolder: false, needsTable: false, why: of ? "These names do not say which hole or depth a photo is." : "No .jpg or .png pictures here." };
  if (!of) return none;
  const byNorm = new Map((holeIds || []).map((id) => [normHole(id), id])), haveHoles = byNorm.size > 0;
  // the hole is the folder a photo is in, when the folder names match the collars and the file names do not
  let folderHits = 0, nameHits = 0;
  if (haveHoles) for (const rel of pics) { if (byNorm.has(normHole(baseOf(dirOf(rel))))) folderHits++; if (holeSpan(tokens(stemOf(baseOf(rel))), byNorm)) nameHits++; }
  const holeFromFolder = haveHoles && folderHits >= of * 0.6 && nameHits < of * 0.6;
  const tk = new Map(), groups = new Map();
  for (const rel of pics) { const t = tokens(stemOf(baseOf(rel))); tk.set(rel, t); const k = shapeOf(t); (groups.get(k) || groups.set(k, []).get(k)).push(rel); }
  let G = null; for (const g of groups.values()) if (!G || g.length > G.length) G = g;
  const rows = G.map((rel) => tk.get(rel)), n = rows[0].length;
  // the hole: a run of tokens spelling a collar, the same run in most files of the shape
  let hole = null, sure = false, why = "";
  if (!holeFromFolder) {
    if (haveHoles) {
      const votes = new Map();
      for (const t of rows) { const s = holeSpan(t, byNorm); if (s) votes.set(s.join(":"), (votes.get(s.join(":")) || 0) + 1); }
      let top = null; for (const [k, v] of votes) if (!top || v > top[1]) top = [k, v];
      if (top && top[1] >= rows.length * 0.5) { hole = top[0].split(":").map(Number); sure = true; }
    } else {
      const t = rows[0];
      if (t[0].c === "A" && t[1]?.c === "S" && t[1].s.length === 1 && t[2]?.c === "N") hole = [0, 2];
      else if (t[0].c === "A" && t[1]?.c === "N") hole = [0, 1];
      else if (t[0].c === "N") hole = [0, 0];
      why = "No collars are loaded yet, so the hole names could not be checked.";
    }
  }
  const inHole = (i) => hole && i >= hole[0] && i <= hole[1];
  const after = hole ? hole[1] + 1 : 0;
  const nums = []; for (let i = after; i < n; i++) if (rows[0][i].c === "N") nums.push(i);
  const val = (r, i) => parseNumber(r[i].s);
  const pairOk = (a, b) => rows.filter((r) => val(r, a) < val(r, b)).length >= rows.length * 0.9;
  let from = -1, to = -1;
  if (nums.length >= 2 && pairOk(nums[nums.length - 2], nums[nums.length - 1])) { from = nums[nums.length - 2]; to = nums[nums.length - 1]; }
  const constant = (i) => rows.every((r) => r[i].s === rows[0][i].s);
  // a box number: a whole number that changes from file to file; with no depths in the names, the one number there is
  const cand = nums.filter((i) => i !== from && i !== to && rows.every((r) => isInt(r[i].s)));
  const boxIdx = from >= 0 ? (cand.find((i) => !constant(i)) ?? -1) : cand.length === 1 && nums.length === 1 ? cand[0] : -1;
  const needsTable = from < 0 && boxIdx >= 0;
  if (from < 0 && boxIdx < 0) return { ...none, why: why || none.why, holeFromFolder };
  if (!hole && !holeFromFolder && from >= 0) return { ...none, why: "No hole name found in these names. Name the hole once for all photos, or use a table." };
  // the parts of the first name of the shape, each with the role it is guessed to have (the dialog shows them for the person to confirm or change)
  const parts = []; let labelUsed = false;
  for (let i = 0; i < n; i++) {
    const t = rows[0][i]; let role;
    if (inHole(i)) role = "hole";
    else if (t.c === "S") role = "sep";
    else if (hole && i < hole[0]) role = "skip";
    else if (i === from) role = "from";
    else if (i === to) role = "to";
    else if (i === boxIdx) role = "box";
    else if (constant(i)) role = "literal";
    else if (t.c === "A" && !labelUsed && rows.every((r) => r[i].s.length < 12)) { role = "label"; labelUsed = true; }
    else role = "skip";
    parts.push({ c: t.c, text: t.s, role });
  }
  const tpl = templateFromParts(parts);
  const fo = { holeFromFolder, knownHoles: haveHoles ? new Set(byNorm.keys()) : null };
  const ok = templateCheck(tpl, fo).ok ? tpl : "";
  if (!ok) return { ...none, why: "The names did not give a usable pattern.", holeFromFolder };
  const left = [], fit = [];
  for (const rel of pics) (applyTemplate(ok, rel, fo) ? fit : left).push(rel);
  const pick = fit.length <= 3 ? fit : [fit[0], fit[Math.floor(fit.length / 2)], fit[fit.length - 1]];
  const examples = pick.map((rel) => ({ rel, parsed: applyTemplate(ok, rel, fo) }));
  const okSure = sure || holeFromFolder; if (!okSure && !why) why = "The hole could not be checked against the collars.";
  return { template: ok, parts, sure: !!okSure && fit.length >= of * 0.8, fits: fit.length, of, left: left.slice(0, 50), examples, holeFromFolder, needsTable, why: okSure ? "" : why };
}
