// TASKS.csv #5945 — the saved cross-sections of StrixViewer's layer list: a press on a section opens its window, its arrow opens what else it can do. A fence series (#240: one made 3,144 sections)
// is one row with its sections in it; a tick picks sections to edit or rename together. The code is ViewerModule's, as it was.
import React from "react";
import { Download, Eye, FileSpreadsheet, Layers3, Pencil, Rows3, Scissors, Spline, Trash2 } from "../../components/icons.js";
import { Count, ListRow } from "../../components/listParts.jsx";
import { Squares } from "../../components/tileParts.jsx";
import { BentSectionList } from "./BentSections.jsx";
import { confirmDestructive } from "../../lib/confirmDestructive.js";
import { crsCell } from "../../lib/crsCell.js";
import { notice } from "../../lib/notices.js";
import { rlOffsetOf } from "../../lib/localGridDatum.js";
import { saveFile } from "../../lib/desktop.js";
import { t as tr } from "../../lib/i18n.js";
import { toExportCsv } from "../../lib/tabular.js";

export default function SectionRows({ p, isOpen, flip }) {
  const { askConfirm, askPrompt, bentSections, deleteAllSections, deleteSection, deleteSectionGroup, mapUnitMetres, project, renameSection, renameSectionsBulk, reopenSection, sectionCtx, sectionGroups, sections, selectedSectionIds, setNotices, setSectionEditOpen, setSelectedSectionIds, setShowSectionLines, setShowSectionStrings, showSectionLines, showSectionStrings } = p;
  // sections of a series (groupId) are one row per run; a drawn one is a row of its own
  const grouped = new Map(), single = [];
  for (const s of sections) { if (!s.groupId) single.push(s); else if (grouped.has(s.groupId)) grouped.get(s.groupId).push(s); else grouped.set(s.groupId, [s]); }
  const drawn = sections.some((s) => (s.contacts || []).length), base = `${(project.name || "project").replace(/[^\w\- ]/g, "")}_section_strings`;
  // TASKS.csv #409 — digitised contacts / faults / strings out as 3D CSV and DXF; the writers load on demand (#552)
  const toCsv = async () => {
    const { sectionStringsToRows } = await import("../../lib/sectionExport.js"), rows = sectionStringsToRows(sections).map((r) => ({ ...r, crs: crsCell(project) })); // #1053 — the CRS of x / y, as a column (#1064)
    const res = await saveFile({ quiet: "success", suggestedName: `${base}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: await toExportCsv(rows), encoding: "text" });
    if (res.ok) setNotices((q) => [...q, notice("Exported {rows} vertices of section strings to CSV.", { rows: rows.length })]);
  };
  const toDxf = async () => {
    const { sectionStringsToDXF } = await import("../../lib/sectionExport.js"), { dxf, count } = sectionStringsToDXF(sections);
    const res = await saveFile({ quiet: "success", suggestedName: `${base}.dxf`, threeD: true, filters: [{ name: "DXF", extensions: ["dxf"] }], content: `999\nGeoStrix section strings | Project CRS: ${crsCell(project)}\n${dxf}` /* #1053 — DXF comment record */, encoding: "text" });
    if (res.ok) setNotices((q) => [...q, notice("Exported {count} section string(s) to 3D DXF.", { count })]);
  };
  const pick = (ids, on) => setSelectedSectionIds((was) => { const n = new Set(was); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  const row = (s) => (
    <ListRow key={s.id} id={`section:${s.id}`} name={s.name} title={`${s.name}\n${tr("Reopen this section")}`} mark={<Scissors size={14} className="sp-mark" />} onName={() => reopenSection(s)} open={isOpen(`section:${s.id}`)} onOpen={flip(`section:${s.id}`)} picked={selectedSectionIds.has(s.id)}
      before={<input type="checkbox" className="lr-tick" checked={selectedSectionIds.has(s.id)} onChange={(e) => pick([s.id], e.target.checked)} title={tr("Select for bulk edit/rename")} aria-label={`${tr("Select for bulk edit/rename")}: ${s.name}`} />}
      extra={s.contacts?.length > 0 ? <Count>{tr(s.contacts.length === 1 ? "{n} contact" : "{n} contacts", { n: s.contacts.length })}</Count> : null}>
      <Squares items={[
        { id: "edit", Icon: Layers3, label: tr("Edit"), title: tr("Edit what section \"{name}\" shows", { name: s.name }), onClick: () => { setSelectedSectionIds(new Set([s.id])); setSectionEditOpen(true); } },
        { id: "rename", Icon: Pencil, label: tr("Rename"), title: tr("Rename section \"{name}\"", { name: s.name }), onClick: () => askPrompt("Section name?", s.name, (name) => { if (name && name.trim()) renameSection(s.id, name.trim()); }) },
        { id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Delete section \"{name}\"", { name: s.name }), onClick: async () => { if (await askConfirm(tr("Delete \"{name}\" and any contacts drawn on it?", { name: s.name }))) deleteSection(s.id); } },
      ]} />
    </ListRow>
  );
  return (
    <>
      <div className="sp-group" data-layer-group="sections">{tr("Cross-sections ({n})", { n: sections.length + bentSections.length })}</div>
      {sections.length > 0 && <Squares items={[ // TASKS.csv #1011: the lines
        { id: "lines", Icon: Eye, label: tr("Lines in 3D"), title: tr("Draw each saved section's line in the 3D view as a thick line, visible from above"), pressed: showSectionLines, onClick: () => setShowSectionLines(!showSectionLines) },
        drawn && { id: "strings", Icon: Spline, label: tr("Strings in 3D"), title: tr("Draw the saved section strings (contacts, faults, strings) as 3D lines in the view"), pressed: showSectionStrings, onClick: () => setShowSectionStrings(!showSectionStrings) },
        drawn && { id: "csv", Icon: FileSpreadsheet, label: tr("Strings CSV"), title: tr("Every drawn contact, fault, string and outline: one row per vertex with real x, y, z"), onClick: toCsv },
        drawn && { id: "dxf", Icon: Download, label: tr("DXF"), title: tr("Every drawn contact, fault, string and outline as a 3D polyline (layer = section_kind_name; outlines closed) — opens in Vulcan, Datamine, Leapfrog, Micromine, QGIS"), onClick: toDxf },
        { id: "remove", Icon: Trash2, label: tr("Delete all"), title: tr("Delete every section and section group"), onClick: async () => { if (await confirmDestructive(tr("Delete all {sections} section(s) and any contacts drawn on them?", { sections: sections.length }), { undoable: true })) deleteAllSections(); } },
      ]} />}
      {bentSections.length > 0 && <BentSectionList ctx={sectionCtx} unitM={mapUnitMetres} rlOffset={rlOffsetOf(project)} askConfirm={askConfirm} askPrompt={askPrompt} isOpen={isOpen} flip={flip} />}{/* TASKS.csv #3678 */}
      {selectedSectionIds.size > 0 && (
        <div className="lr-picked"><b>{tr("{size} selected", { size: selectedSectionIds.size })}</b>
          <button type="button" data-btn-own="" className="sp-link" onClick={() => setSectionEditOpen(true)}>{tr("Edit")}</button>
          <button type="button" data-btn-own="" className="sp-link" onClick={() => askPrompt("Base name for the selected sections? (numbered automatically)", "", (name) => { if (name && name.trim()) renameSectionsBulk(Array.from(selectedSectionIds), name.trim()); })}>{tr("Rename")}</button>
          <button type="button" data-btn-own="" className="sp-link" onClick={() => setSelectedSectionIds(new Set())}>{tr("Clear")}</button>
        </div>
      )}
      {sectionGroups.filter((g) => grouped.has(g.id)).map((g) => {
        const members = grouped.get(g.id), ids = members.map((s) => s.id), every = ids.every((id) => selectedSectionIds.has(id)), key = `series:${g.id}`;
        return (
          <React.Fragment key={g.id}>
            <ListRow id={key} name={g.name} mark={<Rows3 size={15} className="sp-mark" />} open={isOpen(key)} onOpen={flip(key)} extra={<Count>{members.length}</Count>}
              before={<input type="checkbox" className="lr-tick" checked={every} onChange={() => pick(ids, !every)} title={tr("Select every section in this group for bulk edit/rename")} aria-label={`${tr("Select every section in this group for bulk edit/rename")}: ${g.name}`} />}>
              <Squares items={[{ id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Delete section group \"{name}\" and all {members} section(s) in it", { name: g.name, members: members.length }), onClick: async () => { if (await askConfirm(tr("Delete \"{name}\" — all {members} section(s) in this group and any contacts drawn on them?", { name: g.name, members: members.length }))) deleteSectionGroup(g.id); } }]} />
            </ListRow>
            {isOpen(key) && <div className="lr-members">{members.map(row)}</div>}
          </React.Fragment>
        );
      })}
      {single.map(row)}
    </>
  );
}
