import React, { useState } from "react";
import { X, Keyboard, Info, Cpu } from "./icons.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { overlay, backdropProps } from "../lib/modalStyles.js";
import { version as APP_VERSION, description as APP_TAGLINE } from "../../package.json"; // #648 — one tagline: About + Windows app details
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { HIDDEN_TABS } from "../lib/features.js"; // TASKS.csv #3897

// TASKS.csv #32 — keyboard shortcuts reference. Lists exactly what electron/main.js's Menu template
// actually wires up (kept next to that file's accelerators deliberately, so this can't silently drift
// out of sync the way a hand-maintained doc page tucked away in README would) rather than aspirational
// shortcuts that don't exist yet. Shares a "Help" modal with a small About tab, since "About GeoStrix"
// used to send a menu action nothing on this side handled — a dead menu item, fixed here as a small
// drive-by since this is the same Help menu/same file already being touched for #32.
const SHORTCUT_GROUPS = [ // tr() where they are drawn (#5891)
  {
    title: "File",
    items: [
      ["Ctrl/Cmd+N", "New project"],
      ["Ctrl/Cmd+O", "Open project…"],
      ["Ctrl/Cmd+S", "Save project (to its own file; asks where only the first time)"],
      ["Ctrl/Cmd+Shift+S", "Save project as…"], // #553
      ["Ctrl/Cmd+I", "Import (the current tab's main import: collars, assays, point survey or raster)"], // #565
      ["Ctrl/Cmd+P", "Export PDF (of the Layout page)"],
    ],
  },
  {
    title: "Edit",
    items: [
      ["Ctrl/Cmd+Z", "Undo"],
      ["Ctrl/Cmd+Shift+Z", "Redo"],
      ["Ctrl+Y", "Redo (Windows habit)"],
    ],
  },
  {
    title: "Navigation",
    // #565 — Ctrl+1..9 in tab order. #750: geoML models are a 3D Modelling tool; #749: Maps holds rasters, terrain, boundaries, CRS.
    // TASKS.csv #3897: a switched-off tab takes no number, as in electron/main.js's menu. TASKS.csv #3890: the Basic tabs come first.
    items: [["StrixViewer", "viewer"], ["Maps", "maps"], ["Layout", "layout"], ["Geological Mapping", "surface"], ["3D Modelling", "modelling"],
      ["Geochem", "geochem"], ["Geophysics", "geophysics"], ["Targeting", "targeting"], ["Mine Design", "minedesign"]]
      .filter(([, id]) => !HIDDEN_TABS.includes(id)).map(([label], i) => [`Ctrl/Cmd+${i + 1}`, label]),
  },
  {
    title: "Tools",
    items: [
      ["Ctrl/Cmd+Shift+C", "Draw a cross-section (click two points on the view)"], // #565
      ["Ctrl/Cmd+K", "Find a tool"], // #5214
      ["Ctrl/Cmd+/", "This shortcuts reference"],
      ["F1", "The help pages (offline), opened at the tool you are in when it has a page"], // TASKS.csv #3534
    ],
  },
  {
    title: "Window zoom (text size, not the 3D view)", // TASKS.csv #2045 — read as 3D-view zoom; the 3D view zooms with the wheel
    items: [
      ["Ctrl/Cmd+0", "Reset the window zoom"],
      ["Ctrl/Cmd+= / -", "Window zoom in / out"],
    ],
  },
  {
    // TASKS.csv #212 — user report: middle-mouse drag panning the 3D view sometimes comes through as
    // a rotate instead, on some mouse hardware/driver setups. Shift+Left-drag was added as a reliable
    // pan gesture that doesn't depend on the middle button being reported correctly at all — listed
    // here so it's discoverable without needing to hit that bug first.
    title: "3D view mouse controls",
    items: [
      ["Left-drag", "Rotate/orbit"],
      ["Right-drag, middle-drag or Shift+Left-drag", "Pan"], // TASKS.csv #2213 — right-drag pans
      ["Scroll", "Zoom in / out"],
      ["+ / - (the 3D view focused: click it first)", "Zoom in / out"], // TASKS.csv #2788
      ["Home (the 3D view focused)", "Fit the view, as the Fit button"], // TASKS.csv #2788
      ["T / B (pointer over the 3D view)", "Top / bottom view, as the Top and Bottom buttons"], // TASKS.csv #4005
      ["N / S / E / W (pointer over the 3D view)", "Look level from the north / south / east / west side; the target and distance stay"], // TASKS.csv #4005
      ["Right-click (without dragging)", "Context menu"], // #2043
      ["Shift+F10 or the Menu key", "Context menu from the keyboard (the focused 3D view or a sidebar row); arrows move, Enter chooses, Escape closes"], // TASKS.csv #730
    ],
  },
  {
    title: "Layout page",
    items: [
      ["Delete / Backspace", "Delete the selected element(s)"],
      ["Ctrl/Cmd+Click", "Add/remove an element from the selection — drag any of them to move the whole group together"],
    ],
  },
];

// TASKS.csv #391 — what the optional Python engine does, in the app. The status bar's "Py" tooltip used to
// point at python-sidecar/README.md, which the installer doesn't ship, and only on hover.
const PY_STATUS_TEXT = {
  connected: "Running.",
  standby: "Idle — it starts by itself the first time one of the features below needs it.",
  checking: "Checking…",
  unavailable: "Not available right now.",
};
function PythonHelp({ pyStatus }) {
  const p = { margin: "0 0 10px" };
  return (
    <div style={{ padding: 20, fontSize: "var(--font-size-base)", color: "var(--color-text-caption)", lineHeight: 1.6, overflowY: "auto" }}>
      <p style={p}>{tr("A built-in Python engine runs the heaviest calculations, only on this computer. It starts when first needed (up to a minute on a slow machine).")}</p>
      <p style={p}><b style={{ color: "var(--color-text)" }}>{tr("Status:")}</b> {tr(PY_STATUS_TEXT[pyStatus] || PY_STATUS_TEXT.unavailable)}</p>
      <div style={{ fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", margin: "14px 0 6px" }}>{tr("Features that use it")}</div>
      <ul style={{ margin: "0 0 10px", paddingLeft: 18 }}>
        <li>{tr("Implicit geological modelling (GemPy) — 3D Modelling tab")}</li>
        <li>{tr("Magnetic and gravity forward models and inversions (SimPEG) — Geophysics › Inversion")}</li>
        <li>{tr("2D DC resistivity / IP inversion (SimPEG) — Geophysics › DC / IP")}</li>
      </ul>
      <p style={p}>{tr("Everything else — importing, the 3D view, geochemistry, grade shells, sections, layouts, maps, rasters and reprojection — works without it.")}</p>
      <div style={{ fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", margin: "14px 0 6px" }}>{tr("If it doesn't start")}</div>
      <ol style={{ margin: 0, paddingLeft: 18 }}>
        <li>{tr("Try the feature again after a minute — the first start unpacks its libraries.")}</li>
        <li>{tr("Check your antivirus: some (Bitdefender, for one) block or quarantine")}{" "}<code>geostrix-sidecar.exe</code>{" "}{tr("in the GeoStrix install folder, or its connection to this computer. Restore it / allow it, then restart GeoStrix.")}</li>
        <li>{tr("Reinstall GeoStrix with the latest installer from the GitHub releases page.")}</li>
      </ol>
    </div>
  );
}

export default function ShortcutsModal({ initialTab = "shortcuts", onClose, pyStatus }) {
  useEscapeKey(onClose); // TASKS.csv #238
  useFocusTrap(); // TASKS.csv #238
  const [tab, setTab] = useState(initialTab);
  return (
    <div style={overlay} {...backdropProps(onClose)}>
      <div style={panel} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div style={header}>
          <div style={{ display: "flex", gap: 4 }}>
            <TabBtn active={tab === "shortcuts"} onClick={() => setTab("shortcuts")} icon={<Keyboard size={14} />} label={tr("Shortcuts")} />
            <TabBtn active={tab === "python"} onClick={() => setTab("python")} icon={<Cpu size={14} />} label={tr("Python features")} />
            <TabBtn active={tab === "about"} onClick={() => setTab("about")} icon={<Info size={14} />} label={tr("About")} />
          </div>
          <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
        </div>

        {tab === "python" ? <PythonHelp pyStatus={pyStatus} /> : tab === "shortcuts" ? (
          <div style={{ padding: 16, overflowY: "auto", display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.5 }}>{tr("The keyboard shortcuts that exist today. Undo / Redo step through content changes (imports, deletes, moves, edits); in a text field, Ctrl/Cmd+Z undoes typing.")}</div>
            {SHORTCUT_GROUPS.map((g) => (
              <div key={g.title}>
                <div style={{ fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr(g.title)}</div>
                {g.items.map(([keys, desc]) => (
                  <div key={keys} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0" }}>
                    <span style={kbd}>{tr(keys)}</span>
                    <span style={{ fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>{tr(desc)}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: 20, fontSize: "var(--font-size-base)", color: "var(--color-text-caption)", lineHeight: 1.7 }}>
            {/* TASKS.csv #310 — About used to be five lines of plain text with no mark on it at all,
                despite the owl already being the app icon, the splash graphic and the favicon. This is
                the one screen whose entire job is to say what the product IS, so the identity belongs
                here more than anywhere else. Uses the SAME "./favicon.png" the index.html splash does
                rather than importing assets/geostrix-mark-64.png through Vite: that file already ships
                in public/, resolves identically under the dev server, the browser-fallback build and
                the packaged file:// load, and reusing it means the mark can never drift between the
                splash and About. 256px source drawn at 52px, so it stays crisp on a HiDPI display. */}
            <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12 }}>
              <img src="./favicon.png" alt="" width={52} height={52} style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: "var(--font-size-xl)", color: "var(--color-accent-dark)", fontWeight: 600 }}>{tr("GeoStrix")}</div>
                {/* TASKS.csv #246 — found by a pre-release review: no version was shown anywhere at rest,
                    only briefly in a self-clearing status-bar message after a manual update check. Read
                    straight from package.json (a plain Vite JSON import, works identically in the desktop
                    build and the browser-fallback dev path — no IPC needed for a value this static). */}
                <div style={{ color: "var(--color-text-muted)" }}>{tr("Version {APP_VERSION}", { APP_VERSION })}</div>
                <div style={{ color: "var(--color-text-muted)" }}>{tr(APP_TAGLINE)}</div>
                {/* TASKS.csv #647 — the author, linked to his LinkedIn (opens in the real browser, like the links below) */}
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2, color: "var(--color-text-muted)" }}>{tr("by")}<a href={AUTHOR_URL} target="_blank" rel="noreferrer" title={tr("Matt Mendes on LinkedIn")} style={{ ...link, display: "inline-flex", alignItems: "center", gap: 5 }}>{tr("Matt Mendes")}{" "}<LinkedInMark />
                  </a>
                </div>
              </div>
            </div>
            {/* TASKS.csv #648 — refreshed: what GeoStrix covers today, who it is for, and credit for geoML */}
            <div>{tr("For exploration geologists on ordinary laptops: drillholes, geochemistry, geophysics, 3D modelling, targeting, maps and layouts, in one free desktop app that works offline.")}</div>
            <div style={{ marginTop: 8, color: "var(--color-text-muted)" }}>{tr("Predictive modelling is powered by")}{" "}<a href={GEOML_URL} target="_blank" rel="noreferrer" style={link}>{tr("geoML")}</a>{tr(", created by Ítalo Gonçalves (optional add-on, GPL-3.0).")}</div>
            {/* TASKS.csv #310 — the licence and the repository were mentioned in prose but not reachable.
                electron/main.js's setWindowOpenHandler (added in the same row) sends these to the user's
                real browser instead of a chromeless Electron window; in the browser-fallback dev path
                target="_blank" behaves normally. */}
            <div style={{ display: "flex", gap: 14, marginTop: 12 }}>
              <a href={REPO_URL} target="_blank" rel="noreferrer" style={link}>{tr("Repository")}</a>
              <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer" style={link}>{tr("MIT licence")}</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label }) {
  return (
    <button data-btn-own="" onClick={onClick} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: active ? "var(--color-selected-bg)" : "transparent", border: active ? "1px solid var(--color-selected-border)" : "1px solid transparent", borderRadius: 6, color: active ? "var(--color-text)" : "var(--color-text-secondary)", fontSize: "var(--font-size-base)", cursor: "pointer" }}>
      {icon} {label}
    </button>
  );
}

// TASKS.csv #310 — kept next to the one place it is used rather than in a constants file; this is the
// same URL electron/main.js already bakes into the SRTM fetch User-Agent and README links to.
const REPO_URL = "https://github.com/Matt-Mendes-ai/geostrix";
const AUTHOR_URL = "https://www.linkedin.com/in/matt-mendes-83639737/";
const GEOML_URL = "https://github.com/italo-goncalves/geoML";
// LinkedIn's "in" mark, drawn inline (brand blue; 16 px). Decorative: the link's text and title name it.
function LinkedInMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect width="24" height="24" rx="4" fill="#0A66C2" />
      <path fill="#fff" d="M7.1 9.5h-2.6V19h2.6V9.5zM5.8 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19.5 13.6c0-2.6-.6-4.3-3.5-4.3-1.4 0-2.3.7-2.7 1.4h-.1V9.5h-2.5V19h2.6v-4.7c0-1.2.2-2.5 1.8-2.5 1.5 0 1.6 1.4 1.6 2.6V19h2.6v-5.4z" />
    </svg>
  );
}
const link = { color: "var(--color-primary)", textDecoration: "none", borderBottom: "1px solid var(--color-selected-border)", paddingBottom: 1 };
const panel = { width: "min(420px, 92vw)", maxHeight: "80vh", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden" };
const header = { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid var(--color-border)" };
const kbd = { display: "inline-block", minWidth: 108, padding: "2px 7px", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, color: "var(--color-accent-dark)", fontSize: "var(--font-size-sm)", fontFamily: "'Exo 2', system-ui, sans-serif", textAlign: "center" };
