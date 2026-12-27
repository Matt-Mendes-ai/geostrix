// TASKS.csv #1487 — the Templates list's 'On this computer' section: templates kept for every project (userData, the desktop
// app only). Load replaces the page as a project template does; delete asks first.
import React, { useEffect, useState } from "react";
import { HardDrive, Trash2 } from "./icons.js";
import { confirmDestructive } from "../lib/confirmDestructive.js";
import { hasComputerTemplates } from "../lib/desktop.js";
import { readComputerTemplates, removeComputerTemplate } from "../lib/computerTemplates.js";
import { t as tr } from "../lib/i18n.js";

export default function ComputerTemplates({ onLoad, refreshKey = 0, onMessage }) {
  const [list, setList] = useState(null);
  const [ver, setVer] = useState(0);
  useEffect(() => {
    if (!hasComputerTemplates()) return undefined;
    let live = true;
    readComputerTemplates().then((r) => { if (!live) return; setList(r.list); if (!r.ok) onMessage?.(r.error); });
    return () => { live = false; };
  }, [refreshKey, ver]);
  if (!hasComputerTemplates()) return null;
  return (
    <div role="group" aria-label={tr("Templates on this computer")} className="tl-card tl-list">
      <span className="tl-lab">{tr("On this computer (every project)")}</span>
      {list && !list.length && <div className="tl-note">
        {tr("None yet. Keep one here with the drive icon beside a template saved in this project.")}
      </div>}
      {(list || []).map((t) => (
        <div key={t.id} className="tl-item">
          <HardDrive size={14} style={{ color: "var(--color-text-muted)", flexShrink: 0 }} aria-hidden="true" />
          <button type="button" data-btn-own="" title={t.name} onClick={() => onLoad(t)}>{t.name}</button>
          <small>{tr("{elements} el.", { elements: t.elements.length })}</small>
          <button type="button" data-btn-own="" className="sp-row-icon" style={{ color: "var(--color-danger-icon)" }}
            aria-label={tr("Delete the template \"{name}\" from this computer", { name: t.name })} title={tr("Delete the template \"{name}\" from this computer", { name: t.name })}
            onClick={async () => {
              if (!await confirmDestructive(tr("Delete the template \"{name}\" from this computer? Every project loses it.", { name: t.name }))) return;
              const r = await removeComputerTemplate(t.id);
              if (!r.ok) onMessage?.(r.error);
              setVer((v) => v + 1);
            }}><Trash2 size={14} /></button>
        </div>
      ))}
    </div>
  );
}
