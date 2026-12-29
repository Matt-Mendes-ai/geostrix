// TASKS.csv #5304 (Matt's yes to the drawings, 2026-12-28) — "Work on the mine grid…": what the copy will be, the wait with its four parts, and the copy with one hole to
// check, or why there is none. The move is lib/mineGridCopy.js and the file and its tab are the store's saveCopy; App.jsx holds this window, for its last page stands over the copy's own tab.
import React, { useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { copyName, gridFacts, gridNameOf, gridRefusal, mineGridFields, nodesOnGrid } from "../lib/mineGridCopy.js";
import { mineGridOf, projectToMine } from "../lib/mineGrid.js";
import { tieRasterPicture } from "../lib/rasterImagesReproject.js";
import { requestModuleAction } from "../lib/menuRequests.js";
import { crsName } from "../lib/reproject.js";
import { totalTurn } from "../lib/turnedBlocks.js"; // TASKS.csv #5993
import { t as tr } from "../lib/i18n.js";
import { copyMap } from "../lib/mineGridMap.js";
import StepDialog from "./StepDialog.jsx";
import DialogHelpCard from "./DialogHelpCard.jsx";
import MoreFold from "./MoreFold.jsx";
import { PickBox } from "./tileParts.jsx";

const Icon = ({ d }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-tile-icon)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const Num = ({ children }) => <bdi dir="ltr">{children}</bdi>;
const one = (v, unit = "") => (Number.isFinite(v) ? `${v.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${unit}` : "—");
const TONES = ["#dfe6df", "#e9e2d3", "#d9e2ea", "#e6dbe0", "#e2e6d2"];
const STOP = new Error("stopped");

// a plan of the ground, its map shapes and its collars: north is up on both, so the turn is seen
function Plan({ map, name }) {
  return (
    <svg viewBox="0 0 200 172" role="img" aria-label={name} direction="ltr">
      {map.ring && <path d={map.ring} fill="var(--color-tile-bg)" stroke="var(--color-text-muted)" />}
      {map.shapes.map((d, i) => <path key={i} d={d} fill={TONES[i % 5]} fillRule="evenodd" stroke="var(--color-border)" strokeWidth="0.4" />)}
      <path d={map.dots} fill="none" stroke="var(--color-accent-dark)" strokeWidth="3" strokeLinecap="round" />
      <g transform="translate(184 26)" fill="var(--color-text)"><path d="M0 -14L4.5 0H-4.5Z" /><text y="12" textAnchor="middle" fontSize="10" fontWeight="600">N</text></g>
    </svg>
  );
}

const Said = ({ ok, title, children }) => <div className="mg-said"><i data-ok={ok || undefined} aria-hidden="true">{ok ? "✓" : "!"}</i><div><b>{title}</b>{children}</div></div>;

// one hole as it was and as it is: its collar and the azimuth of its first survey station
const holeOf = ({ collars = [], survey = [] }, id) => {
  const c = collars.find((h) => h.hole_id === id), s = c && survey.filter((r) => r.hole_id === id).reduce((a, r) => (!a || Number(r.depth) < Number(a.depth) ? r : a), null);
  return c ? [Number(c.x), Number(c.y), Number(s?.azimuth ?? c.azimuth ?? NaN)] : [];
};
function OneHole({ before, now }) {
  const [id, setId] = useState(before.collars[0].hole_id), a = holeOf(before, id), b = holeOf(now, id);
  return (
    <div className="tl-card mg-hole">
      <PickBox label={tr("Check one hole")} value={id} onChange={setId} options={before.collars.map((c) => [c.hole_id, c.hole_id])} />
      <table><thead><tr><td /><th scope="col">{tr("Before")}</th><th scope="col">{tr("Now")}</th></tr></thead>
        <tbody>{[tr("Easting"), tr("Northing"), tr("Azimuth")].map((name, i) => <tr key={name}><th scope="row">{name}</th><td><Num>{one(a[i], i === 2 ? "°" : "")}</Num></td><td><Num>{one(b[i], i === 2 ? "°" : "")}</Num></td></tr>)}</tbody></table>
    </div>
  );
}

export default function MineGridCopyDialog({ onClose }) {
  const store = useStore(), { saveCopy } = store;
  const [from] = useState(() => { // the project as it was when this was opened: the last page still speaks of it
    const { project, collars = [], mapLayers = [], surfaceStructures = [], terrain, rasters = [], voxelModels = [], survey = [] } = store, mg = mineGridOf(project), epsg = Number(project.epsg), no = gridRefusal(mg, epsg);
    return { mg, epsg, no, crs: crsName(epsg) || `EPSG:${epsg}`, grid: gridNameOf(mg), collars, mapLayers, terrain, rasters, voxelModels, survey, measured: surfaceStructures.reduce((n, s) => n + (s.rows?.length || 0), 0) };
  });
  const [page, setPage] = useState(() => (from.no ? { key: "no", why: from.no, tie: true } : { key: "ask" }));
  const [part, setPart] = useState(0), [writing, setWriting] = useState(false), [rl, setRl] = useState("");
  const stop = useRef(false), was = useRef(null);
  const see = useMemo(() => {
    if (from.no) return null;
    const maps = copyMap(from, projectToMine(from.mg, from.epsg));
    return { ...gridFacts(from.mg, from.epsg, maps.at), ...maps };
  }, [from]);
  const turns = see && Math.min(see.turn, 360 - see.turn) > 1e-4;

  const run = async () => {
    stop.current = false; setPart(0); setWriting(false); setPage({ key: "wait" });
    let saves = 0, made = null;
    const step = async (n) => { // the place to draw the part, and to stop
      setPart(n);
      if (n === 3 && ++saves === 2) setWriting(true); // the Save window and the file: past stopping here
      await new Promise((ok) => setTimeout(ok, 40));
      if (stop.current) throw STOP;
    };
    try {
      const r = await saveCopy(async (live) => {
        was.current = { collars: live.collars || [], survey: live.survey || [] };
        made = await mineGridFields(live, { rlOffset: rl.trim() === "" ? null : Number(rl), picture: tieRasterPicture, step });
        return { ...made, name: copyName(live.project) };
      }, step);
      if (r.ok) setPage({ key: "done", notes: made.notes });
      else if (r.savedTo) setPage({ key: "no", title: tr("The copy was saved but did not open"), why: r.error, more: r.savedTo });
      else if (r.inUse) setPage({ key: "no", why: tr("{file} is open in another tab: not saved.", { file: String(r.filePath || "").split(/[\\/]/).pop() }) });
      else setPage(r.error ? { key: "no", why: r.error } : { key: "ask" });
    } catch (e) {
      if (e === STOP) return setPage({ key: "ask" });
      setPage(e?.said ? { key: "no", why: e.message, tie: true } : { key: "no", more: String(e?.message ?? e) });
    }
  };

  const parts = [tr("Drillholes"), tr("Maps and measurements"), tr("Terrain and rasters"), tr("Save the copy")];
  const count = (n, d, single, plural) => n > 0 && <div key={d}><Icon d={d} /><span><b>{n.toLocaleString()}</b>{n === 1 ? single : plural}</span></div>;
  const ask = () => {
    const { terrain: t, rasters: rs, survey } = from, w = see.turn.toFixed(1), g = rs.length === 1 ? rs[0].grid : null;
    const redrawn = (bbox, nx, ny) => { const to = bbox && nodesOnGrid(from.mg, from.epsg, bbox, nx, ny); return to ? tr("redrawn north-up: {a} × {b} to {c} × {d} nodes, corners empty", { a: nx, b: ny, c: to[0], d: to[1] }) : tr("redrawn north-up, corners empty"); };
    return (
      <div className="mg">
        <div className="mg-top">
          <div><div className="mg-cap"><b>{tr("Now")}</b> <bdi>{from.crs}</bdi></div><Plan map={see.before} name={from.crs} /></div>
          <svg className="mg-arrow" width="44" height="26" viewBox="0 0 44 26" fill="none" stroke="var(--btn-primary-border)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 13H38M30 5l9 8-9 8" /></svg>
          <div><div className="mg-cap"><b>{tr("The copy")}</b> <bdi>{from.grid}</bdi></div><Plan map={see.after} name={from.grid} /></div>
          <div className="mg-side">
            <div>{tr("Turn")}<b><Num>{see.turn.toFixed(2)}°</Num></b></div>
            <div>{tr("Scale")}<b><Num>{see.scale.toFixed(6)}</Num></b></div>
            <label className="tl-field"><span>{tr("Grid RL = elevation +")}</span><div className="tl-box"><input type="number" step="any" value={rl} onChange={(e) => setRl(e.target.value)} placeholder={tr("blank")} /><i>m</i></div></label>
          </div>
        </div>
        <div className="mg-kinds">
          {count(from.collars.length, "M3 6h18M8 6l5 15M16 6v9", tr("drillhole"), tr("drillholes"))}
          {count(from.mapLayers.length, "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14", tr("map layer"), tr("map layers"))}
          {count(from.measured, "M4 12h16M12 12v6", tr("measurement"), tr("measurements"))}
          {count(t ? 1 : 0, "M3 18l6-10 4 6 2-3 6 7z", tr("terrain"))}
          {count(from.rasters.length, "M4 4h16v16H4zM4 12h16M12 4v16", tr("raster"), tr("rasters"))}
          {count(from.voxelModels.length, "M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9", tr("block model"), tr("block models"))}
        </div>
        {see && from.voxelModels.some((m) => !m.section && totalTurn(m, see.turn)) && <div className="mg-warn" role="note"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l9 16H3zM12 10v4M12 17v.1" /></svg>
          <div><b>{tr("Estimate again on the copy.")}</b> {tr("The turned blocks leave gaps and overlaps: pits, stopes and grade shells need a new model. Grade-tonnage is unchanged.")}</div></div>}
        <details className="mg-more"><summary>{tr("What changes, what stays")}</summary><dl>
          {from.collars.length > 0 && <><dt>{parts[0]}</dt><dd>{tr("collars and {n} survey stations; azimuths turn {deg}°", { n: survey.length.toLocaleString(), deg: w })}</dd></>}
          {from.measured > 0 && turns && <><dt>{tr("Measurements")}</dt><dd>{tr("dip directions and strikes turn too")}</dd></>}
          {from.mapLayers.length > 0 && <><dt>{tr("Map layers")}</dt><dd>{tr("every shape")}</dd></>}
          {t && turns && <><dt>{tr("Terrain")}</dt><dd>{redrawn(t.bbox, t.gridW, t.gridH)}</dd></>}
          {rs.length > 0 && turns && <><dt>{rs.length === 1 ? tr("Raster") : tr("Rasters")}</dt><dd>{redrawn(g && [g.x0, g.yTop - g.dy * (g.ny - 1), g.x0 + g.dx * (g.nx - 1), g.yTop], g?.nx, g?.ny)}</dd></>}
          <dt>{tr("Depths, logs, assays")}</dt><dd>{tr("stay as they are")}</dd>
          <dt>{tr("Heights")}</dt><dd>{tr("stay elevations; the grid RL shows beside them")}</dd>
        </dl></details>
      </div>
    );
  };
  const wait = () => (
    <div className="mg"><div className="mg-bar"><i style={{ width: `${(part + 0.5) * 25}%` }} /></div>
      <ol className="mg-steps" aria-live="polite">{parts.map((name, i) => <li key={name} data-at={i < part ? "done" : i === part ? "now" : undefined} aria-current={i === part ? "step" : undefined}><i aria-hidden="true">{i < part ? "✓" : ""}</i>{name}</li>)}</ol></div>
  );
  const done = () => (
    <div className="mg"><Said ok title={tr("The copy is open in its own tab")}><small>{tr("Files in {crs} still go in and out.", { crs: from.crs })}</small></Said>
      {was.current?.collars.length > 0 && <OneHole before={was.current} now={store} />}
      {page.notes.map((n) => <div key={n} className="mg-note">{n}</div>)}</div>
  );
  const no = () => (
    <div className="mg"><Said title={page.title || tr("No copy was made")}><p>{page.why}{!page.title && <>{page.why ? " " : ""}{tr("Your project is unchanged.")}</>}</p>{page.more && <MoreFold style={{ marginBottom: 0 }}><div dir="auto">{page.more}</div></MoreFold>}</Said></div>
  );
  const title = tr("Work on the mine grid"), shut = tr("Close");
  const toTie = () => { onClose(); requestModuleAction("mine-grid-tie"); };
  const P = {
    ask: { title, width: "min(780px, 96vw)", render: ask, primary: { label: tr("Save the copy…"), onClick: run }, aside: <div className="mg-aside">{tr("This project stays as it is.")}</div>,
      help: <DialogHelpCard page="coordinates" lines={[tr("Web map layers and magnetic inversion work only in the original.")]} /> },
    wait: { title: tr("Making the mine grid copy"), width: "min(460px, 96vw)", render: wait, primary: null },
    done: { title, width: "min(520px, 96vw)", render: done, primary: { label: tr("Done"), onClick: onClose } },
    no: { title, width: "min(480px, 96vw)", render: no, primary: page.tie ? { label: tr("Check the tie"), onClick: toTie } : { label: shut, onClick: onClose } },
  }[page.key];
  const close = page.key === "wait" ? () => { if (!writing) stop.current = true; } : onClose;
  return <StepDialog key={page.key} title={P.title} width={P.width} help={P.help || null} onClose={close} at={0} onAt={() => {}} inlineHint cancelLabel={page.key === "no" ? shut : null}
    steps={[{ key: page.key, label: P.title, bodyStyle: { minHeight: 0 }, render: P.render, primary: P.primary, aside: P.aside }]} />;
}
