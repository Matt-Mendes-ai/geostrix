// TASKS.csv #846 — the public geochemistry catalogue: government surveys searchable by name, agency, country and medium,
// each with its coverage, media, size, years, licence and the date its service was last checked. A downloadable entry
// fetches the project area's samples from the agency's service (main-process allow-list, geochem-fetch) and hands an
// ordinary table to the surface-sample import, with the source and licence on every sample; the others link to the
// agency page. The catalogue, the requests and the parsers are in lib/publicGeochem.js.
// TASKS.csv #4073, #5779 — one screen on the shared StepDialog: the area (pre-filled from the project's data, or drawn), the catalogue, the chosen entry's licence and caveat, the one choice an
// NGSA / CDoGS package needs; Download, or Continue to the import, is the one primary.
import React, { useEffect, useMemo, useState } from "react";
import { sel } from "../lib/modalStyles.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import { useStore } from "../lib/store.jsx";
import { toLonLat, isGeographicCrs } from "../lib/reproject.js";
import { geochemFetch } from "../lib/desktop.js";
import { CATALOGUE_CHECKED, projectBoxXY, searchCatalogue, coversArea, areaUrl, BC_PAGE, serviceError, parseBcRgs, parseNgsa, ngsaChoices, usgsQuadUrl, parseQuadCodes, USGS_MAX_QUADS, usgsPackageRequest, usgsPackageLink, parseNgdbPackage, parseNure, cdogsCandidates, cdogsUrl, parseCdogsWorkbook } from "../lib/publicGeochem.js"; // usgs, cdogs: TASKS.csv #905
import { fetchServiceSamples } from "../lib/publicGeochemServices.js"; // TASKS.csv #1155
import BasemapView from "./BasemapView.jsx";
import { t as tr } from "../lib/i18n.js";
import { describeError } from "../lib/describeError.js"; // TASKS.csv #5286 (its own file: lazy flows only)

// TASKS.csv #5286 — a failed load: what, how to go on, the service's message behind More
const loadFailed = (e) => describeError({ what: tr("Couldn't load these samples."), next: tr("Try again."), details: { message: e?.message || String(e) } });
const MAX_DEG = 5; // an area larger than this in either direction is refused (a project, not a province)
const BC_MAX_PAGES = 6;

export default function PublicGeochemModal({ onLoaded, onClose }) {
  const { collars, surfaceSamples, boundaries, mapLayers, project } = useStore();
  const [q, setQ] = useState("");
  const [onlyHere, setOnlyHere] = useState(true);
  const [selId, setSelId] = useState(null);
  const [area, setArea] = useState(null); // [lonMin, latMin, lonMax, latMax]
  const [areaFrom, setAreaFrom] = useState(null); // "project" | "drawn"
  const [drawing, setDrawing] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [ngsaFound, setNgsa] = useState(null); // { text, sites, combos, pick, of }
  const [cdogsFound, setCdogs] = useState(null); // #905 — { index, cands, pick, of }
  const [layerIx, setLayerIx] = useState(0); // #1155 — which of the entry's layers

  // the project area in lon / lat: collars, else surface samples, boundaries, map layers (with a margin)
  useEffect(() => {
    let live = true;
    (async () => {
      // #905 — not while the project CRS is unchosen (crsSet false): the coordinates would be read in the default CRS and
      // the "project area" put somewhere else entirely (a Colorado UTM 13N test landed at -130.4 degrees)
      const b = project?.epsg && project.crsSet !== false ? projectBoxXY({ collars, surfaceSamples, boundaries, mapLayers }, { geographic: isGeographicCrs(project.epsg) }) : null;
      if (!b) return;
      const ll = await Promise.all([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => toLonLat(x, y, project.epsg)));
      if (!live || ll.some((p) => !p)) return;
      setArea([Math.min(...ll.map((p) => p.lon)), Math.min(...ll.map((p) => p.lat)), Math.max(...ll.map((p) => p.lon)), Math.max(...ll.map((p) => p.lat))]);
      setAreaFrom("project");
    })();
    return () => { live = false; };
  }, []); // the area on opening; Draw changes it after

  const list = useMemo(() => searchCatalogue(q).filter((e) => !onlyHere || !area || coversArea(e, area)), [q, onlyHere, area]);
  const entry = list.find((e) => e.id === selId) || null;
  // TASKS.csv #5779 — a list that arrives after another survey or another area was chosen is not the one on screen
  const mine = (x) => (x && x.of.entry === entry && x.of.area === area ? x : null), ngsa = mine(ngsaFound), cdogs = mine(cdogsFound);
  const tooBig = !!area && (area[2] - area[0] > MAX_DEG || area[3] - area[1] > MAX_DEG);

  const download = async () => {
    if (!entry || !area) return;
    setError(null); setNgsa(null); setCdogs(null);
    try {
      if (entry.service) {
        // TASKS.csv #1155 — one path for the second batch of surveys; the layers and parsers are in the catalogue entry
        setBusy(tr("Downloading from {host}…", { host: entry.host }));
        const t = await fetchServiceSamples(entry, entry.layers?.[layerIx], area, geochemFetch, (page) => setBusy(tr("Downloading from {host}… (page {n})", { host: entry.host, n: page })));
        if (!t.rows.length) { setError(tr("No samples from this survey in the area.")); return; }
        onLoaded({ checked: entry.checked, headers: t.headers, rows: t.rows, entry, notes: t.notes.map((n) => tr(n.key, { n: n.n })) });
      } else if (entry.id === "bc-rgs") {
        const parts = [];
        for (let page = 0; page < BC_MAX_PAGES; page++) {
          setBusy(tr("Downloading from {host}… (page {n})", { host: entry.host, n: page + 1 }));
          const r = await geochemFetch({ url: areaUrl(entry.id, area, { page }) });
          if (!r.ok) throw new Error(r.message || tr("The service answered HTTP {status}.", { status: r.status }));
          const err = serviceError(r.text); if (err) throw new Error(err);
          const t = parseBcRgs(r.text);
          parts.push(t);
          if (t.fetched < BC_PAGE) break; // the last page
        }
        const rows = parts.flatMap((t) => t.rows);
        if (!rows.length) { setError(tr("No samples from this survey in the area.")); return; }
        const headers = [...new Set(parts.flatMap((t) => t.headers))];
        const zeros = parts.reduce((s, t) => s + (t.notes[0]?.n || 0), 0);
        onLoaded({ checked: CATALOGUE_CHECKED, headers, rows, entry, notes: zeros ? [tr("{n} zero value(s) read as no value: this layer has no below-detection marker, so a 0 may be below detection or not analysed. Thresholds and Surface QA/QC count them separately.", { n: zeros })] : [] });
      } else if (entry.cdogs) {
        // TASKS.csv #905 — the shipped index says which surveys overlap the area; the user picks one survey x package
        setBusy(tr("Looking up the surveys…"));
        const index = (await import("../lib/cdogsIndex.json")).default;
        const cands = cdogsCandidates(index, area);
        if (!cands.length) { setError(tr("No GSC survey with a standardised data package overlaps the area.")); return; }
        setCdogs({ index, cands, pick: 0, of: { entry, area } });
      } else if (entry.usgs) {
        // TASKS.csv #905 — the quadrangles in the box (WFS), their package (form POST -> a page linking the file), the file
        const db = entry.usgs;
        setBusy(tr("Finding the map quadrangles in the area…"));
        const w = await geochemFetch({ url: usgsQuadUrl(db, area) });
        if (!w.ok) throw new Error(w.message || tr("The service answered HTTP {status}.", { status: w.status }));
        const quads = parseQuadCodes(w.text);
        if (!quads.length) { setError(tr("No samples from this survey in the area.")); return; }
        if (quads.length > USGS_MAX_QUADS) { setError(tr("The area holds {n} map quadrangles (over {max}): draw a smaller one.", { n: quads.length, max: USGS_MAX_QUADS })); return; }
        setBusy(tr("Asking the USGS for {n} quadrangle(s) (this can take a minute)…", { n: quads.length }));
        const req = usgsPackageRequest(db, quads);
        const p = await geochemFetch(req);
        if (!p.ok) throw new Error(p.message || tr("The service answered HTTP {status}.", { status: p.status }));
        const link = usgsPackageLink(p.text, db);
        if (!link) throw new Error(tr("The USGS page did not link a data file (the service may have changed, or is busy: try again)."));
        setBusy(tr("Downloading from {host}…", { host: entry.host }));
        let t;
        if (db === "ngdb") {
          const f = await geochemFetch({ url: link, binary: true });
          if (!f.ok) throw new Error(f.message || tr("The service answered HTTP {status}.", { status: f.status }));
          const { readZipEntries } = await import("../lib/shapefile.js");
          const bytes = f.bytes; // #922
          const entries = await readZipEntries(bytes, /(main|bestvalue)\.txt$/i);
          const dec = (re) => { const k = Object.keys(entries).find((n) => re.test(n) && entries[n]); return k ? new TextDecoder().decode(entries[k]) : ""; };
          t = parseNgdbPackage({ main: dec(/main\.txt$/i), bestvalue: dec(/bestvalue\.txt$/i) }, area);
        } else {
          const f = await geochemFetch({ url: link });
          if (!f.ok) throw new Error(f.message || tr("The service answered HTTP {status}.", { status: f.status }));
          t = parseNure(f.text, area);
        }
        if (!t.rows.length) { setError(tr("No samples from this survey in the area.")); return; }
        onLoaded({ checked: CATALOGUE_CHECKED, headers: t.headers, rows: t.rows, entry, notes: t.notes.map((n) => tr(n.key, { n: n.n })) });
      } else if (entry.id === "ga-ngsa") {
        setBusy(tr("Downloading from {host}…", { host: entry.host }));
        const r = await geochemFetch({ url: areaUrl(entry.id, area) });
        if (!r.ok) throw new Error(r.message || tr("The service answered HTTP {status}.", { status: r.status }));
        const err = serviceError(r.text); if (err) throw new Error(err);
        const c = ngsaChoices(r.text);
        if (!c.sites) { setError(tr("No NGSA sites in the area (the survey has about one site per 5,500 km²). Draw a larger area.")); return; }
        const first = c.combos.find((k) => k.fraction === "coarse" && k.depth === "top" && k.digestion === "aqua regia") || c.combos[0];
        setNgsa({ text: r.text, ...c, pick: first, of: { entry, area } });
      }
    } catch (e) { setError(loadFailed(e)); } finally { setBusy(null); }
  };
  const importCdogs = async () => {
    const cand = cdogs.cands[cdogs.pick];
    setError(null);
    try {
      setBusy(tr("Downloading from {host}…", { host: entry.host }));
      const f = await geochemFetch({ url: cdogsUrl(cand.key, cand.pkg), binary: true });
      if (!f.ok) throw new Error(f.message || tr("The service answered HTTP {status}.", { status: f.status }));
      const { readXlsxSheets } = await import("../lib/xlsx.js");
      const sheets = await readXlsxSheets(f.bytes); // #922
      const sheet = sheets.find((s) => !s.hidden && s.rows.length > 1) || sheets[0];
      const t = parseCdogsWorkbook(sheet?.rows || [], cdogs.index.packages[String(cand.pkg)][2], area, cand);
      if (!t.rows.length) { setError(tr("None of this survey's samples lie in the area (only its overall extent overlaps it).")); return; }
      onLoaded({ checked: CATALOGUE_CHECKED, headers: t.headers, rows: t.rows, entry, notes: [tr("Survey: {name} ({year}); {pkg}, {lab}.", { name: cand.name, year: cand.year || "?", pkg: cand.pkgName, lab: cand.lab }), ...t.notes.map((n) => tr(n.key, { n: n.n }))] });
    } catch (e) { setError(loadFailed(e)); } finally { setBusy(null); }
  };
  const importNgsa = () => {
    const t = parseNgsa(ngsa.text, ngsa.pick);
    onLoaded({ checked: CATALOGUE_CHECKED, headers: t.headers, rows: t.rows, entry, notes: [] });
  };

  const fractionLabel = (f) => (f === "coarse" ? tr("coarse (<2 mm)") : f === "fine" ? tr("fine (<75 µm)") : f);
  const depthLabel = (d) => (d === "top" ? tr("top (0-10 cm)") : tr("bottom (about 60-80 cm)"));
  const comboLabel = (k) => tr("{fraction}, {depth}, {digestion}: {n} sample(s)", { fraction: fractionLabel(k.fraction), depth: depthLabel(k.depth), digestion: k.digestion, n: k.n });
  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };

  const heading = tr("Public geochemistry");
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
      <div style={small}>{tr("Government geochemical surveys, free under the licence shown, imported as surface samples with their source and licence. Only the area is sent (its bounding box; for the USGS, its map quadrangles), never your project's data.")}</div>
    </details>
  );
  // TASKS.csv #5779 (group 15, Matt's yes) — one screen instead of two steps: the area and what is sent in one row, the surveys on the left, the chosen one on the right
  const chip = (label, value, amber) => <span className="ge-stat" style={amber ? { color: "var(--color-warn-text)" } : undefined}>{label} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const large = tooBig ? tr("The area is larger than {n}° in one direction. Draw a smaller one: this is for a project, not a province.", { n: MAX_DEG }) : ""; // under the area, where it is put right
  const quiet = { ...small, color: "var(--color-text-muted)" }, link = { color: "var(--color-accent-dark)" };
  const choose = (e) => { setSelId(e.id); setNgsa(null); setCdogs(null); setError(null); setLayerIx(0); };
  const screen = () => (
    <div data-public-geochem="" style={{ flex: 1, minWidth: 0, minHeight: 0, height: "100%", display: "flex", flexDirection: "column", gap: 11 }}>
      <div data-area-row="" style={{ display: "flex", gap: "7px 12px", flexWrap: "wrap", alignItems: "center", fontSize: "var(--font-size-sm)" }}>
        <span style={quiet}>{tr("Area")}</span>
        {area ? <>
          {chip(tr("Size"), `${(area[2] - area[0]).toFixed(2)}° × ${(area[3] - area[1]).toFixed(2)}°`, tooBig)}
          {chip(tr("Centre"), `${((area[0] + area[2]) / 2).toFixed(3)}, ${((area[1] + area[3]) / 2).toFixed(3)}`)}
          <span style={quiet}>{areaFrom === "drawn" ? tr("drawn") : tr("the project's data, with a margin")}</span>
        </> : <span style={small}>{project?.crsSet === false ? tr("The project's coordinate system is not chosen yet, so its data cannot be placed: choose it (status bar) or draw an area.") : tr("No area yet: the project has no located data. Draw one.")}</span>}
        <button type="button" onClick={() => setDrawing(true)} className="gs-btn gs-btn--sm">{tr("Draw area…")}</button>
        <span style={{ flex: 1 }} />
        <span style={quiet}>{tr("Only the area is sent, never your project's data.")}</span>
        {tooBig && <div id="step-hint-0" role="status" style={{ ...small, color: "var(--color-warn-text)", flexBasis: "100%" }}>{large}</div>}
      </div>
      <div style={{ display: "flex", gap: 16, flex: "1 1 0", minHeight: 260, borderTop: "1px solid var(--color-border-subtle)", paddingTop: 11 }}>
        <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search: name, agency, country, medium")} aria-label={tr("Search the catalogue")} style={{ ...sel, width: "100%", boxSizing: "border-box" }} />
          <label style={{ ...small, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={onlyHere} onChange={(e) => setOnlyHere(e.target.checked)} disabled={!area} />{tr("Only surveys covering the area")}</label>
          <div role="listbox" aria-label={tr("Surveys")} style={{ flex: "1 1 0", minHeight: 0, border: "1px solid var(--color-border)", borderRadius: 6, overflowY: "auto" }}>
            {list.length ? list.map((e) => (
              <div key={e.id} role="option" aria-selected={e.id === selId} tabIndex={0} onClick={() => choose(e)} onKeyDown={(ev) => { if (ev.key === "Enter") choose(e); }}
                style={{ padding: "7px 10px", cursor: "pointer", borderBottom: "1px solid var(--color-border-subtle)", background: e.id === selId ? "var(--color-selected-bg)" : "transparent" }}>
                <div style={{ color: "var(--color-text)", fontSize: "var(--font-size-base)" }}><bdi>{e.name}</bdi>{!e.downloadable && <span style={{ ...small, marginInlineStart: 6 }}>{tr("link to the agency")}</span>}</div>
                <div style={quiet}><bdi>{e.agency} · {e.country} · {e.media}</bdi></div>
              </div>
            )) : <div style={{ ...small, padding: 10 }}>{tr("No survey in the catalogue matches.")}</div>}
          </div>
        </div>
        <div data-survey-details="" style={{ flex: "1.1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 9, overflowY: "auto" }}>
          {entry && (<>
            <div style={{ fontWeight: 600, color: "var(--color-text)" }}><bdi>{entry.name}</bdi></div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>{chip(tr("Size"), entry.samples)}{entry.years && chip(tr("Years"), entry.years)}</div>
            <div style={small}>{tr("Media")}: <bdi>{entry.media}</bdi></div>
            <div style={small}><bdi>{entry.caveat}</bdi></div>
            {entry.layers?.length > 1 && (
              <Field label={tr("Layer")}><select value={layerIx} onChange={(e) => setLayerIx(Number(e.target.value))} aria-label={tr("Layer")} style={{ ...sel, width: "100%" }}>
                {entry.layers.map((l, i) => <option key={i} value={i}>{l.label}</option>)}
              </select></Field>
            )}
            {cdogs && ( /* TASKS.csv #905 */
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={small}>{tr("{n} survey data package(s) overlap the area. Each is one sample type, size fraction and lab method: choose one, so every sample is comparable.", { n: cdogs.cands.length })}</div>
                <select value={cdogs.pick} onChange={(e) => setCdogs({ ...cdogs, pick: Number(e.target.value) })} aria-label={tr("Survey and data package")} style={{ ...sel, width: "100%" }}>
                  {cdogs.cands.map((c, i) => <option key={i} value={i}>{`${c.year || "?"} · ${c.name.slice(0, 70)}${c.name.length > 70 ? "…" : ""} — ${c.sampleType || tr("sample type not given")}${c.prep ? `, ${c.prep}` : ""} — ${c.pkgName}${c.n ? ` (${c.n})` : ""}`}</option>)}
                </select>
              </div>
            )}
            {ngsa && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={small}>{tr("{n} NGSA site(s) in the area. Each was sampled at two depths, sieved to two fractions and analyzed by several digestions: choose one, so every sample is comparable.", { n: ngsa.sites })}</div>
                <select value={ngsa.combos.indexOf(ngsa.pick)} onChange={(e) => setNgsa({ ...ngsa, pick: ngsa.combos[Number(e.target.value)] })} aria-label={tr("Fraction, depth and digestion")} style={{ ...sel, width: "100%" }}>
                  {ngsa.combos.map((k, i) => <option key={i} value={i}>{comboLabel(k)}</option>)}
                </select>
              </div>
            )}
            <span style={{ flex: 1 }} />
            {busy && <div role="status" style={small}>{busy}</div>}
            <div style={small}>{tr("Licence:")}{" "}<a href={entry.licenceUrl} style={link} target="_blank" rel="noreferrer"><bdi>{entry.licence}</bdi></a>{". "}{tr("Attribution: {text}", { text: entry.attribution })}</div>
            <div style={quiet}>{tr("Last checked {date}.", { date: entry.checked || CATALOGUE_CHECKED })}{" "}<a href={entry.page} style={link} target="_blank" rel="noreferrer">{tr("Agency page")}</a></div>
          </>)}
        </div>
      </div>
    </div>
  );
  // the one primary: download the area's samples; after an NGSA or CDoGS lookup, continue to the import with the one choice made
  const covers = !!entry && !!area && coversArea(entry, area);
  const primary = cdogs ? { label: busy || tr("Continue to the import"), onClick: importCdogs, disabled: !!busy }
    : ngsa ? { label: tr("Continue to the import"), onClick: importNgsa }
    : { label: busy || (entry && area && !covers ? tr("This survey does not cover the area") : tr("Download the samples in the area")), onClick: download, disabled: !!busy || !entry?.downloadable || !area || tooBig || !covers };
  const steps = [{ key: "survey", label: tr("Survey"), render: screen, hint: large || (entry && !entry.downloadable ? tr("link to the agency") : ""), hintIn: tooBig, primary }];
  return (<>
    {/* TASKS.csv #968 — no backdrop close (#387: it holds a drawn area, a download, a choice); Esc or Close */}
    <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint help={help} error={error} width="min(980px, 95vw)" panelStyle={{ height: "min(560px, 90vh)" }} />
    {/* outside the dialog: a click on the map would otherwise reach the dialog's backdrop */}
    {drawing && (
        <BasemapView mode="draw" title={tr("Draw the area to search for public geochemistry")} confirmLabel="Use this area" initialBboxLonLat={area}
          lon={area ? (area[0] + area[2]) / 2 : undefined} lat={area ? (area[1] + area[3]) / 2 : undefined}
          onClose={() => setDrawing(false)} onConfirm={(b) => { setArea(b); setAreaFrom("drawn"); setNgsa(null); setCdogs(null); setDrawing(false); }} />
    )}
  </>);
}
