// TASKS.csv #5779 (group 18, Matt's yes of 2026-12-26) — the parts of Layout's side panel in style A: its three tabs, an element's head (symbol, name, one short line, padlock, ?, close), its place in one
// row, a text with its placeholders as buttons, the frame, the buttons for several elements and the five squares at the foot. What each does stays in LayoutModule. Loaded with Layout, not at startup.
import React, { useRef } from "react";
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceBetween, BringToFront, Copy, FileOutput, LockOpen, SendToBack } from "lucide-react";
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Lock, Trash2, X } from "./icons.js";
import NumberInput from "./NumberInput.jsx";
import { Squares } from "./tileParts.jsx";
import AdvancedFold from "./AdvancedFold.jsx";
import { PANEL_TABS, TEXT_FILLS, MORE_FILLS, insertFill, tabBeside } from "../lib/layoutPanel.js";
import { HOLE_TOKENS, SECTION_TOKENS } from "../lib/atlas.js"; // TASKS.csv #1777 — listed with the page's placeholders
import { LAYOUT_FONTS, LAYOUT_DEFAULT_FONT } from "../lib/layoutFonts.js"; // TASKS.csv #2144
import { openHelp } from "../lib/help.js";
import { currentLanguage, t as tr } from "../lib/i18n.js";

// "Back", "Frame" and "Duplicate" are also a dialog's button, a map's framing and a copy that is one too many: their translations say that. Here the other languages use the word that fits
const here = (en, other) => (currentLanguage() === "en" ? en : other());
export const frameWord = () => here("Frame", () => { const w = tr("frame"); return w.charAt(0).toUpperCase() + w.slice(1); });

export function PanelTabs({ tab, onTab }) {
  const bar = useRef(null), name = { element: tr("Element"), page: tr("Page"), templates: tr("Templates") };
  const onKey = (e) => { const to = tabBeside(tab, e.key, document.documentElement.dir === "rtl"); if (!to) return; e.preventDefault(); onTab(to); bar.current.querySelector(`[data-side-tab="${to}"]`)?.focus(); };
  return (
    <div ref={bar} role="tablist" aria-label={tr("Layout tools")} className="tl-tabs" onKeyDown={onKey}>
      {PANEL_TABS.map((id) => <button key={id} type="button" data-btn-own="" data-side-tab={id} id={`ge-layout-tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`ge-layout-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => onTab(id)}><span>{name[id]}</span></button>)}
    </div>
  );
}
export const PanelPart = ({ id, tab, children }) => <div role="tabpanel" id={`ge-layout-${id}`} aria-labelledby={`ge-layout-tab-${id}`} hidden={tab !== id} className="tl-column">{children}</div>;

const HeadButton = ({ label, onClick, children, ...rest }) => <button type="button" data-btn-own="" className="sp-row-icon" aria-label={label} title={label} onClick={onClick} {...rest}>{children}</button>;
export function PanelHead({ Icon, name, sub = null, locked, onLock, onClose, helpPage = "layout" }) {
  return (
    <div className="tl-head">
      <i aria-hidden="true"><Icon size={18} strokeWidth={1.8} /></i>
      <div><b>{name}</b>{sub && (typeof sub === "string" ? <small title={sub}><bdi>{sub}</bdi></small> : sub)}</div>
      {onLock && <HeadButton label={tr("A locked element cannot be moved or resized (it can still be edited and deleted)")} aria-pressed={locked} data-lock="" onClick={onLock} style={{ color: locked ? "var(--color-text)" : "var(--color-text-secondary)", background: locked ? "var(--color-chosen-bg)" : undefined, boxShadow: locked ? "inset 0 0 0 1.5px var(--color-accent)" : undefined }}>{locked ? <Lock size={15} /> : <LockOpen size={15} />}</HeadButton>}
      <HeadButton label={`? ${name}`} data-step-help={helpPage} onClick={() => openHelp(helpPage)}><b>?</b></HeadButton>
      {onClose && <HeadButton label={tr("Close")} onClick={onClose}><X size={16} /></HeadButton>}
    </div>
  );
}

// one line of a card: its name, then its control
export const Row = ({ label, title, children, as: As = "label" }) => <As className="tl-row" title={title}><span>{label}</span>{children}</As>;
// a box or a list with its small heading over it
export const Over = ({ label, title, children }) => <label className="tl-field" title={title}><span>{label}</span>{children}</label>;
export const Switch = ({ label, title, children = null, ...input }) => <div className="tl-switch-row"><label className="tl-switch" title={title}><span>{label}</span><input type="checkbox" role="switch" {...input} /></label>{children}</div>;
export const NumBox = ({ unit = "", ...box }) => <div className="tl-box" dir="ltr"><NumberInput {...box} />{unit && <i>{unit}</i>}</div>;
export const Swatch = ({ value, onChange, label, small = false }) => <input type="color" className={small ? "tl-swatch tl-swatch--small" : "tl-swatch"} value={value} aria-label={label} title={label} onChange={(e) => onChange(e.target.value)} />;
export const Note = ({ warn = false, role, children, ...rest }) => <div role={role ?? (warn ? "status" : undefined)} className={warn ? "tl-note tl-note--warn" : "tl-note"} {...rest}>{children}</div>;
export function Line({ label, value, title, level, share = null }) { // a figure on its line; share (0 to 1): a bar under it
  return <div title={title} data-level={level || undefined}><div className="tl-line"><span>{label}</span><b><bdi dir="ltr">{value}</bdi></b></div>{share != null && <div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.round(100 * Math.min(1, Math.max(0, share)))}%` }} /></div>}</div>;
}
const IconGroup = ({ label, children }) => <div role="group" aria-label={label} className="tl-icons" dir="ltr">{children}</div>;
const IconButton = ({ Icon, label, on, onClick }) => <button type="button" data-btn-own="" aria-pressed={on} aria-label={label} title={label} onClick={onClick}><Icon size={15} /></button>;

// where the element stands, in millimetres: fields [{ k: "X", name: "X (mm)", value, onChange, min, step }]; auto: no number of its own ("auto": it grows with what it holds; fixed when it takes none)
export function PlaceCard({ fields, title, children }) {
  return (
    <div className="tl-card">
      <div className="tl-place" dir="ltr" title={title}>
        {fields.filter(Boolean).map(({ k, name, fixed, ...box }) => <label key={k} className="tl-box"><i>{k}</i>{fixed ? <span aria-label={name}>{tr("auto")}</span> : <NumberInput step="0.1" aria-label={name} placeholder={tr("auto")} {...box} />}</label>)}
      </div>
      {children}
    </div>
  );
}

// the text, and "Add": each button writes its placeholder where the cursor is (#5779); the three dots hold the page's other placeholders and the atlas's (#1777)
const FILL_NAME = { date: () => tr("Date"), page: () => tr("Page"), scale: () => tr("Scale"), crs: () => tr("CRS"), credits: () => tr("Credit"), north: () => tr("North") };
export function FillButtons({ field, onInsert }) { // field: a ref to the box that was last typed in
  const put = (token) => {
    const el = field.current; if (!el) return;
    const r = insertFill(el.value, token, el.selectionStart ?? null, el.selectionEnd ?? null);
    onInsert(r.text, el);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange?.(r.caret, r.caret); });
  };
  return (
    <div role="group" aria-label={tr("Add")} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <span className="tl-lab" title={tr("Filled in on show and print: project name, date, page number and name, page count, viewport scale, CRS, data credits, the maps' north and the grid-to-true angle.")}>{tr("Add")}</span>
      <div className="tl-chips">
        {TEXT_FILLS.map((k) => <button key={k} type="button" data-btn-own="" data-fill={k} className="tl-chip" title={`{${k}}`} onMouseDown={(e) => e.preventDefault() /* the cursor stays in the text */} onClick={() => put(k)}><span>{FILL_NAME[k]()}</span></button>)}
        <label className="tl-chip" title={tr("Left as written on this page; Atlas… fills them on each page it generates, from that page's hole or section.")}><span>⋯</span>
          <select value="" data-fill-more="" aria-label={tr("More")} onChange={(e) => e.target.value && put(e.target.value)}>
            <option value="">⋯</option>
            {MORE_FILLS.map((k) => <option key={k} value={k}>{`{${k}}`}</option>)}
            <optgroup label={tr("On atlas pages")}>{[...new Set([...HOLE_TOKENS, ...SECTION_TOKENS])].map((k) => <option key={k} value={k}>{`{${k}}`}</option>)}</optgroup>
          </select></label>
      </div>
    </div>
  );
}
export function TextCard({ sel, onText, fills = true }) {
  const box = useRef(null), many = sel.type === "text"; // #1868 — several lines (a title block, a note)
  const common = { ref: box, className: "tl-in", value: sel.text, onChange: (e) => onText(e.target.value), "aria-label": tr("Text") };
  return (
    <div className="tl-card">
      {many ? <textarea {...common} rows={Math.min(8, Math.max(2, String(sel.text || "").split("\n").length))} style={{ resize: "vertical" }} /> : <input {...common} />}
      {fills && <FillButtons field={box} onInsert={onText} />}
    </div>
  );
}

// TASKS.csv #2144 — the typeface, this element's or the whole page's
export const fontOf = (sel) => (LAYOUT_FONTS.some((f) => f.label === sel.fontFamily) ? sel.fontFamily : LAYOUT_DEFAULT_FONT);
export function FontRow({ sel, updateSelected, onWholePage }) {
  return (
    <div className="tl-font">
      <select className="tl-in" value={fontOf(sel)} aria-label={tr("Typeface")} onChange={(e) => updateSelected({ fontFamily: e.target.value === LAYOUT_DEFAULT_FONT ? undefined : e.target.value })} title={tr("Exo 2 is the app's own font. The others are drawn and printed with the fonts this computer has.")}>
        {LAYOUT_FONTS.map((f) => <option key={f.label} value={f.label} style={{ fontFamily: f.stack }}>{f.label}</option>)}
      </select>
      <button type="button" className="gs-btn" onClick={() => onWholePage(fontOf(sel))} title={tr("Every title, text, legend, table, title block, scale bar, north arrow and drill plan on this page takes this typeface.")}>{tr("Whole page")}</button>
    </div>
  );
}
// TASKS.csv #102 — size, colour, bold, italic, alignment of a title or a text; pt: its size in points
export function TypeRow({ sel, pt, onPt, ink, updateSelected }) {
  const bold = sel.bold ?? sel.type === "title", align = sel.align || "left";
  return (
    <div className="tl-type">
      <NumBox min="5" step="0.5" unit="pt" value={pt} aria-label={tr("Size (pt)")} onChange={onPt} />
      <Swatch value={sel.color || ink} label={tr("Colour")} onChange={(v) => updateSelected({ color: v })} />
      <IconGroup label={tr("Typeface")}><IconButton Icon={Bold} label={tr("Bold")} on={!!bold} onClick={() => updateSelected({ bold: !bold })} /><IconButton Icon={Italic} label={tr("Italic")} on={!!sel.italic} onClick={() => updateSelected({ italic: !sel.italic })} /></IconGroup>
      <IconGroup label={tr("Align")}>{[["left", AlignLeft, tr("Align left")], ["center", AlignCenter, tr("Align centre")], ["right", AlignRight, tr("Align right")]].map(([v, Icon, label]) => <IconButton key={v} Icon={Icon} label={label} on={align === v} onClick={() => { if (align !== v) updateSelected({ align: v }); }} />)}</IconGroup>
    </div>
  );
}

// TASKS.csv #102 — the frame of any element that has one; usual: its width when none was set (a viewport's is 1, the others' none)
export const frameNote = (sel, usual = 0) => { const w = sel.frameWidth ?? usual; return w > 0 ? `${tr("frame")} ${w}` : `${tr("frame")}: ${tr("none")}`; };
export function FrameFields({ sel, updateSelected, ink, usual = 0 }) {
  return (<>
    <Row label={tr("Frame width")} as="div">
      <NumBox min="0" value={sel.frameWidth ?? usual} aria-label={tr("Frame width")} onChange={(v) => updateSelected({ frameWidth: Math.max(0, Number(v) || 0) })} />
      <Swatch value={sel.frameColor || ink} label={tr("Colour")} onChange={(v) => updateSelected({ frameColor: v })} />
    </Row>
    <Row label={tr("Frame style")}>
      <select className="tl-in" value={sel.frameStyle || "solid"} onChange={(e) => updateSelected({ frameStyle: e.target.value })}><option value="solid">{tr("Solid")}</option><option value="dashed">{tr("Dashed")}</option><option value="double">{tr("Double")}</option></select>
    </Row>
  </>);
}
export const FrameFold = (p) => <AdvancedFold data-fine-tune="frame" summary={frameWord()} note={(p.sel.frameWidth ?? 0) > 0 ? String(p.sel.frameWidth) : tr("none")}><div className="tl-column"><FrameFields {...p} /></div></AdvancedFold>;
export const LookFold = ({ children = null, onWholePage, frame = true, ...p }) => <AdvancedFold data-fine-tune="look" summary={tr("Look")} note={[fontOf(p.sel), frame && frameNote(p.sel)].filter(Boolean).join(" · ")}><div className="tl-column"><FontRow {...p} onWholePage={onWholePage} />{children}{frame && <FrameFields {...p} />}</div></AdvancedFold>;

// TASKS.csv #909 — several selected: line them up, share out the gaps, copy them
const ALIGN = [["left", AlignStartVertical, () => tr("Left"), () => tr("Align left")], ["hcentre", AlignCenterVertical, () => tr("Centre"), () => tr("Align centre")], ["right", AlignEndVertical, () => tr("Right"), () => tr("Align right")],
  ["top", AlignStartHorizontal, () => tr("Top"), () => tr("Align top")], ["vcentre", AlignCenterHorizontal, () => tr("Middle"), () => tr("Align middle")], ["bottom", AlignEndHorizontal, () => tr("Bottom"), () => tr("Align bottom")]];
const PicButton = ({ Icon, label, title, onClick, id }) => <button type="button" data-btn-own="" data-square={id} title={title} aria-label={title} onClick={onClick}><Icon size={19} strokeWidth={1.8} /><span>{label}</span></button>;
export function SeveralCard({ onAlign, onSpread, onDuplicate }) {
  return (<>
    <div className="tl-card">
      <span className="tl-lab">{tr("Align")}</span>
      <div className="sp-squares tl-three" dir="ltr">{ALIGN.map(([k, Icon, label, title]) => <PicButton key={k} id={k} Icon={Icon} label={label()} title={title()} onClick={() => onAlign(k)} />)}</div>
      <span className="tl-lab">{tr("Equal gaps")}</span>
      <div className="sp-squares tl-two-up">
        <PicButton id="h" Icon={AlignHorizontalSpaceBetween} label={tr("Across")} title={tr("Equal gaps left to right (3 or more elements)")} onClick={() => onSpread("h")} />
        <PicButton id="v" Icon={AlignVerticalSpaceBetween} label={tr("Down")} title={tr("Equal gaps top to bottom (3 or more elements)")} onClick={() => onSpread("v")} />
      </div>
    </div>
    <button type="button" className="gs-btn gs-btn--block" onClick={onDuplicate} style={{ justifyContent: "center", marginBottom: 0, minHeight: 36 }}><Copy size={15} /> {here("Duplicate", () => tr("Copy"))}</button>
  </>);
}

// the five squares, always in sight. pages: [{ id, name }], the other pages an element can go to (#1484)
export function PanelFoot({ onFront, onBack, onCopy, onRemove, pages, onSend }) {
  return (
    <div className="tl-foot" role="group" aria-label={tr("Element")}>
      <Squares items={[
        { id: "front", Icon: BringToFront, label: tr("Front"), title: tr("Bring to front"), onClick: onFront },
        { id: "back", Icon: SendToBack, label: here("Back", () => tr("To back")), title: tr("Send to back"), onClick: onBack },
        { id: "copy", Icon: Copy, label: tr("Copy"), title: tr("Duplicate (Ctrl+D). Arrow keys move the selection 1 mm, with Shift 10 mm."), onClick: onCopy },
        { id: "page", Icon: FileOutput, label: tr("Page"), title: tr("Copy or move to another page"), disabled: !pages.length, onPick: (v) => { const at = v.indexOf(":"); onSend(v.slice(at + 1), v.slice(0, at) === "move"); },
          options: pages.flatMap((p) => [[`copy:${p.id}`, tr("Copy to {page}", { page: p.name })], [`move:${p.id}`, tr("Move to {page}", { page: p.name })]]) },
        { id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Remove element"), onClick: onRemove },
      ]} />
    </div>
  );
}
