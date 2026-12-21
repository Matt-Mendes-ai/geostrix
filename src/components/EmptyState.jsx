import React from "react";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4094

// a string prop is translated here (callers may pass English); an element is shown as given (TASKS.csv #786)
const trText = (x) => (typeof x === "string" ? tr(x) : x);

// TASKS.csv #309 — one shared empty state for every "there's nothing here yet" screen in the app.
//
// WHY THIS EXISTS. A visual-design review loaded the 37-hole sample project and tabbed across all
// seven module tabs. The four data-import tabs each answered "there is nothing here yet" in a
// DIFFERENT visual language: 3D View had a proper bordered card with an explanation and a
// Load-sample-project button (TASKS.csv #293/#294); Geochem had one line of centred grey text;
// Raster had two lines of centred grey text and no icon; Geophysics had a large faint icon over a
// twelve-line centre-aligned paragraph of ~10px grey technical prose about GeoTIFF/GXF/UBC formats
// — reference material rather than an invitation to do anything, and close to unreadable as a block
// because both edges are ragged. Three of the four gave the user nothing to click.
//
// The 3D View card was named as the model the others should follow, so this component IS that card,
// extracted verbatim rather than redesigned — same 520px max width, same near-opaque white ground,
// same border/radius/shadow/padding, same 14px semibold headline over 12px body at 1.55 line height,
// same primary button. ViewerModule now renders through this component too, so the pattern can't
// drift back apart: change the card here and all four tabs move together.
//
// SHAPE. icon + headline + one short sentence + one primary action, with two escape hatches:
//   • `children` — extra explanatory paragraphs, for a tab that genuinely needs them (3D View's
//     three paragraphs from #294 are exactly that case, and are NOT trimmed here — the review
//     called that screen the best in the app).
//   • `footnote` — the small muted caveat line under the button (3D View's "some layers in the
//     sample data are synthesized" note).
// Everything except `headline` is optional, so a tab with nothing to say beyond one sentence gets a
// one-sentence card rather than padding out to fill the template.
//
// LAYOUT NOTE: the wrapper is pointerEvents:none and only the card re-enables them, because on 3D
// View this card floats over a live WebGL canvas and must never swallow an orbit drag aimed at the
// scene behind it. Harmless on the tabs whose background is inert.
export default function EmptyState({ icon, headline, children, actionLabel, onAction, actionDisabled, actionTitle, onClose, footnote, secondary, wide = false }) { // wide: TASKS.csv #4094 — the 3D View's sample table
  return (
    <div style={wrap}>
      <div className="ge-card" style={{ ...card, position: "relative", ...(wide ? wideCard : null) }}>{/* TASKS.csv #3956 — the shared style-A card */}
        {onClose && <button data-btn-own="" type="button" onClick={onClose} aria-label={tr("Close")} title={tr("Close")} style={{ position: "absolute", top: 8, right: 8, border: "none", background: "transparent", cursor: "pointer", color: "var(--color-text-secondary)", fontSize: "var(--font-size-xl)", lineHeight: 1, padding: 2 }}>×</button>}{/* TASKS.csv #1327 */}
        <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 8 }}>
          {icon ? <span style={{ display: "flex", color: "var(--color-text-muted)", flexShrink: 0 }}>{icon}</span> : null}
          <div style={{ fontSize: "var(--font-size-lg)", color: "var(--color-text)", fontWeight: 600 }}>{trText(headline)}</div>
        </div>
        {!wide && children}
        {(actionLabel || secondary) && (
          <div className="ge-empty-actions" style={wide ? wideActions : { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>{/* TASKS.csv #3541 — the buttons share one grid (the css below drops a caller's own left margin) */}
            {actionLabel && (
              <button className="gs-btn gs-btn--primary" onClick={onAction} disabled={actionDisabled} title={trText(actionTitle)} style={{ ...primaryBtn, cursor: actionDisabled ? "default" : "pointer", opacity: actionDisabled ? 0.6 : 1 }}>{/* #4070 part 5 — the gold primary */}
                {trText(actionLabel)}
              </button>
            )}
            {secondary}
          </div>
        )}
        {wide && children && <MoreFold summary={tr("Your data")} open style={{ marginTop: 8, marginBottom: 0, flex: "none" }}>{children}</MoreFold>}{/* TASKS.csv #4094 — the card's own-data steps sit under the table; #5293 (a user: they missed them folded under the samples) — they start open, the card scrolls and the table shrinks to fit at 1366x768 */}
        {footnote && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 7, whiteSpace: "pre-line" /* #3541 — a footnote of several lines keeps them */ }}>{trText(footnote)}</div>}
      </div>
    </div>
  );
}

const wrap = { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", padding: 20 };
// #ffffffee (not a token): a deliberately TRANSLUCENT white so the 3D grid stays faintly visible
// behind the card. No token exists for a translucent surface and inventing one for a single use
// would be worse than this literal — see theme.js's adoption-status note (TASKS.csv #310).
const card = {
  pointerEvents: "auto", maxWidth: 520, background: "#ffffffee", // border, radius and shadow: .ge-card (#3956)
  padding: "18px 20px", color: "var(--color-text-secondary)", fontSize: "var(--font-size-base)", lineHeight: 1.55,
  // TASKS.csv #790 — never taller than the view: with large Windows text scaling or longer translations the centred
  // card spilled over the ribbon and the status bar (covering the "update available" button); now it scrolls inside
  maxHeight: "100%", overflowY: "auto", boxSizing: "border-box",
};
// TASKS.csv #4094 — the wide card holds a table that scrolls inside it, with its gold button always in view: its action area takes what is left (#5293: with Your data open the card itself scrolls only if the table is already at its least)
const wideCard = { maxWidth: 900, width: "100%", display: "flex", flexDirection: "column" };
const wideActions = { display: "flex", flexDirection: "column", gap: 8, flex: "1 1 auto", minHeight: "calc(var(--font-size-base) * 15)" }; // #5293: never below the filters, three table rows and the button, so the open Your data fold below scrolls the card instead of overlapping them
const primaryBtn = {
  padding: "8px 12px", fontSize: "var(--font-size-base)", fontFamily: "inherit", // the colours are the primary role's (#4070 part 5)
};
// Exported so a tab offering a second, equally-valid entry point (Geochem's "Import pXRF" next to
// "Import assays") gets a button that is visibly SECONDARY to the primary one rather than a second
// filled blue button competing with it. Same metrics as primaryBtn so the pair sits on one baseline.
export const emptyStateSecondaryBtn = {
  background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", color: "var(--color-text)",
  borderRadius: 6, padding: "8px 12px", fontSize: "var(--font-size-base)", fontFamily: "inherit", cursor: "pointer",
};
