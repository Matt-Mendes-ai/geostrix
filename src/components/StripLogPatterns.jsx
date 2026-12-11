// TASKS.csv #4320 — the strip log's lithology patterns: each code's pattern, picked from the whole FGDC 600 / 700 chart (grouped, searchable,
// with swatches) or made by the user (a hatch, an FGDC tile or their own SVG, in their colours and scale), and a pattern set file to reuse the
// choices in another project. A user: "limited rock symbols and hatches ... if is it possible anyone can modify the symbol accordingly."
// Choices are saved in the project's legend (legendOverride.litho[code].pattern: a number, "" for none, or a recipe; lithoPatterns.js).
// One closed fold, as the strip log's pattern list was (#1995): everything below its summary is drawn only when it is opened.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FGDC_PATTERNS, ALL_FGDC, PATTERN_GROUPS, groupOfPattern, registerCustom, cleanCustom, loadPatternTiles, patternDefs, patternFill, importSvgTile, patternSetOf, readPatternSet, matchPatternSet } from "../lib/lithoPatterns.js";
import { saveFile } from "../lib/desktop.js";
import NumberInput from "./NumberInput.jsx";
import { t as tr } from "../lib/i18n.js";

const sel = { background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 5, padding: "4px 6px", color: "#1a2028", fontSize: "var(--font-size-sm)", fontFamily: "inherit" };
const btn = { padding: "3px 8px", fontSize: "var(--font-size-sm)" };
const flexRow = { display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center" };
const inl = { display: "inline-flex", alignItems: "center", gap: 4 };
// an FGDC tile as a CSS background at its own size (54 units = 54 px): the browser loads and caches the file, so a list of 116 costs no DOM
const fgdcBg = (c, colour) => `url("patterns/fgdc/${c}.svg") 0 0 / 54px 54px, ${colour || "#ffffff"}`;
const Swatch = ({ c, colour, w = 34, h = 20 }) => <span aria-hidden="true" style={{ width: w, height: h, flexShrink: 0, display: "inline-block", border: "1px solid #b9bfc7", background: c != null ? fgdcBg(c, colour) : colour || "#ffffff" }} />;

// a user's pattern drawn as the logs draw it (the same tile and <pattern>)
function RecipeSwatch({ recipe, colour, w = 34, h = 20 }) {
  const [defs, setDefs] = useState(null);
  const key = useMemo(() => registerCustom(recipe), [recipe]);
  const id = useRef(`pp${Math.random().toString(36).slice(2, 8)}`).current;
  useEffect(() => {
    let live = true;
    if (!key) { setDefs(null); return undefined; }
    loadPatternTiles([key]).then((t) => { if (live) setDefs(t[key] ? patternDefs({ [key]: t[key] }, 40, id) : null); });
    return () => { live = false; };
  }, [key, id]);
  return (
    <svg aria-hidden="true" width={w} height={h} style={{ flexShrink: 0, border: "1px solid #b9bfc7" }}>
      {defs && <defs dangerouslySetInnerHTML={{ __html: defs }} />}{/* shapes only: lithoPatterns.cleanCustom / sanitizeTile */}
      <rect width={w} height={h} fill={colour || "#ffffff"} />
      {defs && <rect width={w} height={h} fill={patternFill(key, colour, id)} />}
    </svg>
  );
}
const ChoiceSwatch = ({ p, colour }) => (p && typeof p === "object" ? <RecipeSwatch recipe={p} colour={colour} /> : <Swatch c={p === "" || p == null ? null : Number(p)} colour={colour} />);
const isAuto = (o) => o === undefined || o === null;

const NEW_HATCH = { base: "hatch", angle: 45, spacing: 8, style: "solid", cross: false, dots: false, line: null, bg: null, scale: 1 };
// the maker's first recipe for a code: its own, or its FGDC pattern (chosen or automatic) as a base, or a 45° hatch
const makerStart = (value, auto) => (value && typeof value === "object" ? cleanCustom(value) || NEW_HATCH
  : /^\d+$/.test(String(value ?? "")) ? { ...NEW_HATCH, base: "fgdc", fgdc: Number(value) } : auto ? { ...NEW_HATCH, base: "fgdc", fgdc: auto } : NEW_HATCH);

// rows: [{ v, label (node), auto (FGDC code | null), colour }] (this hole's codes); allCodes: the project's lithology codes (a pattern set applies to
// them all); override: legendOverride.litho; onChange(v, choice | null for automatic)
export default function StripLogPatterns({ rows, allCodes = null, override, onChange, style = null }) {
  const [editing, setEditing] = useState(null);
  const [tab, setTab] = useState("fgdc");
  const [q, setQ] = useState("");
  const [r, setR] = useState(NEW_HATCH);
  const [svgNote, setSvgNote] = useState(null);
  const [setNote, setSetNote] = useState(null);
  const setFile = useRef(null), svgFile = useRef(null);
  const row = rows.find((x) => x.v === editing);
  const value = row ? override?.[row.v]?.pattern : undefined;
  const cur = isAuto(value) ? "auto" : typeof value === "object" ? "custom" : String(value);
  const edit = (v) => {
    if (editing === v) { setEditing(null); return; }
    const o = override?.[v]?.pattern, auto = rows.find((x) => x.v === v)?.auto;
    setEditing(v); setTab(o && typeof o === "object" ? "custom" : "fgdc"); setQ(""); setR(makerStart(o, auto)); setSvgNote(null);
  };
  const pick = (p) => onChange(row.v, p);
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    return ALL_FGDC.filter((c) => !s || String(c).startsWith(s) || FGDC_PATTERNS[c].toLowerCase().includes(s) || tr(FGDC_PATTERNS[c]).toLowerCase().includes(s));
  }, [q]);
  const set = (k, v) => setR((p) => ({ ...p, [k]: v }));
  const recipe = useMemo(() => cleanCustom(r), [r]);
  const exportSet = () => saveFile({ suggestedName: "patterns.geostrix-patterns.json", filters: [{ name: "Pattern set", extensions: ["json"] }], content: JSON.stringify(patternSetOf(override), null, 1) });
  const importSet = async (file) => {
    if (!file) return;
    const s = file.size <= 4e6 ? readPatternSet(await file.text()) : null;
    if (!s) { setSetNote(tr("Not read: {v}", { v: file.name })); return; }
    const { apply, missing } = matchPatternSet(s, allCodes || rows.map((x) => x.v));
    for (const [v, p] of Object.entries(apply)) onChange(v, p);
    setSetNote([tr("{n} applied", { n: Object.keys(apply).length }), missing.length ? tr("Not used: {v}", { v: missing.join(", ") }) : ""].filter(Boolean).join(" · ")); // codes not in this project
  };
  const pickSvg = async (file) => {
    if (!file) return;
    const t = file.size <= 600000 ? importSvgTile(await file.text()) : null;
    if (!t) { setSvgNote(tr("Not read: {v}", { v: file.name })); return; } // no plain shapes in it
    setSvgNote(null);
    setR((p) => ({ ...p, base: "svg", svg: t }));
  };
  const item = (key, c, label, on) => (
    <button key={key} type="button" role="option" data-btn-own="" /* a list row's own look */ aria-selected={cur === key} onClick={on}
      style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", textAlign: "left", border: "none", borderRadius: 4, padding: "2px 4px", cursor: "pointer", fontSize: "var(--font-size-sm)", color: "#1a2028", background: cur === key ? "#dbe7fb" : "transparent" }}>
      <Swatch c={c} colour={row?.colour} />{label}
    </button>
  );
  const tabBtn = (k, label) => <button type="button" className="gs-btn" aria-pressed={tab === k} onClick={() => setTab(k)} style={{ ...btn, fontWeight: tab === k ? 700 : 400 }}>{label}</button>;
  return (
    <details style={style} data-litho-patterns="">
      <summary style={{ cursor: "pointer" }}>{tr("Pattern per code")}</summary>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", margin: "6px 0" }}>
        {rows.map((x) => {
          const o = override?.[x.v]?.pattern, p = isAuto(o) ? x.auto : o;
          return (
            <button key={x.v} type="button" className="gs-btn" onClick={() => edit(x.v)} aria-pressed={editing === x.v}
              title={p && typeof p === "object" ? tr("Custom") : p != null && p !== "" ? `${p} ${tr(FGDC_PATTERNS[p] || "")}` : tr("None")}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 6px", fontSize: "var(--font-size-sm)", outline: editing === x.v ? "2px solid #2f6fd1" : "none" }}>
              <ChoiceSwatch p={p ?? ""} colour={x.colour} /><span>{x.label}</span>
            </button>
          );
        })}
      </div>
      {row && (
        <div style={{ padding: 6, border: "1px solid #d9dce1", borderRadius: 6, background: "#fafbfc" }} data-pattern-chooser="">
          <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 6 }}><b style={{ marginRight: 6 }}>{row.v}</b>{tabBtn("fgdc", "FGDC")}{tabBtn("custom", tr("Custom"))}</div>
          {tab === "fgdc" ? (
            <div>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")} aria-label={tr("Search")} style={{ ...sel, width: "100%", boxSizing: "border-box", marginBottom: 4 }} />
              <div role="listbox" aria-label={tr("Pattern for {code}", { code: row.v })} style={{ maxHeight: 240, overflowY: "auto" }}>
                {!q && item("auto", row.auto, row.auto ? tr("Automatic: {v}", { v: `${row.auto} ${tr(FGDC_PATTERNS[row.auto])}` }) : tr("Automatic: none"), () => pick(null))}
                {!q && item("", null, tr("None (colour only)"), () => pick(""))}
                {PATTERN_GROUPS.map(([g]) => {
                  const cs = hits.filter((c) => groupOfPattern(c) === g);
                  return cs.length ? (
                    <div key={g}>
                      <div style={{ fontWeight: 600, color: "#55606e", margin: "4px 0 2px" }}>{tr(g)}</div>
                      {cs.map((c) => item(String(c), c, `${c} ${tr(FGDC_PATTERNS[c])}`, () => pick(c)))}
                    </div>
                  ) : null;
                })}
                {!hits.length && <div style={{ color: "#65717e" }}>–</div>}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={flexRow}>
                <label style={inl}>{tr("Base")}<select value={r.base} onChange={(e) => set("base", e.target.value)} style={sel}>
                  <option value="hatch">{tr("Hatch")}</option><option value="fgdc">FGDC</option><option value="svg">SVG</option><option value="plain">{tr("Colour")}</option>
                </select></label>
                {r.base === "fgdc" && <select value={r.fgdc ?? ""} aria-label="FGDC" onChange={(e) => set("fgdc", Number(e.target.value))} style={sel}>
                  {r.fgdc == null && <option value="">…</option>}
                  {PATTERN_GROUPS.map(([g]) => <optgroup key={g} label={tr(g)}>{ALL_FGDC.filter((c) => groupOfPattern(c) === g).map((c) => <option key={c} value={c}>{`${c} ${tr(FGDC_PATTERNS[c])}`}</option>)}</optgroup>)}
                </select>}
                {r.base === "hatch" && <>
                  <label style={inl}>{tr("Angle (°)")}<NumberInput min={-180} max={180} value={r.angle ?? 45} onChange={(v) => set("angle", v)} style={{ ...sel, width: 52 }} /></label>
                  <label style={inl}>{tr("Spacing (px)")}<NumberInput min={2} max={40} value={r.spacing ?? 8} onChange={(v) => set("spacing", v)} style={{ ...sel, width: 48 }} /></label>
                  <select value={r.style || "solid"} aria-label={tr("Lines")} onChange={(e) => set("style", e.target.value)} style={sel}>
                    <option value="solid">{tr("Lines")}</option><option value="dash">{tr("Dashed")}</option><option value="none">{tr("No lines")}</option>
                  </select>
                  <label style={inl}><input type="checkbox" checked={!!r.cross} onChange={(e) => set("cross", e.target.checked)} />{tr("Cross")}</label>
                  <label style={inl}><input type="checkbox" checked={!!r.dots} onChange={(e) => set("dots", e.target.checked)} />{tr("Dots")}</label>
                </>}
                {r.base === "svg" && <>
                  <button type="button" className="gs-btn" style={btn} onClick={() => svgFile.current?.click()} title={tr("Shapes only")}>{tr("Import SVG…")}</button>
                  <input ref={svgFile} type="file" accept=".svg,image/svg+xml" style={{ display: "none" }} onChange={(e) => { pickSvg(e.target.files?.[0]); e.target.value = ""; }} />
                  {svgNote && <span role="status" style={{ color: "#a0322a" }}>{svgNote}</span>}
                </>}
              </div>
              <div style={flexRow}>
                {r.base !== "plain" && <span style={inl}>{tr("Lines")}
                  <label style={inl}><input type="checkbox" checked={!r.line} onChange={(e) => set("line", e.target.checked ? null : "#000000")} />{tr("Auto")}</label>
                  {r.line && <input type="color" value={r.line} onChange={(e) => set("line", e.target.value)} aria-label={tr("Lines")} />}
                </span>}
                <span style={inl}>{tr("Fill")}
                  <label style={inl}><input type="checkbox" checked={!r.bg} onChange={(e) => set("bg", e.target.checked ? null : /^#[0-9a-f]{6}$/i.test(row.colour || "") ? row.colour : "#ffffff")} />{tr("Code colour")}</label>
                  {r.bg && <input type="color" value={r.bg} onChange={(e) => set("bg", e.target.value)} aria-label={tr("Fill")} />}
                </span>
                <label style={inl}>{tr("Scale")}<NumberInput min={0.25} max={4} value={r.scale ?? 1} onChange={(v) => set("scale", v)} style={{ ...sel, width: 48 }} /></label>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {recipe ? <RecipeSwatch recipe={recipe} colour={row.colour} w={96} h={48} /> : <span style={{ width: 96, height: 48, display: "inline-block", border: "1px dashed #b9bfc7" }} />}
                <button type="button" className="gs-btn" style={btn} disabled={!recipe} onClick={() => pick(recipe)}>{tr("Apply")}</button>
              </div>
            </div>
          )}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        <button type="button" className="gs-btn" style={btn} onClick={exportSet}>{tr("Export set")}</button>
        <button type="button" className="gs-btn" style={btn} onClick={() => setFile.current?.click()}>{tr("Import set")}</button>
        <input ref={setFile} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(e) => { importSet(e.target.files?.[0]); e.target.value = ""; }} />
        {setNote && <span role="status">{setNote}</span>}
        <span style={{ flex: 1 }} />
        <span>{tr("FGDC patterns (public domain, davenquinn/geologic-patterns)")}</span>
      </div>
    </details>
  );
}
