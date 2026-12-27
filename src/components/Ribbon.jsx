// TASKS.csv #458 — Office-style ribbon. User request (2026-09-25): "I don't like how tools are displayed on
// the side bar. I wanna have a tool bar with user-friendly symbols, similar to what we have in the office
// suite." The module tabs (3D View, 3D Modelling, Geochem...) act as the ribbon's tabs; under them, one band
// of big labelled buttons in named groups. Clicking a button opens its dialog, toggles its tool, or shows
// that tool's panel in the sidebar (a task pane, see TaskPaneHeader) — the sidebar keeps the data.
//
// App.jsx renders ONE empty band (.ge-ribbon) under the module tabs and provides it through
// RibbonSlotContext; each module portals its own <Ribbon> into it. The band's height is therefore the
// same on every tab (no layout jump when switching, the #309 lesson), while each module owns its buttons
// and their state. A module that is mounted but hidden (ViewerModule stays mounted, #225) must not render
// its ribbon — pass show={false}.
import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useUiMode } from "../lib/uiMode.js"; // TASKS.csv #748 — Simple / Advanced
import { createPortal } from "react-dom";
import { X, Ellipsis } from "./icons.js";
import { clearOverflow, fitByOverflow, hideLastTool, labelLines, ribbonFitKey, ribbonNeedsFit, shownCount } from "../lib/overflowFit.js"; // TASKS.csv #4074 — the last tools of a group go into its More menu
import { t } from "../lib/i18n.js"; // TASKS.csv #786 — every tab's ribbon labels, captions and tooltips translated here
import { helpIdForPane, openHelp } from "../lib/help.js"; // TASKS.csv #1966 — the "?" of a tool pane
import { noticeText, noticeLevel } from "../lib/notices.js"; // TASKS.csv #1602
import { useTextSize } from "../lib/useTextSize.js"; // TASKS.csv #3900 — a new text size re-fits the band
import { useToolInfo } from "./HoverToolInfo.jsx"; // TASKS.csv #3940 — the styled info card on every tool
import { twoTone } from "./ribbonIcons.jsx"; // TASKS.csv #3958 — the ribbon's two-tone look
import RibbonMenu from "./RibbonMenu.jsx"; // TASKS.csv #5657 — the More menu's keyboard

export const RibbonSlotContext = createContext(null);

// TASKS.csv #5717 — a name's words for .ge-ribbon-label, broken where it takes two lines. The space stays before the break, so the text reads the
// same to Find, a screen reader and the More menu (which shows it on one line).
export const ribbonWords = (text) => {
  const [a, b] = labelLines(text);
  return b === undefined ? a : [`${a} `, <br key="br" />, b];
};

export function Ribbon({ children, show = true, label = "Tools" }) {
  const slot = useContext(RibbonSlotContext);
  const { mode, setMode } = useUiMode();
  const innerRef = useRef(null);
  const [hidden, setHidden] = useState(0);
  // #748 — how many tools Simple mode is hiding on this tab (counted from the rendered buttons, so it is always right)
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const n = mode === "simple" ? [...el.querySelectorAll(".ge-ribbon-btn:not(.ge-ribbon-more-btn)")].filter((b) => b.closest(".ge-adv")).length : 0; // TASKS.csv #4256 (3) — the two More buttons of the Draw and Next step groups are not hidden tools
    if (n !== hidden) setHidden(n);
    // TASKS.csv #2272 (review #2174) — a tab whose ribbon has no Advanced group (Surface Geology: the same 8 tools either way) says so to the
    // Simple / Advanced toggle beside it (app.css hides the toggle there), so the toggle does not read as a hidden feature set
    const levels = el.querySelector(".ge-adv") ? "2" : "1";
    if (slot && slot.dataset.levels !== levels) slot.dataset.levels = levels;
  });
  // TASKS.csv #787 — fit the band: when the groups are wider than the window (Advanced mode at 1,024 px, longer
  // labels in Spanish / Portuguese / French / Arabic), groups collapse to icon-only buttons from the last one back
  // until it fits. The band itself never scrolls (overflow would clip the popovers that drop below it, #449).
  // Re-measured only when the band's width or what is in it changes (ribbonFitKey, #5539), never on an ordinary re-render.
  const fitted = useRef(null), fitRef = useRef(null);
  const [textSizeNow] = useTextSize();
  const fit = () => {
    const el = innerRef.current;
    if (!el) return;
    const groups = [...el.querySelectorAll(":scope > .ge-ribbon-group")];
    groups.forEach((g) => { g.removeAttribute("data-compact"); g.removeAttribute("data-two"); g.querySelector(":scope > .ge-ribbon-caption")?.style.removeProperty("min-width"); clearOverflow(g.querySelector(":scope > .ge-ribbon-items")); });
    el.removeAttribute("data-snug"); el.removeAttribute("data-tight"); el.removeAttribute("data-wrap");
    // TASKS.csv #1187, #1293 — narrower labelled buttons before any label is given up: 16 of Geochem's 27 tools were bare icons at 1,424 px
    if (el.scrollWidth > el.clientWidth + 1) el.setAttribute("data-snug", "");
    // TASKS.csv #5661 (Matt: "yes to all four"; #4201 did this at Text size Larger only) — the names are not given up: the tools that do not fit go into
    // their group's More menu first (every tool stays reachable), and a group is only reduced to icons when that was not enough
    const compactGroups = () => {
      for (let i = groups.length - 1; i >= 0 && el.scrollWidth > el.clientWidth + 1; i--) {
        if (getComputedStyle(groups[i]).display === "none") continue; // hidden in Simple mode
        groups[i].setAttribute("data-compact", "");
      }
      // #5717 — compacting from the end can free more than was needed (three nameless groups beside 45 px of room): names back, first group first
      for (const g of groups) {
        if (!g.hasAttribute("data-compact")) continue;
        g.removeAttribute("data-compact");
        if (el.scrollWidth > el.clientWidth + 1) g.setAttribute("data-compact", "");
      }
    };
    // TASKS.csv #1292 — Geochem has 27 tools: icon-only was still 114 px too wide at 1,024 px and ran under the mode toggle.
    // Tighter buttons, then (TASKS.csv #4074) a group's last tools into its More menu, never dropped. The second row this used to try
    // (data-wrap) sat under a band of fixed height, so its tools were cut off at 1,366 px: Jensen on the Geochem ribbon.
    if (el.scrollWidth > el.clientWidth + 1) el.setAttribute("data-tight", "");
    if (el.scrollWidth > el.clientWidth + 1) {
      const holders = groups.filter((g) => getComputedStyle(g).display !== "none").map((g) => g.querySelector(":scope > .ge-ribbon-items")).filter((h) => h && h.querySelector(":scope > [data-more-wrap]"));
      fitByOverflow({
        fits: () => el.scrollWidth <= el.clientWidth + 1,
        groups: () => holders.map((h) => ({ width: h.parentElement.offsetWidth, visible: shownCount(h) })),
        hideLast: (i) => hideLastTool(holders[i]),
      });
    }
    if (el.scrollWidth > el.clientWidth + 1) compactGroups(); // the last resort: a group with no More menu, or one tool a group is still too wide
    // TASKS.csv #5717 — a heading an icon-only group would cut ("Falhas e estrutura") takes a second line, from the height its icons leave free
    for (const g of groups) {
      const c = g.hasAttribute("data-compact") && g.querySelector(":scope > .ge-ribbon-caption");
      if (c && c.scrollHeight > c.clientHeight + 1) g.setAttribute("data-two", "");
    }
    // #5717 — a heading still cut (a word wider than its one icon: "Volúmenes") takes the width it needs, only where the band has it
    const over = () => el.scrollWidth > el.clientWidth + 1;
    for (const g of groups) {
      const c = g.hasAttribute("data-compact") && g.querySelector(":scope > .ge-ribbon-caption");
      if (!c) continue;
      const cut = () => c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1;
      for (let w = c.clientWidth + 4; cut() && !over() && w <= 120; w += 4) c.style.minWidth = `${w}px`;
      if (cut() || over()) c.style.minWidth = "";
    }
  };
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    // TASKS.csv #2173 — no clientWidth here: reading it on every render forced a layout of the whole page each time the module re-rendered
    // (1.1 s while a 10,544-hole project opened). A width change is the ResizeObserver's job below; textContent needs no layout.
    fitRef.current = fit; // #5539 — the observer below was made on an earlier render: it must fit with today's text size
    const key = ribbonFitKey(el, mode, textSizeNow);
    if (ribbonNeedsFit(fitted.current, el, key)) { fit(); fitted.current = { el, key: ribbonFitKey(el, mode, textSizeNow) }; }
  });
  useEffect(() => {
    if (!slot || !show || typeof ResizeObserver === "undefined") return undefined;
    let w = slot.clientWidth;
    const ro = new ResizeObserver(() => { if (slot.clientWidth !== w) { w = slot.clientWidth; fitRef.current?.(); } }); // compacting never changes the band's width: no loop
    ro.observe(slot);
    return () => ro.disconnect();
  }, [slot, show]);
  if (!slot || !show) return null;
  return createPortal(
    <div ref={innerRef} className={`ge-ribbon-inner${mode === "simple" ? " ge-ribbon-simple" : ""}`} role="toolbar" aria-label={t(label)}>
      {children}
      {hidden > 0 && (
        <div className="ge-ribbon-group ge-ribbon-more">
          <div className="ge-ribbon-items">
            <button data-btn-own="" type="button" className="ge-ribbon-btn" onClick={() => setMode("advanced")} title={t("Show every tool on this tab (switches to All tools).")}>
              <span className="ge-ribbon-more-count">+{hidden}</span>
              <span className="ge-ribbon-label">{ribbonWords(t("Show all"))}</span>{/* #1221 — it switches the mode; "more tools" read as a menu */}
            </button>
          </div>
          <div className="ge-ribbon-caption">{t("Advanced")}</div>
        </div>
      )}
    </div>, slot);
}

// advanced (#748): the whole group is hidden in Simple mode
// TASKS.csv #4074 — every tool of a group stays reachable at any width: when the band cannot fit (Ribbon fit), the group's last tools are hidden in
// the band (data-ovf) and this group's "More" button opens them in a menu under it. Each child sits in its own slot, so the n-th slot is the n-th
// child and the menu can show the same elements again (a copy of a button, its popover with it); a ref a child was given is left to the band's copy.
export function RibbonGroup({ label, children, advanced = false }) {
  const holder = useRef(null);
  const [menu, setMenu] = useState(null); // while open: where the menu sits and the first tool in it
  const { mode } = useUiMode();
  const kids = React.Children.toArray(children);
  const openMenu = (btn) => {
    if (menu) { setMenu(null); return; }
    const from = Number(holder.current?.getAttribute("data-overflow-from"));
    if (!(from >= 0)) return;
    const r = btn.getBoundingClientRect();
    setMenu({ btn, from, top: Math.round(r.bottom) + 2, x: r.left > window.innerWidth / 2 ? window.innerWidth - Math.round(r.right) : Math.round(r.left), end: r.left > window.innerWidth / 2 });
  };
  return (
    <div className={`ge-ribbon-group${advanced ? " ge-adv" : ""}`} role="group" aria-label={t(label)}>
      <div className="ge-ribbon-items" ref={holder}>
        {kids.map((c, i) => <div key={c.key ?? i} className="ge-ribbon-slot">{c}</div>)}
        <div className="ge-ribbon-more-wrap" data-more-wrap="">
          <button data-btn-own="" type="button" className="ge-ribbon-btn ge-ribbon-more-btn" aria-haspopup="menu" aria-expanded={!!menu} title={`${t("More")}: ${t(label)}`}
            onClick={(e) => openMenu(e.currentTarget)}>
            <Ellipsis size={22} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="ge-ribbon-caption" title={t(label)}>{t(label)}</div>
      {menu && <OverflowMenu menu={menu} label={`${t("More")}: ${t(label)}`} simple={mode === "simple"} onClose={() => setMenu(null)}>
        {kids.slice(menu.from).map((c, i) => <div key={c.key ?? i} role="none">{c.props?.buttonRef ? React.cloneElement(c, { buttonRef: undefined }) : c}</div>)}
      </OverflowMenu>}
    </div>
  );
}

// The More menu: under the button, over the band, closed by a click elsewhere (another group's More too, #5658: one menu at a time), Escape, a resize,
// or choosing a tool (a tool that opens its own popover keeps it open).
function OverflowMenu({ menu, label, simple, onClose, children }) {
  useEffect(() => {
    const down = (e) => { if (!e.target.closest?.(".ge-ribbon-menu") && !menu.btn.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("mousedown", down); window.addEventListener("click", down, true); window.addEventListener("keydown", key); window.addEventListener("resize", onClose);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("click", down, true); window.removeEventListener("keydown", key); window.removeEventListener("resize", onClose); };
  }, [menu, onClose]);
  const style = { top: menu.top, ...(menu.end ? { right: menu.x } : { left: menu.x }) };
  return createPortal(
    <RibbonMenu label={label} onClose={onClose} className={`ge-ribbon-menu${simple ? " ge-ribbon-simple" : ""}`} style={style}
      onClick={(e) => { const m = e.currentTarget, b = e.target.closest?.(".ge-ribbon-btn"); if (b && !b.hasAttribute("aria-expanded")) setTimeout(() => { if (m.contains(document.activeElement)) menu.btn.focus(); onClose(); }, 0); }}>
      {children}
    </RibbonMenu>, document.body);
}

// Icon colours by kind of action — the friendly, colour-coded look of an office ribbon, from a small fixed
// palette (all >= 3:1 against the ribbon background, WCAG 1.4.11 for graphics).
export const RIBBON_TONES = {
  data: "#2f6fe0",     // import / database / files
  view: "#6b4fbb",     // what the view shows
  section: "#b0612a",  // sections, slices, cuts
  analyse: "#1f7a63",  // measure, QC, statistics
  model: "#2e7d4f",    // modelling
  output: "#b23a5a",   // snapshot / export / print
  neutral: "#55606e",
};

// TASKS.csv #566 — disabledReason: a disabled button that says what it needs ("Import assays first"). It stays in the
// Tab order (aria-disabled, clicks ignored) with the reason first in its tooltip and accessible description; a
// plain `disabled` button is skipped by the keyboard, so a screen-reader user never learned why it was off.
// expanded (TASKS.csv #595): for a button that shows / hides a task pane or popover, aria-expanded instead of
// aria-pressed, so a screen reader announces "expanded / collapsed" rather than a toggle.
const SR_ONLY = { position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };
// TASKS.csv #3940 (Matt: "I want this nice pop up info box for every tool") — the title is no longer a plain native tooltip:
// hovering or keyboard-focusing a button shows the same styled card as the 3D View's own buttons (heading = the label, body =
// the title; a disabled button's body leads with its disabledReason). Not while the button's own menu is open (#3928, `expanded`).
// The body is also the button's aria-describedby, so a screen reader hears it on focus; there is no native title beside the card.
export function RibbonButton({ icon: Icon, label: label0, title: title0, onClick, active, expanded, disabled = false, disabledReason: reason0, tone = "neutral", ariaLabel: aria0, children, buttonRef, advanced = false }) {
  const label = t(label0), title = t(title0), disabledReason = t(reason0), ariaLabel = t(aria0); // #786
  const soft = disabled && !!disabledReason;
  const anchorRef = useRef(null);
  const setRef = useCallback((el) => { anchorRef.current = el; if (typeof buttonRef === "function") buttonRef(el); else if (buttonRef) buttonRef.current = el; }, [buttonRef]);
  const body = soft ? (title ? `${disabledReason} — ${title}` : disabledReason) : title; // #566: the reason first
  const info = useToolInfo({ anchorRef, title: label, text: body || undefined, suppress: expanded === true });
  return (
    <div className={`ge-ribbon-cell${advanced ? " ge-adv" : ""}`}>
      <button data-btn-own=""
        ref={setRef}
        type="button"
        className={`ge-ribbon-btn${active ? " active" : ""}${soft ? " is-disabled" : ""}`}
        aria-pressed={expanded === undefined ? active : undefined /* #5659: a switch says on or off, a command (no `active`) neither */}
        aria-expanded={expanded}
        aria-label={ariaLabel || label}
        aria-disabled={soft || undefined}
        aria-description={soft ? disabledReason : undefined}
        aria-describedby={body ? info.descId : undefined}
        onClick={soft ? undefined : onClick}
        disabled={disabled && !soft}
        {...info.handlers}
      >
        {Icon && <Icon size={22} strokeWidth={1.7} color={disabled ? undefined : RIBBON_TONES[tone] || tone} aria-hidden="true" {...twoTone(Icon)} />}{/* twoTone: #3958 */}
        <span className="ge-ribbon-label">{ribbonWords(label)}</span>
      </button>
      {body && <span id={info.descId} style={SR_ONLY}>{body}</span>}
      {info.card}
      {children /* popover, inline setting... rendered under / beside the button */}
    </div>
  );
}

// Header for a tool shown in the sidebar (a "task pane"): its name and a close button that returns the
// sidebar to the module's data.
// TASKS.csv #595 — focus: a pane opened from a ribbon button takes focus to its title, so a keyboard user lands in
// the pane instead of Tabbing through the rest of the ribbon; when it closes and focus would otherwise fall to
// <body> (its close button just disappeared), focus goes back to the button that opened it.
// TASKS.csv #1602 (review #1497, Lawyers) — a tool's outcome where it was clicked. 'Build the model (GemPy)' said why it
// could not run only in the sidebar's message list, 13,700 px down below 446 hole rows (the toast over the view fades).
// The newest message since this pane opened shows under its header until dismissed; mount it with key={the pane} so
// opening another pane starts from its own first message.
// TASKS.csv #4070 — compact (the step panes): the message as one line, its first sentence, with the whole text one click away; a run's 150-word
// data-support message filled the Grade shell pane above its own tools
export const firstSentence = (text, maxWords = 14) => {
  const s = String(text || "").trim(), m = s.match(/^.*?[.!?:;](?=\s|$)/), head = (m ? m[0] : s).replace(/[:;]$/, "");
  const w = head.split(/\s+/);
  return w.length > maxWords ? `${w.slice(0, maxWords).join(" ")}…` : head.length < s.length ? `${head}…` : head;
};
export function PaneNotice({ notices, compact = false }) {
  const [from, setFrom] = useState(() => notices.length);
  const [all, setAll] = useState(false); // TASKS.csv #1542 — a run's several lines (fit per surface, each violation), not only its last
  const [open, setOpen] = useState(false); // #4070 — compact: the whole text shown
  if (notices.length < from) setFrom(notices.length); // the list was cleared or swapped (another project tab)
  if (notices.length <= from) return null;
  const n = notices[notices.length - 1], err = noticeLevel(n) === "error", count = notices.length - from;
  const short = compact && !open && !all; // #4070 — one line: the first sentence, the whole text in its tooltip and one click away ("…")
  const line = short ? firstSentence(noticeText(n)) : null, cut = short && (line !== String(noticeText(n) || "").trim() || count > 1);
  return (
    <div className="ge-pane-notice" role="status" style={{ display: "flex", gap: 6, alignItems: short ? "center" : "flex-start", margin: short ? "0 0 8px" : "0 0 10px", padding: short ? "4px 8px" : "6px 8px", borderRadius: short ? 12 : 6, fontSize: "var(--font-size-sm)", lineHeight: 1.45,
      background: err ? "var(--color-danger-bg)" : "var(--color-bg)", color: err ? "var(--color-danger-text)" : "var(--color-text)", border: `1px solid ${err ? "var(--color-danger-border, var(--color-border))" : "var(--color-border)"}` }}>
      {short ? (<>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={noticeText(n)}>{line}</span>
        {cut && <button type="button" className="gs-btn gs-btn--quiet gs-btn--sm" style={{ padding: "0 6px" }} onClick={() => setOpen(true)} aria-expanded={false} title={t("More")}>…</button>}
      </>) : (
      <span style={{ flex: 1, minWidth: 0, maxHeight: all ? 260 : undefined, overflowY: all ? "auto" : undefined }}>
        {all ? notices.slice(from).map((m, i) => <div key={i} style={{ marginBottom: 3 }}>{noticeText(m)}{m?.more && <details style={{ marginTop: 2 }}><summary style={{ cursor: "pointer" }}>{t("More")}</summary><div style={{ whiteSpace: "pre-line" }}>{m.more}</div></details>}</div>) : noticeText(n)}
        {!all && n?.more && <details style={{ marginTop: 3 }}><summary style={{ cursor: "pointer" }}>{t("More")}</summary><div style={{ maxHeight: 200, overflowY: "auto", whiteSpace: "pre-line" }}>{n.more}</div></details>}{/* TASKS.csv #3986 — a notice's details */}
        {count > 1 && <span role="button" tabIndex={0} onClick={() => setAll((a) => !a)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAll((a) => !a); } }} style={{ display: "block", marginTop: 3, color: err ? "inherit" /* the error box is dark */ : "var(--color-accent-dark)", textDecoration: "underline", cursor: "pointer" }}>{all ? t("Show the last one") : t("Show all {n} messages since this pane opened", { n: count })}</span>}
      </span>)}
      <button data-btn-own="" type="button" className="ge-pane-close" onClick={() => setFrom(notices.length)} aria-label={t("Dismiss message")} title={t("Dismiss")}><X size={12} /></button>
    </div>
  );
}
export function TaskPaneHeader({ title, onClose, icon: Icon, tone = "neutral", helpId = null, sub = null /* #5853: a line under the name */ }) {
  const help = helpId || helpIdForPane(title); // #1966 — a pane whose title is passed already translated gives its helpId
  const titleRef = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    if (!opener?.closest?.(".ge-ribbon")) return undefined; // opened some other way (restored, a link): leave focus alone
    titleRef.current?.focus();
    return () => setTimeout(() => {
      const a = document.activeElement;
      if ((!a || a === document.body) && opener.isConnected) opener.focus();
    }, 0);
  }, []);
  return (
    <div className="ge-pane-header">
      {Icon && <Icon size={16} strokeWidth={1.8} color={RIBBON_TONES[tone] || tone} aria-hidden="true" />}
      <span ref={titleRef} tabIndex={-1} className="ge-pane-title">{t(title)}{sub}</span>
      {help && <button data-btn-own="" type="button" className="ge-pane-close ge-pane-help" onClick={() => openHelp(help)} aria-label={t("Help: {name}", { name: t(title) })} title={t("Help for this tool (F1, works offline)")}>?</button>}
      {onClose && <button data-btn-own="" type="button" className="ge-pane-close" onClick={onClose} aria-label={t("Close {name}", { name: t(title) })} title={t("Close — back to the data")}><X size={14} /></button>}
    </div>
  );
}
