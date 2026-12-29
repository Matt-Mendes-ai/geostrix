// TASKS.csv #4321 — the user manual: the app's own Help (src/help) rendered to static pages (website/help, website/<lang>/help) and to one book for the PDF.
// Bundled by scripts/build-manual.mjs (esbuild), because the Help is JSX. Nothing here is in the app: it runs at build time, in Node.
// Pure: buildSite() returns every file as text, so the staleness test can compare it with what is on disk.
//
// What is the same in every language: the bodies of the tool pages. In the app they are English for now ("tool names and button labels follow the
// interface's language"), so the manual shows them in English and says so; the areas, the tool titles, the labels of the pictures and the headings come
// from the app's own dictionaries (src/locales) and from scripts/manual/locales (the manual's words). The First steps screens are translated in full.
//
// The site's content-security-policy allows no inline style, so every style="" in the rendered diagrams becomes a class in help.css.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PAGES as ALL_HELP_PAGES } from "../../src/help/content.js";
import { AREA_SHOTS } from "./areaShots.js";
import { FIRST_STEPS, FIRST_STEPS_NEXT } from "../../src/help/guide.js";
import { DIAGRAMS } from "../../src/help/diagrams/index.jsx";
import { HELP_PICTURES, SWATCH } from "../../src/help/diagrams/pictures.jsx";
import { DropPicture } from "../../src/components/DropDiagram.jsx";
import { SECTION_SELECTION_DIAGRAMS } from "../../src/help/diagrams/sectionSelection.jsx"; // TASKS.csv #5208 — the manual's numbered figures (scripts/manual/figures.js)
import { EXAMPLE, SIMPLIFIED, selectionTable, simplifiedSelection, routeCollars } from "../../src/lib/sectionSelectionExample.js";
import { figureNumber, figuresOf } from "./figures.js";
import { t as tr, useDictionary } from "../../src/lib/i18n.js";
import { MACPASS_CREDIT } from "../../src/lib/sampleCredits.js";
import appCss from "../../src/styles/app.css";
import tmplCss from "./help.css";
import es from "../../src/locales/es.json";
import pt from "../../src/locales/pt.json";
import fr from "../../src/locales/fr.json";
import ar from "../../src/locales/ar.json";
import mes from "./locales/es.json";
import mpt from "./locales/pt.json";
import mfr from "./locales/fr.json";
import mar from "./locales/ar.json";
import { TUTORIALS } from "./tutorials.js";
import helpJs from "./help-client.txt";

// TASKS.csv #4423 — three overlapping starts become one: the manual's start page and the tutorials replace the in-app First steps, "Using GeoStrix Help" (the
// pane, the ? button and F1 do nothing on a web page) and First project (the ground of tutorials 1 and 2). They stay in the app.
export const WEB_HIDDEN = new Set(["first-steps", "help-start", "first-project"]);
export const PAGES = ALL_HELP_PAGES.filter((p) => !WEB_HIDDEN.has(p.id));

// code: the app's language code; dir: the folder on the site; html: <html lang>
export const LANGS = [
  { code: "en", dir: "", html: "en", name: "English", flag: "ca.svg", short: "EN", rtl: false },
  { code: "es", dir: "es", html: "es", name: "Español", flag: "mx.png", short: "ES", rtl: false },
  { code: "pt", dir: "pt-br", html: "pt-BR", name: "Português (Brasil)", flag: "br.svg", short: "PT", rtl: false },
  { code: "fr", dir: "fr", html: "fr", name: "Français", flag: "fr.svg", short: "FR", rtl: false },
  { code: "ar", dir: "ar", html: "ar", name: "العربية", flag: "sa.svg", short: "AR", rtl: true },
];
const APP = { en: null, es, pt, fr, ar }, MAN = { en: {}, es: mes, pt: mpt, fr: mfr, ar: mar };
const SITE = "https://geostrix.com";
const PDF_ICON = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M12 11v6m-3-3 3 3 3-3"/></svg>`;
const PDF_BASE = "https://github.com/Matt-Mendes-ai/geostrix/releases/latest/download/"; // release assets, not files in the repository (scripts/build-manual.mjs --pdf --out; TASKS.csv #4428)
// The two parts of the manual and the whole book, as published with v0.2.26; the sizes are those of that release (they are in the labels, so a reader knows what a download costs).
export const PDFS = [
  { file: "GeoStrix-Getting-Started.pdf", label: "Getting Started (PDF, English, 5.5 MB)" },
  { file: "GeoStrix-Reference.pdf", label: "Reference (PDF, English, 1.9 MB)" },
  { file: "GeoStrix-User-Manual.pdf", label: "Full manual (PDF, English, 6.9 MB)" },
].map((p) => ({ ...p, url: PDF_BASE + p.file }));

// ---- words ---------------------------------------------------------------------------------------------------------------------------------
let cur = LANGS[0];
const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);
// the manual's own words first, then the app's dictionary (through tr), else the English itself
const missing = new Set(); // "es: English text" for each manual string without a translation (test/manual4321.test.mjs wants none)
export const missingTranslations = () => [...missing].sort();
const mt = (key, v) => {
  if (cur.code !== "en" && MAN[cur.code][key] == null && !APP[cur.code]?.[key]) missing.add(`${cur.code}: ${key}`);
  return fill(MAN[cur.code][key] ?? tr(key), v);
};
const setLang = (L) => { cur = L; useDictionary(L.code, APP[L.code]); };

// ---- links ---------------------------------------------------------------------------------------------------------------------------------
const base = (L) => (L.dir ? `/${L.dir}` : "");
const helpUrl = (L, file = "") => `${base(L)}/help/${file}`;
export const slugOf = (area) => area.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// TASKS.csv #4424 — the areas as the app's tabs are: Getting started, then the Basic tabs (StrixViewer, Maps, Layout), then the Advanced ones
const AREA_ORDER = ["Getting started", "StrixViewer", "Maps", "Layout", "Geological Mapping", "3D Modelling", "Geochem", "Geophysics", "Targeting"];
const BASIC = new Set(["StrixViewer", "Maps", "Layout"]);
const AREAS = [...new Set(PAGES.map((p) => p.area))].sort((a, b) => (AREA_ORDER.indexOf(a) + 1 || 99) - (AREA_ORDER.indexOf(b) + 1 || 99));
const areaOfPage = new Map(PAGES.map((p) => [p.id, p.area]));
const pagesOf = (area) => PAGES.filter((p) => p.area === area);
// TASKS.csv #4325 — one page per tool: /help/<area>/<tool>.html (the area page is its index: /help/<area>.html)
const areaUrl = (L, area) => helpUrl(L, `${slugOf(area)}.html`);
const toolFile = (id) => `${slugOf(areaOfPage.get(id))}/${id}.html`;
const pageUrl = (L, id) => helpUrl(L, toolFile(id));

// ---- styles: inline style="" -> a class in help.css ------------------------------------------------------------------------------------------
const styles = new Map(); // css text -> class name
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
function classify(html) {
  return html.replace(/<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)(\s*\/?)>/g, (m, tag, attrs, end) => {
    if (!/\sstyle="/.test(attrs)) return m;
    let css = "", cls = "";
    const rest = attrs.replace(/\sstyle="([^"]*)"/, (_, c) => { css = unesc(c); return ""; }).replace(/\sclass="([^"]*)"/, (_, c) => { cls = c; return ""; });
    if (!css) return `<${tag}${cls ? ` class="${cls}"` : ""}${rest}${end}>`;
    let name = styles.get(css);
    if (!name) { name = `s${hash(css)}`; styles.set(css, name); }
    return `<${tag} class="${cls ? `${cls} ` : ""}${name}"${rest}${end}>`;
  });
}
const rootVars = () => { // the app's design tokens, as help.css needs them (colours, shadows, text sizes)
  const out = [];
  for (const m of appCss.matchAll(/:root\s*\{([^}]*)\}/g)) for (const d of m[1].matchAll(/(--(?:color|shadow|font-size|tier|fig)[\w-]*)\s*:\s*([^;]+);/g)) out.push(`  ${d[1]}: ${d[2].trim()};`);
  return out;
};
const helpCss = () => {
  const rules = [...styles].map(([css, name]) => [name, css]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([name, css]) => `.manual .${name} { ${css}; }`);
  return tmplCss.replace(/\r\n/g, "\n").replace("/*TOKENS*/", `:root {\n${rootVars().join("\n")}\n}`).replace("/*STYLES*/", rules.join("\n"));
};

// ---- the diagrams, as the Help draws them ----------------------------------------------------------------------------------------------------
function Picture({ picture, pid }) {
  if (!picture) return null;
  if (picture.help && HELP_PICTURES[picture.help]) {
    const P = HELP_PICTURES[picture.help];
    return (
      <figure className="fig" data-help-picture={picture.help}>
        <div role="img" aria-label={T(picture.alt)} dir="ltr"><P.Pic id={`hp${pid}`} /></div>
        <figcaption className="legend">{P.legend.map(([kind, label]) => <span key={label}><i aria-hidden="true" style={SWATCH[kind]} />{tr(label)}</span>)}</figcaption>
      </figure>
    );
  }
  if (picture.diagram && DIAGRAMS[picture.diagram]) { const D = DIAGRAMS[picture.diagram]; return <figure className="fig" role="img" aria-label={T(picture.alt)}><D /></figure>; }
  const drops = (picture.drop || []).slice(0, 2);
  if (!drops.length) return null;
  return <figure className="fig drops" role="img" aria-label={T(picture.alt)} dir="ltr">{drops.map((d) => <DropPicture key={d} picture={d} />)}</figure>;
}

// ---- the numbered figures (TASKS.csv #5208) -------------------------------------------------------------------------------------------------
// Figure N: the drawing (vector, real text; the page's alt describes it), a caption with the method, the units and the source, and the table the drawing comes from, so a reader can
// reproduce it. Every number in the words and the table is the engine's answer for the example's data (src/lib/sectionSelectionExample.js), never typed.
const num = (v) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(1)));
function figureText(f) {
  const ex = f.example === "EXAMPLE" ? EXAMPLE : SIMPLIFIED, c = ex.centre, geo = { e: c.e, n: c.n, az: ex.azimuth, len: ex.length, buf: ex.buffer };
  if (f.simplified) {
    const sel = simplifiedSelection(ex), inN = sel.filter((s) => s.inside).length;
    return {
      title: mt("The simplified case: six vertical holes"),
      alt: mt("Plan of six vertical holes beside a straight section line from A to B with a {buf} m buffer either side. Each hole carries its distance to the line. {k} holes are on the section; {m} are not.", { ...geo, k: inN, m: sel.length - inN }),
      paras: [
        mt("Simplified example, for vertical holes only. A vertical hole has one position, so the distance from its collar to the straight section line decides: within ±{buf} m, it is on the section. {k} of {total} holes are.", { ...geo, k: inN, total: sel.length }),
        mt("This test cannot say whether the trace of an angled hole enters a section (hole H5 in Figure {fig}): GeoStrix tests the whole trace.", { fig: figureNumber("section-selection") }),
        mt("Section centre E {e} m, N {n} m, azimuth {az}°, length {len} m, buffer ±{buf} m. Local grid in metres, north up. Made-up data, no real project."),
      ].map((t) => t.replace(/\{(\w+)\}/g, (m, k) => (k in geo ? geo[k] : m))),
      source: mt("Source: example made for this manual."),
      rows: sel.map((s) => ({ id: s.id, e: s.collar.x, n: s.collar.y, offset: s.offset, inside: s.inside })),
    };
  }
  const rows = selectionTable(ex), inRows = rows.filter((r) => r.inside), h5 = rows.find((r) => r.id === "H5");
  return {
    title: mt("Which holes are on a section"),
    alt: mt("Plan of seven holes and a section line from A to B with a {buf} m buffer either side, rounded past A and B. Holes {inIds} are on the section; {outIds} are not. H5 starts outside the buffer, but its trace crosses it.", { ...geo, inIds: inRows.map((r) => r.id).join(", "), outIds: rows.filter((r) => !r.inside).map((r) => r.id).join(", ") }),
    paras: [
      mt("A hole is on the section when any part of its trace is within the buffer of the section line. The buffer is measured to the line from A to B, so it is rounded past each end."),
      mt("Hole H5's collar is {off} m north of the line, but its trace is inside the buffer from {f} to {t} m down the hole, so it is on the section. {k} of {total} holes are."),
      mt("Section centre E {e} m, N {n} m, azimuth {az}°, length {len} m, buffer ±{buf} m. Local grid in metres, north up. Made-up data, no real project."),
    ].map((t) => t.replace(/\{(\w+)\}/g, (m, k) => ({ ...geo, off: num(Math.abs(h5.offset)), f: num(h5.runs[0][0]), t: num(h5.runs[0][1]), k: inRows.length, total: rows.length })[k] ?? m)),
    source: mt("Source: example made for this manual. The rule is the one the section window applies. To reproduce: StrixViewer > Sections > Section by coordinates with the centre, azimuth and length above, then set Buffer ± to {buf}.", geo),
    rows,
  };
}
// TASKS.csv #5227 — the worked example of the whole route: Figure 1's holes typed as one collar table, six steps to the PDF, and the section they make, drawn from the same data
function RouteFigure({ f }) {
  const D = SECTION_SELECTION_DIAGRAMS[f.diagram], n = figureNumber(f.id), rows = routeCollars(EXAMPLE), ex = EXAMPLE;
  const inIds = selectionTable(ex).filter((r) => r.inside).map((r) => r.id).join(", ");
  const v = { e: ex.centre.e, n: ex.centre.n, az: ex.azimuth, len: ex.length, buf: ex.buffer, ids: inIds, fig: figureNumber("section-selection") };
  const title = mt("From drilling data to a section PDF");
  const steps = [
    mt("Type the table below into a .csv file and add it with Add data, as collars in a local grid.", v),
    mt("StrixViewer > Sections > Section by coordinates: centre E {e}, N {n}, azimuth {az}°, length {len} m.", v),
    mt("Set Buffer ± to {buf}. The section holds {ids}, as in Figure {fig}.", v),
    mt("In the Section window, press Snapshot to Layout.", v),
    mt("Layout names the page the section landed on. Back to section returns to it.", v),
    mt("Press Export PDF and choose where to save. Cancel saves nothing and keeps the page.", v),
  ];
  return (
    <figure className="fig numbered" id={`fig-${f.id}`}>
      <ol className="walk">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      <div role="img" aria-label={mt("The section to expect, looking north: holes {ids}, with elevation and distance in metres.", v)}><D /></div>
      <figcaption className="cap"><b>{mt("Figure {n}", { n })}.</b> <b>{title}.</b> {mt("Looking north, no vertical exaggeration. Local grid in metres. Made-up data, no real project.")} <i>{mt("Source: example made for this manual.")}</i></figcaption>
      <div className="tablewrap"><table className="figdata">
        <caption>{mt("Data for Figure {n}", { n })}</caption>
        <thead><tr>{Object.keys(rows[0]).map((k) => <th scope="col" key={k} lang="en" dir="ltr">{k}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.hole_id}><th scope="row">{r.hole_id}</th>{Object.values(r).slice(1).map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody>
      </table></div>
    </figure>
  );
}

function ManualFigure({ f }) {
  if (f.route) return <RouteFigure f={f} />;
  const D = SECTION_SELECTION_DIAGRAMS[f.diagram], n = figureNumber(f.id), t = figureText(f);
  const yes = mt("Yes"), no = mt("No");
  return (
    <figure className="fig numbered" id={`fig-${f.id}`}>
      <div role="img" aria-label={t.alt}><D /></div>
      <figcaption className="cap"><b>{mt("Figure {n}", { n })}.</b> <b>{t.title}.</b>{t.paras.map((p, i) => <React.Fragment key={i}> {p}</React.Fragment>)} <i>{t.source}</i></figcaption>
      <div className="tablewrap"><table className="figdata">
        <caption>{mt("Data for Figure {n}", { n })}</caption>
        <thead><tr><th scope="col">{mt("Hole")}</th><th scope="col">{mt("Collar E (m)")}</th><th scope="col">{mt("Collar N (m)")}</th><th scope="col">{mt("Offset from the line (m, + is left of A to B)")}</th>{!f.simplified && <th scope="col">{mt("Inside the buffer (m down the hole)")}</th>}<th scope="col">{mt("On the section")}</th></tr></thead>
        <tbody>{t.rows.map((r) => <tr key={r.id}><th scope="row">{r.id}</th><td>{r.e}</td><td>{r.n}</td><td>{num(r.offset)}</td>{!f.simplified && <td>{r.runs.length ? r.runs.map(([a, b]) => `${a}–${b}`).join(", ") : "—"}</td>}<td>{r.inside ? yes : no}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}

// TASKS.csv #4321 — a screenshot the page names (`shot`, src/help/content.js): the image links to its full-size file, so a phone can open it larger
export const shotsOf = (p) => [].concat(p.shot || []);
// an area's own screenshot (scripts/manual/areaShots.js, TASKS.csv #4406), under its heading on the area page and in the PDF chapter
export const areaShotHtml = (area) => (AREA_SHOTS[area] ? render(<Shots shots={[AREA_SHOTS[area]]} />) : "");
function Shots({ shots }) {
  return <>{shots.map((s) => <figure className="shot" key={s.src}><a href={shotPath(s.src)}><img src={shotPath(s.src)} alt={mt(s.alt)} loading="lazy" decoding="async" /></a></figure>)}</>;
}

// ---- one tool page -------------------------------------------------------------------------------------------------------------------------
const EN = { lang: "en", dir: "auto" };
// TASKS.csv #4426 — the in-view layer of a tool page (the line, the cautions, the key settings' gists, the steps, the pictures' alts) is translated when the manual's
// locale has the sentence; any other text stays English and says so (lang="en"). Control names are never translated: the screenshots show the English interface.
const tv = (s) => (cur.code === "en" ? undefined : MAN[cur.code]?.[s]);
const T = (s) => tv(s) ?? s;
const A = (s) => (tv(s) === undefined ? EN : {});
function Related({ ids, L }) {
  const list = (ids || []).filter((id) => areaOfPage.has(id));
  if (!list.length) return null;
  const titleOf = (id) => PAGES.find((p) => p.id === id)?.title || id;
  return <p className="related"><b>{mt("Related pages")}:</b> {list.map((id, i) => <React.Fragment key={id}>{i ? " · " : ""}<a href={pageUrl(L, id)}>{tr(titleOf(id))}</a></React.Fragment>)}</p>;
}
// TASKS.csv #4324 — a tool as the Help card shows it (src/help/CardPage.jsx): the line, the picture, the cautions, "Use instead", the key settings with their
// gist, the steps; then closed folds for the rest, each with its count. Nothing is dropped. The book (PDF) opens the folds (buildBook).
function Fold({ name, summary, children }) { return <details className="fold" data-fold={name}><summary>{summary}</summary>{children}</details>; }
function ToolPage({ p, L, headingTag = "h2", part }) {
  const H = headingTag;
  const card = part !== "detail", folds = part !== "card"; // TASKS.csv #4428 — the guide prints the card, the reference the folds; the website and the one-book PDF print both
  const fields = p.fields || [], warnings = p.warnings || [];
  const keys = (p.keys || []).map((name) => fields.find((f) => f.name === name)).filter(Boolean);
  const sample = p.howto?.sample && !/^(any|your own)/i.test(p.howto.sample) ? p.howto.sample : null;
  const steps = p.howto?.steps || [], strip = p.strip || [];
  const howHead = sample ? tr("How to: on the {sample} sample", { sample }) : tr("How to");
  return (
    <section id={p.id} className="tool" data-tool={p.id}>
      <H>{tr(p.title)}</H>
      {card && p.tutorial && (() => { const t = TUTORIALS.find((x) => x.id === p.tutorial), n = TUTORIALS.indexOf(t) + 1; return <p className="newhere">{mt("New here?")} <a href={tutUrl(L, t)}>{mt("Tutorial {n}", { n })}: {mt(t.title)}</a></p>; })()}{/* TASKS.csv #4501 */}
      {p.guide ? (card && <FirstSteps />) : (<>
        {part === "detail" && p.where && <p className="where" {...EN}>Where: {p.where}</p>}
        {card && <><div>
          <p className="line" {...A(p.line || p.summary)}>{T(p.line || p.summary)}</p>
          {p.where && <p className="where" {...EN}>Where: {p.where}</p>}{/* TASKS.csv #4370 */}
        </div>
        <Picture picture={p.picture} pid={p.id} />
        <Shots shots={shotsOf(p)} />
        {p.cautions?.length > 0 && <ul className="cautions">{p.cautions.map((c, i) => <li key={i} {...A(c)}>{T(c)}</li>)}</ul>}
        {p.instead?.length > 0 && <p className="instead"><b>{tr("Use instead")}:</b> {p.instead.map((x, i) => <React.Fragment key={i}>{i ? " · " : ""}<span {...A(x.text)}>{T(x.text)} → {x.page && areaOfPage.has(x.page) ? <a href={pageUrl(L, x.page)}>{tr(x.to)}</a> : tr(x.to)}</span></React.Fragment>)}</p>}
        {keys.length > 0 && (<>
          <h3 className="keys-head">{mt("Key settings")}</h3>
          <dl className="keys">{keys.map((f) => <div key={f.name}><dt {...EN}>{f.name}</dt><dd {...A(f.gist)}>{T(f.gist)}</dd></div>)}</dl>
        </>)}
        {p.typical?.length > 0 && (<><h3 className="keys-head">{tr("Typical values")}</h3>{p.typical.map((s) => <p key={s}>{tr(s)}</p>)}</>)}{/* #5516 */}
        {[].concat(p.figure || []).map((f, i) => <Picture key={i} picture={f} pid={`${p.id}f${i}`} />)}
        {figuresOf(p.id).map((f) => <ManualFigure key={f.id} f={f} />)}{/* TASKS.csv #5208 — the numbered figures of the manual (not in the in-app Help) */}
        {strip.length > 0
          ? <ol className="strip">{strip.map((s, i) => <li key={i} {...A(s)}>{T(s)}</li>)}</ol>
          : steps.length > 0 && (<><h3 className="keys-head">{howHead}</h3><ol className="walk">{steps.map((s, i) => <li key={i} {...A(s)}>{T(s)}</li>)}</ol></>)}
        </>}
        {folds && <>
        {p.line && p.summary && <Fold name="more" summary={mt("What it does")}><div {...EN}><p>{p.summary}</p>{p.more && <p>{p.more}</p>}</div></Fold>}
        {!p.line && p.more && <div {...EN}><p>{p.more}</p></div>}
        {fields.length > 0 && (
          <Fold name="settings" summary={tr("All settings ({n})", { n: fields.length })}>
            <dl className="fields">{fields.map((f, i) => (
              <div key={i} {...EN}><dt>{f.name}</dt><dd>{f.what}{f.choose && <span className="choose"> <b>{tr("How to choose:")}</b> {f.choose}</span>}{f.more && <span className="more"> {f.more}</span>}</dd></div>
            ))}</dl>
          </Fold>
        )}
        {warnings.length > 0 && (
          <Fold name="messages" summary={tr("Messages ({n})", { n: warnings.length })}>
            <p className="note">{tr("The names and numbers in a message are examples.")}</p>
            {warnings.map((w, i) => (
              <blockquote key={i} className="message" {...EN}>
                <p className="says">“{w.says}”</p>
                {w.means && <p>{w.means}</p>}
                {w.do && <p><b>{tr("What to do:")}</b> {w.do}</p>}
                {w.more && <p className="more">{w.more}</p>}
              </blockquote>
            ))}
          </Fold>
        )}
        {(p.when || p.needs || p.result) && <Fold name="learn" summary={tr("When to use it")}>{[["when", "When to use it"], ["needs", "Needs"], ["result", "You get"]].map(([k, h]) => p[k] && <p key={k} {...EN}><b>{tr(h)}:</b> {p[k]}</p>)}</Fold>}{/* TASKS.csv #5215 */}
        {p.notFor?.length > 0 && <Fold name="notfor" summary={tr("What it is not")}><ul {...EN}>{p.notFor.map((s, i) => <li key={i}>{s}</li>)}</ul></Fold>}
        {strip.length > 0 && steps.length > 0 && <Fold name="howto" summary={howHead}><ol className="walk">{steps.map((s, i) => <li key={i} {...A(s)}>{T(s)}</li>)}</ol></Fold>}
        </>}
      </>)}
      <Related ids={p.related} L={L} />
    </section>
  );
}
// the First steps guide, as its own screens
function FirstSteps() {
  return (
    <ol className="screens">
      {FIRST_STEPS.map((s, i) => {
        const D = DIAGRAMS[s.diagram];
        return (
          <li key={i}>
            <h3>{tr(s.title)}</h3>
            {D && <figure className="fig" role="img" aria-label={tr(s.alt)}><D /></figure>}
            <p>{tr(s.text)}</p>
            {s.credit === "macpass" && <p className="note" lang="en" dir="auto">{MACPASS_CREDIT}</p>}
          </li>
        );
      })}
    </ol>
  );
}

// ---- the tutorials -------------------------------------------------------------------------------------------------------------------------
const TUT_SLUG = (t) => `tutorial-${t.id}`;
const tutUrl = (L, t) => helpUrl(L, `${TUT_SLUG(t)}.html`);
export const shotPath = (name) => `/help/img/${name}`;
function Tutorial({ t, L, i }) {
  const tt = (k) => mt(k);
  return (
    <article className="tutorial" id={t.id}>
      <h1>{mt("Tutorial {n}", { n: i + 1 })}: {tt(t.title)}</h1>
      <p className="lead">{tt(t.lead)}</p>
      <dl className="strip3">
        <div><dt>{mt("You need")}</dt><dd>{tt(t.need)}</dd></div>
        <div><dt>{mt("Time")}</dt><dd>{mt("About {n} minutes", { n: t.minutes })}</dd></div>
        <div><dt>{mt("You get")}</dt><dd><a href={shotPath(t.get.shot)}><img src={shotPath(t.get.shot)} alt={tt(t.get.alt || t.steps.find((x) => x.shot === t.get.shot)?.alt)} loading="lazy" decoding="async" /></a><span>{tt(t.get.text)}</span></dd></div>
      </dl>
      <ol className="steps2">
        {t.steps.map((s, k) => (
          <li key={k}>
            <p>{tt(s.text)}</p>
            {s.file && <p className="download"><a className="btn" href={`/help/${s.file.href}`}>{tt(s.file.label)}</a></p>}
            {s.shot && <figure className="shot"><a href={shotPath(s.shot)}><img src={shotPath(s.shot)} alt={tt(s.alt || s.text)} loading="lazy" decoding="async" /></a></figure>}
          </li>
        ))}
      </ol>
      {t.done && <p className="done">{tt(t.done)}</p>}
      {t.credit && <p className="note credit"><b>{mt("Data credit")}.</b> <span lang="en" dir="auto">{t.credit}</span></p>}
      <p className="pager">{i > 0 && <a href={tutUrl(L, TUTORIALS[i - 1])}>← {mt("Previous tutorial")}</a>}{i > 0 && i < TUTORIALS.length - 1 ? " · " : ""}{i < TUTORIALS.length - 1 && <a href={tutUrl(L, TUTORIALS[i + 1])}>{mt("Next tutorial")} →</a>}</p>
      <Related ids={t.related} L={L} />
    </article>
  );
}

// ---- the shell: the site's own header and footer, from its contact page ------------------------------------------------------------------------
const contactOf = (L, read) => read(L.dir ? `website/${L.dir}/contact.html` : "website/contact.html");
function chrome(L, read) {
  const html = contactOf(L, read);
  const norm = (s) => s.replace(/(src|href)="(?!https?:|\/|#|mailto:)/g, `$1="/`);
  const nav = /<nav>([\s\S]*?)<\/nav>/.exec(html)[1].replace(/\saria-current="page"/g, "");
  const brand = /<a class="brand"[\s\S]*?<\/a>/.exec(html)[0];
  const foot = /<footer class="site">[\s\S]*?<\/footer>/.exec(html)[0];
  return { nav: norm(nav), brand: norm(brand), foot: norm(foot), html };
}
const langSwitch = (L, file) => LANGS.map((x) => `<a href="${helpUrl(x, file)}" hreflang="${x.html}" lang="${x.html}"${x === L ? ' aria-current="true"' : ""} title="${x.name}"><img class="flag" src="/img/flags/${x.flag}" width="20" height="15" alt=""><span class="code">${x.short}</span></a>`).join("\n        ");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// TASKS.csv #4326 — the search box: drawn only when /help/help.js runs (the page adds class "js"); without it the area pages list every tool
const searchBox = (L) => `<div class="search" data-index="${helpUrl(L, "search-index.json")}" data-empty="${esc(mt("No tool matches."))}">
          <input type="search" placeholder="${esc(mt("Search the manual"))}" aria-label="${esc(mt("Search the manual"))}" autocomplete="off" spellcheck="false">
          <ul class="results" hidden></ul>
        </div>`;

function shell(L, read, { file, title, description, body, side }) {
  const c = chrome(L, read);
  const alt = LANGS.map((x) => `  <link rel="alternate" hreflang="${x.html}" href="${SITE}${helpUrl(x, file)}">`).join("\n");
  return `<!doctype html>
<html lang="${L.html}"${L.rtl ? ' dir="rtl"' : ""}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#1f2a33">
  <title>${esc(title)} — GeoStrix</title>
  <meta name="description" content="${esc(description)}">
  <link rel="icon" type="image/png" href="/favicon.png">
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/help/help.css">
  <script src="/help/help.js" defer></script>
${alt}
  <link rel="alternate" hreflang="x-default" href="${SITE}${helpUrl(LANGS[0], file)}">
</head>
<body class="manual">
  <a class="skip" href="#main">${esc(mt("Skip to content"))}</a>
  <header class="site">
    <div class="wrap">
      ${c.brand}
      <nav>${c.nav}</nav>
      <div class="lang" role="navigation" aria-label="Language / Idioma">
        ${langSwitch(L, file)}
      </div>
    </div>
  </header>

  <main id="main">
    <div class="wrap help">
      <aside class="side" aria-label="${esc(mt("Contents"))}">
        ${searchBox(L)}
        <div class="side-full">${side}</div>
        <details class="side-fold"><summary>${esc(mt("Contents"))}</summary>${side}</details>
      </aside>
      <div class="body">
${body}
      </div>
    </div>
  </main>

  ${c.foot}
</body>
</html>
`;
}

// current: "index" | a tutorial id | an area name; tool: the tool's id when one is open (its area's tools are listed under it, and only then)
function sideNav(L, current, tool) {
  const a = (href, text, key, cls) => `<li${cls ? ` class="${cls}"` : ""}><a href="${href}"${key === current || key === tool ? ' aria-current="page"' : ""}>${esc(text)}</a></li>`;
  const area = (x) => {
    const open = x === current;
    return a(areaUrl(L, x), tr(x), x) + (open ? `<li class="sub"><ul>${pagesOf(x).map((p) => a(pageUrl(L, p.id), tr(p.title), p.id)).join("")}</ul></li>` : "");
  };
  return `<p class="side-head"><a href="${helpUrl(L)}"${current === "index" ? ' aria-current="page"' : ""}>${esc(mt("User manual"))}</a></p>
<p class="side-head">${esc(mt("Tutorials"))}</p>
<ol>${TUTORIALS.map((t) => a(tutUrl(L, t), mt(t.title), t.id)).join("")}</ol>
<p class="side-head">${esc(mt("Tools, by area"))}</p>
<ul>${[AREAS[0]].map(area).join("")}${a(helpUrl(L, TERMS_FILE), mt("Coming from other software"), "terms")}</ul>
<p class="side-tier basic">${esc(mt("Basic"))}</p>
<ul>${AREAS.filter((x) => BASIC.has(x)).map(area).join("")}</ul>
<p class="side-tier adv">${esc(mt("Advanced"))}</p>
<ul>${AREAS.filter((x) => x !== AREAS[0] && !BASIC.has(x)).map(area).join("")}</ul>`;
}
const englishNotice = (L) => (L.code === "en" ? "" : `<p class="notice-en">${esc(mt("A tool's card and steps are in your language. The detail behind the folds is in English for now. Control names stay in English, as the screens do."))}</p>`);

// ---- the pages -----------------------------------------------------------------------------------------------------------------------------
// TASKS.csv #4330 — the start page: the six steps as one picture (each box opens the tutorial that teaches it), three ways in, the tutorials, the nine areas as cards
// the in-app First steps (src/help/guide.js, #4574): its six screens, each linked to the tutorial it names; FIRST_STEPS_NEXT (the model guide) is the line under them
const SIX = FIRST_STEPS.map((x) => { const id = x.tutorial || "sections-and-layout"; /* Export has no tutorial of its own: tutorial 4 ends with Export PDF */ return [x.title, String(TUTORIALS.findIndex((t) => t.id === id) + 1), id]; });
export const TERMS_FILE = "coming-from-other-software.html";
function indexBody(L) {
  const tutOf = (id) => TUTORIALS.find((t) => t.id === id);
  return `<h1>${esc(mt("User manual"))}</h1>
<p class="lead">${esc(mt("How to use GeoStrix, step by step, and what every tool does. It is made from the Help inside GeoStrix (press F1), so the two always agree."))}</p>
<p class="guide-pdf"><a class="btn primary" href="${PDFS[2].url}">${PDF_ICON}${esc(mt("User guide (PDF)"))}</a> <span>${esc(mt("In English, 7 MB"))}</span></p>
${searchBox(L)}
${englishNotice(L)}
<ol class="six" aria-label="${esc(mt("Six steps"))}">${SIX.map(([label, n, id]) => `<li><a href="${tutUrl(L, tutOf(id))}"><b>${esc(mt(label))}</b><span>${esc(mt("Tutorial {n}", { n }))}</span></a></li>`).join("")}</ol>
<p class="next"><a href="${tutUrl(L, TUTORIALS.find((t) => t.id === FIRST_STEPS_NEXT.tutorial))}">${esc(tr(FIRST_STEPS_NEXT.text))}</a></p>
<ul class="ways">
<li><a href="${tutUrl(L, TUTORIALS[0])}"><b>${esc(mt("New to GeoStrix"))}</b><span>${esc(mt("Start with tutorial 1: install GeoStrix and open a sample."))}</span></a></li>
<li><a href="${helpUrl(L, TERMS_FILE)}"><b>${esc(mt("Coming from other software"))}</b><span>${esc(mt("What things are called here, and where they are."))}</span></a></li>
<li><a href="#tools"><b>${esc(mt("Look up a tool"))}</b><span>${esc(mt("Search above, or pick an area below."))}</span></a></li>
</ul>
<h2>${esc(mt("Tutorials"))}</h2>
<ol class="cards">${TUTORIALS.map((t) => `<li><a href="${tutUrl(L, t)}">${esc(mt(t.title))}</a><span>${esc(mt(t.lead))}</span></li>`).join("")}</ol>
<h2 id="tools">${esc(mt("Tools, by area"))}</h2>
<ul class="areacards">${AREAS.map((area) => `<li class="${area === AREAS[0] ? "start" : BASIC.has(area) ? "basic" : "adv"}"><a href="${areaUrl(L, area)}"><b>${esc(tr(area))}</b><span>${esc(mt(pagesOf(area).length === 1 ? "{n} tool" : "{n} tools", { n: pagesOf(area).length }))}</span></a></li>`).join("")}</ul>
<p class="actions">${PDFS.map((f, i) => `<a class="${i < 2 ? "btn primary" : "btn"}" href="${f.url}">${esc(mt(f.label))}</a>`).join(" ")}</p>`;
}

// TASKS.csv #4331 — what things are called here. The middle column holds general industry words only; no other program's menu names are claimed
// (a user of each program should check them before any are added); TASKS.csv #5116 adds Minex's own words (boreholes, seams, horizons) and one paragraph on what GeoStrix reads. Columns 1 and 2 are the manual's words (scripts/manual/locales); column 3 is a link.
const TERMS = [
  ["Load a drillhole database", "Collars, survey, assays: a drillhole database (boreholes in Minex)", "import-drillholes"],
  ["Add rock or alteration logs", "Interval table, lithology log", "import-drillholes"],
  ["See the project in 3D", "3D scene, 3D view", "view-basics"],
  ["Cut a vertical slice", "Cross-section, slice", "section-window"],
  ["Plot one hole's log", "Strip log, downhole log", "view-basics"],
  ["Join samples into longer intervals", "Composites", "downhole-compositing"],
  ["List the best intersections", "Intercept table", "best-intercepts"],
  ["Limit the effect of very high grades", "Top cut, capping", "grade-estimation"],
  ["Draw a shape around grade above a cut-off", "Isosurface, grade shell, wireframe", "grade-shell"],
  ["Fill blocks with grades", "Grade estimate, block model", "grade-estimation"],
  ["Model rock units", "Geological model, implicit model", "guided-model"],
  ["Model layered units, such as seams", "Stratigraphic model; seams and horizons in Minex", "stratigraphic-stack"],
  ["Add terrain and map layers", "Basemap, imagery, GIS layers", "terrain"],
  ["Print a page", "Plot layout, plot sheet", "layout"],
  ["Hand the model to another program", "Export: OMF, CSV, DXF", "export-formats"],
  ["Choose where to drill next", "Targeting, prospectivity", "evidence-overlay"],
];
function termsBody(L) {
  return `<h1>${esc(mt("Coming from other software"))}</h1>
<p class="lead">${esc(mt("The same job has different names in different programs. Here is what the jobs are called, and where each one is in GeoStrix."))}</p>
<div class="tablewrap"><table class="terms"><thead><tr><th scope="col">${esc(mt("You want to…"))}</th><th scope="col">${esc(mt("Often called"))}</th><th scope="col">${esc(mt("In GeoStrix"))}</th></tr></thead>
<tbody>${TERMS.map(([want, called, id]) => `<tr><th scope="row">${esc(mt(want))}</th><td>${esc(mt(called))}</td><td><a href="${pageUrl(L, id)}">${esc(tr(areaOfPage.get(id)))} › ${esc(tr(PAGES.find((p) => p.id === id).title))}</a></td></tr>`).join("")}</tbody></table></div>
<p>${esc(mt("From Minex: GeoStrix does not read Minex project files. Bring boreholes across as CSV tables (collars, survey and logs with Add data; assays with Import assays) and surfaces or wireframes as DXF or OBJ (Import solid). Coordinates are used as they are."))}</p>
<p class="note">${esc(mt("The middle column uses general words. Other programs may use their own names for the same job."))}</p>`;
}
const render = (el) => classify(renderToStaticMarkup(el));

// TASKS.csv #4325 — an area page is the index of its tools: a card each (its picture, title and line), in the order of the pages. A card's id is the tool's id,
// so an old link, /help/<area>.html#<tool>, still lands on it (help.js opens the tool's page from it).
// TASKS.csv #4484 — the words a Targeting reader meets, in one line each (web and PDF only, not in the app's Help); shown under the Targeting tool cards
const GLOSSARY = { Targeting: [
  ["Membership", "How strongly one layer says a cell is a target, from 0 to 1."],
  ["Fuzzy AND / OR", "AND takes the lowest membership, so every layer must agree; OR takes the highest, so one layer is enough."],
  ["Weights of evidence", "A measure of how much more often known occurrences sit on a layer than elsewhere."],
  ["Posterior", "The chance of an occurrence in a cell once the evidence is counted; it needs known occurrences."],
  ["P10 / P50 / P90", "Low, middle and high outcomes: one run in ten falls below the P10 and one in ten above the P90."],
  ["Variogram", "How quickly two samples stop resembling each other as they get further apart."],
] };
export const glossaryHtml = (area) => (GLOSSARY[area] ? `<h2>${esc(mt("Words used here"))}</h2>
<dl class="glossary">${GLOSSARY[area].map(([w, d]) => `<div><dt>${esc(mt(w))}</dt><dd>${esc(mt(d))}</dd></div>`).join("")}</dl>` : "");
function areaBody(L, area, pages) {
  return `<h1>${esc(tr(area))}</h1>${englishNotice(L)}
${areaShotHtml(area)}
<ul class="toolcards" data-area-index>${pages.map((p) => `<li id="${p.id}">${render(<Picture picture={p.picture} pid={`c${p.id}`} />)}<a class="card-title" href="${pageUrl(L, p.id)}">${esc(tr(p.title))}</a><span lang="en" dir="auto">${esc(p.line || p.summary || "")}</span></li>`).join("")}</ul>
${glossaryHtml(area)}`;
}
// a tool's own page, with the tool before and after it in its area
function toolBody(L, area, pages, i) {
  const prev = pages[i - 1], next = pages[i + 1];
  return `<p class="crumbs"><a href="${areaUrl(L, area)}">${esc(tr(area))}</a></p>
${englishNotice(L)}
${render(<ToolPage p={pages[i]} L={L} headingTag="h1" />)}
<p class="pager">${prev ? `<a href="${pageUrl(L, prev.id)}">← ${esc(mt("Previous tool"))}: ${esc(tr(prev.title))}</a>` : ""}${prev && next ? " · " : ""}${next ? `<a href="${pageUrl(L, next.id)}">${esc(mt("Next tool"))}: ${esc(tr(next.title))} →</a>` : ""}</p>`;
}

// TASKS.csv #4326 — what /help/help.js searches: each tool's title and area (in this language), and the English words of its page, lower-cased. The
// folded "more" paragraphs are left out (they are long and say again what the line and the settings say).
function searchIndex(L) {
  const body = (p) => [p.summary, p.picture?.alt, ...(p.cautions || []), ...(p.instead || []).flatMap((x) => [x.text, x.to]), ...(p.strip || []), ...(p.typical || []),
    ...(p.fields || []).flatMap((f) => [f.name, f.gist, f.what]), ...(p.warnings || []).map((w) => w.says), ...(p.howto?.steps || [])].filter(Boolean).join(" ");
  // TASKS.csv #5116 — the words of the Coming-from-other-software table (Minex's boreholes and seams among them) find the tool they point to
  const called = (id) => TERMS.filter((r) => r[2] === id).map((r) => r[1]).join(" ");
  return JSON.stringify(PAGES.map((p) => ({ u: pageUrl(L, p.id), t: tr(p.title), a: tr(p.area), l: p.line || p.summary || "", b: `${body(p)} ${called(p.id)}`.toLowerCase().replace(/\s+/g, " ") })));
}

// every file of the site: { "website/help/index.html": "..." }; read(path) gives the text of a file of the repository
export function buildSite(read) {
  styles.clear();
  const files = {};
  for (const L of LANGS) {
    setLang(L);
    const out = (file, args) => { files[`website${base(L)}/help/${file}`] = shell(L, read, { file, ...args }); };
    out(TERMS_FILE, { title: mt("Coming from other software"), description: mt("The same job has different names in different programs. Here is what the jobs are called, and where each one is in GeoStrix."), body: termsBody(L), side: sideNav(L, "terms") });
    out("index.html", { title: mt("User manual"), description: mt("How to use GeoStrix, step by step, and what every tool does."), body: indexBody(L), side: sideNav(L, "index") });
    for (const area of AREAS) {
      const pages = pagesOf(area);
      out(`${slugOf(area)}.html`, { title: tr(area), description: mt("What each tool does, each setting, and how to choose a value."), body: areaBody(L, area, pages), side: sideNav(L, area) });
      pages.forEach((p, i) => out(toolFile(p.id), { title: tr(p.title), description: p.line || p.summary || "", body: toolBody(L, area, pages, i), side: sideNav(L, area, p.id) }));
    }
    TUTORIALS.forEach((t, i) => out(`${TUT_SLUG(t)}.html`, { title: mt(t.title), description: mt(t.lead), body: render(<Tutorial t={t} L={L} i={i} />), side: sideNav(L, t.id) }));
  }
  files["website/help/help.css"] = helpCss();
  files["website/help/help.js"] = helpJs.replace(/\r\n/g, "\n"); // the template may check out with CRLF: the same bytes on every computer
  for (const L of LANGS) { setLang(L); files[`website${base(L)}/help/search-index.json`] = searchIndex(L); }
  return files;
}

// the whole manual as one document, for the PDF (English): a cover, the contents, the tutorials, then every area. kind (TASKS.csv #4428): "all" (the default: one book),
// "guide" (the tutorials and each tool's card) or "reference" (each tool's folded detail); the contents lists every tool with its page number
// assets: { help, site } - the URLs (file:) of website/help and website/ the book's pictures are read from; pg: { chapter id: page number } for the contents
export function buildBook({ version, assets, kind = "all" }) {
  styles.clear();
  setLang(LANGS[0]);
  const L = LANGS[0];
  const part = kind === "guide" ? "card" : kind === "reference" ? "detail" : undefined;
  const tut = kind === "reference" ? [] : TUTORIALS.map((t, i) => ({ id: `tut-${t.id}`, title: `${mt("Tutorial {n}", { n: i + 1 })}: ${mt(t.title)}`, html: render(<Tutorial t={t} L={L} i={i} />) }));
  const areas = AREAS.map((area) => {
    const pages = PAGES.filter((p) => p.area === area && !(part === "detail" && p.guide));
    return { id: `area-${slugOf(area)}`, title: tr(area), tools: pages.map((p) => ({ id: p.id, title: tr(p.title) })), html: `<h1>${esc(tr(area))}</h1>\n${areaShotHtml(area)}${pages.map((p) => render(<ToolPage p={p} L={L} part={part} />)).join("\n")}\n${glossaryHtml(area)}` };
  });
  const chapters = [...tut, ...areas];
  const outline = [...tut, ...areas.flatMap((a) => [a, ...a.tools])]; // in the order of the document: the bookmarks are matched to it (build-manual.mjs bookPages)
  const fixLinks = (html) => html
    .replace(/href="\/help\/tutorial-([\w-]+)\.html(?:#[\w-]*)?"/g, (m, name) => `href="#tut-${name}"`)
    .replace(/href="\/help\/[\w-]+\/([\w-]+)\.html"/g, (m, id) => `href="#${id}"`)
    .replace(/href="\/help\/([\w-]+)\.html"/g, (m, slug) => `href="#area-${slug}"`)
    .replace(/(src|href)="\/help\/img\//g, `$1="${assets.help}/img/`)
    .replace(/<details class="fold"/g, '<details class="fold" open') // TASKS.csv #4324: a closed fold prints nothing
    .replace(/ loading="lazy"/g, ""); // a lazy image in a hidden print window never loads, and the print waits for it forever
  const toc = (pg) => { const item = (c, cls = "") => `<li${cls}><a href="#${c.id}"><span class="t">${esc(c.title)}</span><span class="pg">${pg?.[c.id] ?? ""}</span></a></li>`; return `${tut.length ? `<li class="grp">${esc(mt("Tutorials"))}</li>${tut.map((c) => item(c)).join("")}` : ""}<li class="grp">${esc(mt("Tools, by area"))}</li>${areas.map((a) => item(a, ' class="area"') + (a.tools.length > 1 ? a.tools.map((t) => item(t, ' class="tool"')).join("") : "")).join("")}`; };
  const body = chapters.map((c) => `<section class="chapter" id="${c.id}">${fixLinks(c.html)}</section>`).join("\n");
  return {
    chapters: outline.map((c) => ({ id: c.id, title: c.title })),
    html: (pg) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>GeoStrix ${esc(mt("User manual"))}</title><style>${helpCss()}</style></head>
<body class="manual book">
<section class="cover"><img src="${assets.site}/img/icon-128.png" alt="" width="120" height="120"><h1>Geo<span>Strix</span></h1><p class="cover-title">${esc(mt(kind === "guide" ? "Getting started" : kind === "reference" ? "Reference" : "User manual"))}</p><p class="cover-sub">${esc(mt("How to use GeoStrix, step by step, and what every tool does."))}</p><p class="cover-ver">${version ? esc(mt("Version {v}", { v: version })) : ""}</p><p class="cover-url">geostrix.com/help</p></section>
<section class="contents"><h1>${esc(mt("Contents"))}</h1><ul>${toc(pg)}</ul></section>
${body}
</body></html>`,
  };
}
