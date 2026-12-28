// TASKS.csv #5853 (Matt's pick, 2026-12-26: style A, "Tiles") — the parts of a side panel: white cards on light grey (StepPane's column draws them), small pictures for a choice, tinted
// square buttons, number boxes with − and +, two large figures with bars under them. Gold is for the main action and what is chosen. The looks are app.css's tl-*. Imported only by lazy panels.
import React, { useLayoutEffect, useRef, useState } from "react";
import NumberInput from "./NumberInput.jsx";
import { DownMark, MinusMark, PlusMark } from "./foldMarks.jsx";
import { stepped, niceStep } from "../lib/niceStep.js";

// "Cell (m)" → ["Cell", "m"]: a box shows its unit inside; the whole label stays the box's name for a screen reader
export const splitUnit = (label) => { const m = /^(.*?)\s*[((]([^()()]*)[))]\s*$/.exec(label); return m ? [m[1], m[2]] : [label, ""]; };

// − value unit +; the arrow keys step it too. note: a word beside the name ("suggested"); allowEmpty: emptied, onChange(null)
export function StepBox({ label, name: called = label, title, note = null, placeholder, value, onChange, min = 0, max = null, disabled = false, allowEmpty = false, suggested = false }) {
  const [name, unit] = splitUnit(label), from = value === "" || value == null ? placeholder : value, go = (dir) => onChange(stepped(from, dir, min, max)), at = Number(from) || 0;
  const b = (dir, Icon) => <button type="button" data-btn-own="" tabIndex={-1} disabled={disabled || (dir < 0 && at <= (Number(min) || 0)) || (dir > 0 && max != null && at >= max)} aria-label={`${label} ${dir < 0 ? "−" : "+"}`} onClick={() => go(dir)}><Icon /></button>;
  return (
    <div className="tl-field" title={title}><span>{name}{note && <em> {note}</em>}</span>
      <div className="tl-box tl-box--step" dir="ltr">{b(-1, MinusMark)}<div className="tl-num"><NumberInput min={min} max={max} step={niceStep(at)} value={value} onChange={onChange} disabled={disabled} allowEmpty={allowEmpty} suggested={suggested} placeholder={placeholder} aria-label={called} />{unit && <i>{unit}</i>}</div>{b(1, PlusMark)}</div>
    </div>
  );
}

// a number box with its unit inside, for a value that may stay empty ("fit", "auto")
export function UnitBox({ label, title, ...box }) {
  const [name, unit] = splitUnit(label);
  return <label className="tl-field" title={title}><span>{name}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty aria-label={label} {...box} />{unit && <i>{unit}</i>}</div></label>;
}

// a list with the chosen one's unit at the end of the box: options [[value, text]]; short: what the closed box shows (the list keeps the whole text); name: what a screen reader calls it
// children: the options themselves, for a list with groups or greyed ones (short says what is chosen); onChange also gets the event
export function PickBox({ label, name = label, title, value, onChange, options = [], short, unit = "", children }) {
  const full = short ?? options.find(([v]) => v === value)?.[1] ?? "";
  return (
    <label className="tl-field" title={title || full}><span>{label}</span>
      <div className="tl-box tl-pick"><span aria-hidden="true">{full}</span>{unit && <i aria-hidden="true">{unit}</i>}<DownMark />
        <select aria-label={name} value={value} onChange={(e) => onChange(e.target.value, e)}>{children || options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></div>
    </label>
  );
}

// an ordinary list beside its name (a row of Fine-tune or Columns): the box shows the whole choice, on as many lines as it takes. A drop-down list alone cuts it (TASKS.csv #5779)
export function RowPick({ value, children, ...list }) {
  const all = React.Children.toArray(children), chosen = all.find((o) => o.props?.value === value) || all[0]; // [0]: as the list itself does for a value it does not hold
  return <div className="tl-pick cp-pick"><span aria-hidden="true">{chosen?.props.children}</span><DownMark /><select value={value} {...list}>{children}</select></div>;
}

// a list in a box, with a grey word at its end that says more of what is chosen ("2 m composites", a volume)
export const NotedBox = ({ note, children }) => <div className={`tl-box${note ? " tl-box--note" : ""}`} style={note ? { "--note": String(note).length } : undefined}>{children}{note && <i dir="auto">{note}</i>}</div>;

// one of a few, each with its picture: options [[value, name, tooltip, picture, disabled]]
export function PictureChoice({ label, options, value, onChange }) {
  return (
    <div className="tl-field tl-pics-in" role="group" aria-label={label}><span>{label}</span>
      <div className="tl-pics" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([v, name, tip, picture, off]) => <button key={v} type="button" data-btn-own="" aria-pressed={v === value} disabled={off} title={tip} onClick={() => { if (v !== value) onChange(v); }}>{picture}<span>{name}</span></button>)}
      </div>
    </div>
  );
}

// Square buttons in one row, a symbol over one word; when a word would not fit (220 px, Larger text, another language) they go on two rows, each as wide as its word: a word is never cut.
// items: { id, Icon, label, title, name (what a screen reader says, else the title), onClick, on (what it opens is open), pressed (a mode, on or off), disabled; options [[value, name]] with onPick: a list in place of onClick (#5779) }
export function Squares({ items }) {
  const box = useRef(null), [narrow, setNarrow] = useState(false), all = items.filter(Boolean);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => { const w = el.clientWidth, word = [...el.querySelectorAll("span")].reduce((a, s) => Math.max(a, s.offsetWidth), 0) + 6; if (w) setNarrow(word > (w - 4 * (all.length - 1)) / all.length); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  });
  return (
    <div ref={box} className={narrow ? "sp-squares sp-squares--wrap" : "sp-squares"}>
      {all.map(({ id, Icon, label, title = label, name = title, onClick, on, pressed, disabled, options, onPick, dropAs }) => options ? <label key={id} data-square={id} title={title} data-off={disabled || undefined}><Icon size={20} strokeWidth={1.8} /><span>{label}</span><select value="" disabled={disabled} aria-label={title} onChange={(e) => e.target.value && onPick(e.target.value)}><option value="">{title}</option>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label> : <button key={id} type="button" data-btn-own="" data-square={id} data-drop-as={dropAs} title={title} aria-label={name} aria-expanded={on} aria-pressed={pressed} disabled={disabled} onClick={onClick}><Icon size={20} strokeWidth={1.8} /><span>{label}</span></button>)}
    </div>
  );
}

// a result's figures, in Figures' own terms: tiles [name, value, note, level, tooltip, share]. The first two are large, one with a share (0 to 1) has a bar under it, the others are lines.
export function PanelFigures({ tiles }) {
  const all = tiles.filter(Boolean), big = all.filter((t) => t[5] == null).slice(0, 2), rest = all.filter((t) => !big.includes(t));
  return (
    <div className="tl-figures">
      <div className="tl-two">{big.map(([name, value, note, level, tip]) => <div key={name} title={tip} data-level={level || undefined}><span>{name}</span><b>{value}</b>{note && <small>{note}</small>}</div>)}</div>
      {rest.map(([name, value, note, level, tip, share]) => <div key={name} title={tip} data-level={level || undefined}>
        <div className="tl-line"><span>{name}</span><b>{value}</b></div>
        {share != null && <div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.round(100 * Math.min(1, Math.max(0, share)))}%` }} /></div>}
        {note && <small>{note}</small>}
      </div>)}
    </div>
  );
}
