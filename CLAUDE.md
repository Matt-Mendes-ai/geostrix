# CLAUDE.md — working notes for Claude Code on GeoStrix

This file is for you (Claude, working in this repo via Claude Code). It's project-specific
memory: read it at the start of every session before touching code. `README.md` is the
user-facing doc (install/run/build); this file is the *how work actually gets done here* doc.

## What this is

GeoStrix is a free, MIT-licensed desktop app for 3D drillhole visualization and geochemistry —
Electron + React + three.js, built for Matt Mendes, a geologist doing VMS/epithermal exploration
in BC's Golden Triangle. Think "a lightweight, purpose-built alternative to Leapfrog/Micromine,
integrated with geophysics and geochemical analysis," not a general CAD tool.

## How this project has been developed so far

The early versions were built in Claude in Cowork mode (a cloud sandbox); since then it has been
developed in Claude Code on Matt's own machine, as a git repository with CI and tagged releases,
working through a backlog tracked in `TASKS.csv` and new requests Matt makes in chat, with a
specific delivery/verification discipline (below). That discipline is the main thing worth carrying
forward — it's what keeps a large codebase (the biggest file, `ViewerModule.jsx`, is ~730 KB /
~8,800 lines as of 2026-11-03, capped by test/viewerModuleSize1084.test.mjs) coherent and low-regression despite near-continuous feature work.

## TASKS.csv — read this before starting anything

`TASKS.csv` (repo root) is both the backlog AND the changelog. Columns:
`id, module, feature, priority, status, Approved, notes`. Status is exactly one of `Planned`, `In progress`,
`Done`, `Blocked`, `Postponed`, `Cancelled`, `Needs decision` (TASKS.csv #743) — put any qualifier ("Done, but X is
still open") at the start of the notes, not in the status, so a `status == 'Done'` filter stays honest. It has ~790
rows spanning the whole project history (rows #331-#453, #494-#550 and #651-#747 came from full-app specialist reviews).
**It is gitignored — local only, never committed.** Update it alongside each commit, but don't expect
it in `git status` or in a fresh clone.

**Before starting new work:**
1. Read `TASKS.csv` (it's large — grep/filter rather than loading it all into context at once,
   e.g. `python -c "import csv; ..."` (on this Windows machine it is `python`, not `python3`) filtering to `status == 'Planned'`, sorted by priority).
2. If Matt asks for something new that isn't in there yet, **add a row for it first**, before
   writing any code — he's asked for this explicitly in the past ("add them to the file first so
   we don't lose them"). Don't wait until the work is done to log it if there's any risk of losing
   context (running low on turns, a big multi-part request, etc).
3. Pick up existing `Planned` rows in roughly the order given unless Matt says otherwise — priority
   column is `High`/`Medium`/`Low`, but recency and what he's actively asking about should weigh in
   too.

**When you finish a unit of work:** update that row's `status` to `Done` (or add a new row if it
started as an ad hoc request) with a **detailed** `notes` entry — not just "fixed it." Past entries
in this file are the model to follow: verbatim user request quoted, root cause explained, exact
files/functions touched, and a full verification writeup (what you tested, how, and what you saw).
Future-you (or a fresh Claude Code session) relies entirely on these notes to understand *why*
something is the way it is — the codebase's inline comments constantly reference TASKS.csv ids
(e.g. `// TASKS.csv #195 —`) as the source of truth for a decision's rationale, so keep that
pattern going in new code too.

**Never leave work half-logged.** If you're cut off mid-task (context limit, Matt has to step
away), get *something* into TASKS.csv describing what's done vs. still open, even a rough note —
don't let work disappear.

## Verification discipline (the thing that's kept this codebase reliable)

This project has a strong "prove it works before calling it done" habit. Keep doing this:

1. **Syntax-check every touched/new file** before wiring it into the UI:
   `npx esbuild <file> --loader:.jsx=jsx --bundle=false --outfile=/tmp/check_X.js`
2. **Hand-verify pure logic/math** in Node before UI wiring, wherever a function has a checkable
   input/output (coordinate transforms, desurvey math, grade calculations, etc) — write a small
   throwaway script, don't just eyeball it.
3. **Verify in the real Electron app** over the DevTools protocol with `scripts/drive-electron.mjs` (TASKS.csv #743;
   there is no Playwright in this repo): `npx vite --port 5173` in the background, then
   `NODE_ENV=development npx electron . --remote-debugging-port=9333 --user-data-dir=<a scratch folder>` (a throwaway
   profile, never the user's), and `eval` / `click` / `key` / `file` / `shot` against it — see the script's header.
   Unset NODE_ENV to load `dist/` over app://, as an installed copy does. Check for zero new console/page errors, and
   stop the test Electron and vite by PID afterwards (never the user's installed GeoStrix).
4. **Reproduce bugs before fixing them.** Don't trust a plausible-sounding theory about root cause —
   drive the app (scripts/drive-electron.mjs) or write a test that actually triggers the reported bug first, confirm it fails, apply
   the fix, confirm the *same* script now passes. This caught real, non-obvious bugs this session
   (a theme-apply side effect that only showed up via a specific Layout-viewport workflow, plus a
   second bug hiding behind the first one) that pure code-reading would have missed or misdiagnosed.
5. Watch for **stale dev-server flakiness**: a `vite` server's very first request after a restart
   can be slow enough to throw off fixed wait times, producing a false failure. If a test
   fails right after restarting the dev server, re-run once against the warm server before trusting
   the failure.

## What's newly possible in Claude Code that wasn't in Cowork

The previous cloud-sandbox setup could only run a **browser-only Vite preview** — `window.desktop`
was always `null`, so every Electron IPC call (`src/lib/desktop.js`) hit its browser-fallback branch
("requires the desktop app"). That meant entire features could only be *code-reviewed*, never
actually run:

- **Postgres connections** (`DatabaseConnectModal.jsx`, `DbBrowserPanel.jsx`, the `db-*` IPC
  handlers in `electron/main.js`) — never actually connected to a real database.
- **Filesystem browsing** (`fs-list-dir`/`fs-list-drives`/`fs-read-file` IPC) — never actually
  listed a real folder.
- **Native file dialogs**, autosave-to-userData-dir, the Python sidecar spawn/kill lifecycle,
  packaging/installer builds (`electron-builder`) — none of these have ever been exercised for
  real, only reasoned about.

**You can now do all of this for real.** Run `npm run dev` (from repo root) — it launches the
actual Electron window via `concurrently`, not just the Vite dev server. Use it to click through
IPC-dependent features directly, or drive the real window over the DevTools protocol with
`scripts/drive-electron.mjs`. When picking up a task in `TASKS.csv` that was previously verified only
"via code-trace review" or "couldn't be exercised end-to-end in this sandbox" (search the notes for
that phrasing), that's a flag this task deserves a *real* verification pass now that you can.

## Repo layout

- `electron/main.js` — main process: IPC handlers (file dialogs, autosave, SRTM tile proxy, the
  persistent-DB-connection Map, filesystem browsing, Python sidecar lifecycle), window/menu setup.
- `electron/preload.js` — the `window.desktop` bridge exposed to the renderer.
- `src/lib/desktop.js` — renderer-side wrappers around every IPC call, each with a browser-fallback
  branch (this is what made the app also runnable as a plain Vite page in the old sandbox).
- `src/lib/store.jsx` — the single React Context store (project state, all the persisted
  collections: collars/survey/layers/themes/rasters/voxelModels/etc, save/load/autosave).
- `src/modules/*.jsx` — one file per top-level tab (`ViewerModule` handles View/Modelling/Targeting
  via a `mode` prop — see its own header comments for why; `GeophysicsModule`, `RasterModule`,
  `GeochemModule`, `LayoutModule`). **`ViewerModule.jsx` is huge (~730 KB, ~8.8k lines; a test caps it at 775,000 bytes, TASKS.csv #1084 — put new features in `src/modules/viewer/` or `src/lib`; its toolbar and sidebar rows are in `src/modules/viewer/ViewerParts.jsx`, #1495)** — use targeted
  Read/Grep rather than reading it front-to-back, and lean on its extensive inline comments (many
  reference specific TASKS.csv ids) to orient before editing.
- `src/components/*` — modals, panels, and small reusable pieces.
- `src/help/` — the offline Help (F1). The user manual on geostrix.com (`website/help/` and `website/<lang>/help/`) is generated
  from it by `scripts/build-manual.mjs` (TASKS.csv #4321): after any Help edit run `node scripts/build-manual.mjs` (Node only) and
  commit the pages, or `test/manual4321.test.mjs` fails. The PDF is never committed: it is a release asset, built at each release with
  `node scripts/build-manual.mjs --pdf --out <file>` (needs Electron) and uploaded as `GeoStrix-User-Manual.pdf`.
- `src/lib/*.js` — pure logic: geometry/desurvey math, shapefile/GeoPackage/OMF parsing,
  reprojection, geochem stats, voxel handling, etc. These are the easiest things to unit-verify in
  plain Node before touching any UI.
- `sample_data/` — a synthetic 6-hole dataset exercising every import type, plus the samples that ARE in the repository (below).
  **Four BC samples are NOT in the repository (TASKS.csv #3100, #3134): BC's terms do not let GeoStrix redistribute assessment-report data.**
  `harry_property/` (a real 37-hole dataset extracted from BC's public ARIS/BCGS drillhole database, report #37584, with a small
  number of layer types (alteration, veins, geotech, etc — the source DB has no such tables) synthesized around the real assay anomalies),
  `silvertip/` (TASKS.csv #1346, ARIS 42807: 9 deep 2024 holes with acQuire logs and oriented core, assays, rock / soil / stream samples,
  built by `scripts/samples/build-silvertip.mjs`) and `perk_rocky/` (surface mapping; only its Copernicus terrain and README are tracked) are
  **downloaded on request** from the Province's public servers and converted on the user's computer by the same code, then kept in
  `<userData>/sample_data` (`%APPDATA%/GeoStrix/sample_data` on Windows); the installer does not ship them. `woodjam/` (TASKS.csv #637, a fully
  real project, ARIS 41597: 19 holes from 2023 with logs, surveys, oriented structures and assays, six IP lines, the ZTEM 3D inversion as OMF; a
  1.94 GB package) is downloaded on request from a copy GeoStrix hosts (TASKS.csv #4322, Matt's decision 2026-12-11): the GitHub prerelease
  `sample-woodjam-1` (asset `geostrix-sample-woodjam-1.zip`, 10 MB, SHA-256 pinned in `electron/sampleSources.js`), built with
  `scripts/samples/build-woodjam.mjs` from the package; a new build needs a new tag and hash, never a replaced asset. All four
  folders are gitignored, so a fresh clone has none of them; a test that needs one uses `test/helpers/bcSample.mjs` (`bcSampleDir`, `bcSkip`),
  which looks in `sample_data/<name>` and then in `$GEOSTRIX_BC_SAMPLES/<name>` (point it at the userData `sample_data` folder after the app
  downloaded them) and SKIPS, saying why, when it finds nothing — each such test also has a synthetic case that always runs. Never commit those
  folders or their real hole ids / values into code, tests, comments or messages.
  `sample_data/wa_uranium/` (TASKS.csv #2168, WAMEX report A87304, CC BY 4.0: 430 shallow aircore / diamond holes of a Western
  Australian palaeochannel (lignite-hosted) uranium prospect with lithology, alteration, multi-element assays and a downhole gamma / eU3O8 log, loaded
  as a numeric custom layer) is built by `scripts/samples/build-wa-uranium.mjs` from the WA drillhole review's export
  (docs/ideas/wa-drillhole-database-review.md). `sample_data/blake_river/` (TASKS.csv #2829, the Geological Survey of Canada's compilation "Blake River, QC — 100 m", Open Government
  Licence - Canada: the published Bouguer gravity grid and its 7,810 stations, no drillholes, loaded as a gravity raster and a gravity
  point survey) is built by `scripts/samples/build-blake-river.mjs` from the GSC geophysics review's downloads
  (docs/ideas/gsc-geophysics-review.md). The 3D View's empty state offers all the samples (with `perk_rocky/`, surface mapping).
  Each has its own README explaining exactly what's real vs. synthetic — read those before
  reusing this data for anything, and don't present the synthesized parts as real to anyone.
- `python-sidecar/` — optional local Python server for scipy-backed geoprocessing (interpolation
  now, GemPy-based implicit modelling planned per TASKS.csv). Electron spawns/kills it.

## Conventions worth knowing

- **Canadian spelling is the default** for everything a person reads: UI labels, tooltips, messages,
  docs and READMEs. That means *colour, centre, metre, grey, modelling, labelled, cancelled,
  behaviour, favourite, neighbour, catalogue, licence* (noun), *sulphide*, but **-ize/-yze**:
  *recognize, normalize, visualize, realization, mineralization, magnetization, analyze*. "Dialog"
  (the UI element) and "program" (software) stay as they are. **Never respell code**: identifiers,
  CSS properties and values (`color`, `center`, `--color-*`), option `value`s and anything saved in a
  project file (e.g. the `"equalise"` stretch value), file-format keywords (WKT `UNIT["Meter"]`,
  KML `<color>`), and third-party API names all keep their existing spelling. Old code comments
  don't need a sweep, but write new ones in Canadian spelling.
- **Social posts (LinkedIn, YouTube descriptions) Matt asks you to draft:** plain and factual, in his
  voice — short, few or no emojis, no marketing filler. Always include **#AIGeology** in the hashtags
  (Matt, 2026-10-21), alongside #GeoStrix and topic tags. Only claim what has shipped in a released
  version (check the latest GitHub release, not just `master`).
- Comments throughout the codebase cite `TASKS.csv #<id>` liberally — when you see one, that's
  telling you *why* code is shaped the way it is; check that row's notes before assuming you
  understand the constraint well enough to change it.
- Persisted-vs-session-only state is a recurring, deliberate distinction: project data goes in the
  `.geostrix.json` save file (via `store.jsx`); personal UI/workspace preferences (sidebar widths,
  Browser-panel favourites/recent folders, etc) go in `localStorage` instead, via small dedicated
  hooks (`useSidebarWidth.js`, `useBrowserPanelHeight.js`, `useBrowserPanelPrefs.js`) — follow that
  pattern for new UI-only state rather than adding it to the project file.
- Security-sensitive copy is taken seriously and shouldn't regress: e.g. Postgres passwords are
  explicitly "session only, never saved to disk or the project file" — this is now a *live*
  connection held in `electron/main.js`'s in-memory `liveDbConnections` Map for the app session,
  not a fresh connection per query. Since TASKS.csv #621 (Matt's request, 2026-10-16) a password MAY be
  remembered, but only opt-in ("Remember the password on this computer"), only encrypted by the OS
  (Electron safeStorage / Windows DPAPI, `electron/dbCredentials.js`, never a plain-text fallback),
  only in userData — never in the project file or localStorage — and it is never sent back to the
  renderer. Keep all four of those properties if you touch this.
- **Errors (TASKS.csv #739).** IPC wrappers in `src/lib/desktop.js` return `{ ok, error }`; pure code in `src/lib` throws;
  the UI turns a caught error into `errorNotice(...)` from `src/lib/notices.js` (or pushes the `Error` itself). A plain
  string notice gets its severity from a wording regex, and most thrown messages don't match it, so a caught error
  pushed as a plain string shows as grey info and auto-dismisses.
- **Spanish and Portuguese (TASKS.csv #786).** The English text is the key: `import { t as tr } from "../lib/i18n.js"`
  and write `tr("Loaded {n} holes", { n })` — whole sentences with `{placeholders}`, never English fragments glued to
  values, and a singular/plural pair instead of `"hole" + (n === 1 ? "" : "s")`. Add the new keys to every
  `src/locales/*.json` — `es` and `pt` (Latin-American mining Spanish: sondaje, ensaye, ley; Brazilian Portuguese: furo,
  análise, teor), and since TASKS.csv #788 `fr` (sondage, collet, teneur, levé) and `ar` (Modern Standard Arabic: ثقب
  الحفر، فوهة، المحتوى); `test/i18n786.test.mjs` fails on a literal key missing from any of them. Arabic sets
  `dir="rtl"` on the page: anything drawn in physical left-to-right coordinates (SVG charts get it from app.css; the
  Layout sheet has its own `dir="ltr"`) must not inherit it. Never call `tr()` at module scope
  (it would freeze the first language), and keep project data and export file text English. The codemods in
  `scripts/i18n-*.mjs` wrap a new file; in dev, `window.__i18nMissing` lists keys that reached `t()` untranslated.
- **Design tokens (colour + type).** `src/styles/app.css`'s `:root` block is the single source of
  truth for both, mirrored value-for-value in `src/lib/theme.js` (`colors`, `fontSizes`). Reach for
  `var(--color-*)` / `var(--font-size-*)` by default — they work in class rules AND in the inline
  `style={{}}` objects the app is built from. The JS constants are only for places a `var()` is
  meaningless: three.js, canvas 2D, SVG *presentation attributes*, and anything serialized out of
  the document into a standalone `.svg`/`.png` export. **Seven files are deliberately excluded from
  both migrations** (StripLog, SectionWindow, StereonetModal, FenceDiagramModal,
  DownholeStructurePlot, GeochemModule, `lib/striplogSvg.js`) — read theme.js's header before
  "finishing" what looks like an unfinished sweep there; it isn't one. The type scale is FIVE steps
  (xs 10 / sm 11 / base 12 / lg 14 / xl 17) and there is deliberately no sixth — TASKS.csv #305 has
  the measurements that produced it.
- A lot of past bugs turned out to be state-synchronization races between local component state and
  the shared store (mount-time hydration effects, restore-after-side-effect flows) rather than
  logic errors — when something "resets" unexpectedly after a tab switch or an async operation,
  suspect this class of bug first and reproduce it in the running app before theorizing further.

## First actions in a new Claude Code session on this repo

1. `git status` / `git log --oneline -5` — the repo is on `master` with a GitHub remote; commits are
   small and end with the Co-Authored-By line. Don't push or tag a release unless Matt asks.
2. Confirm `node_modules/` exists (`npm install` otherwise) and run `npm test` (Node's built-in test
   runner over `test/*.test.mjs`, also run in CI) as a baseline.
3. Read `TASKS.csv`'s current `Planned` rows before doing anything else Matt hasn't explicitly
   scoped in the current message.

## Current facts worth knowing (2026-09-24)

- **Tests:** `npm test` = `node --test test/*.test.mjs` (pure-logic tests: import/desurvey, geochem,
  reprojection, DXF, rasters, network guard, ZIP caps…). Python sidecar tests: `python
  tests/test_potential.py` (plain script) and `tests/test_jobs_api.py <port> <token>` against a
  running server (see its header). There is no pytest in the venv.
- **Python sidecar:** frozen with PyInstaller `--onedir` (`python-sidecar/dist/geostrix-sidecar/`,
  exe beside `_internal/`); dependencies pinned in `requirements.txt` + the full-tree
  `constraints.txt` (#363) — install with `-c constraints.txt`. The desktop app starts it on FIRST
  USE (IPC `sidecar-ensure`, #440), not at launch; the status bar shows `Py: idle` until then.
  BLAS threads are capped at half the cores (max 4).
- **CSP** is injected at BUILD time only (vite.config.js `cspPlugin`, #347); the dev server has none
  (Electron's "insecure CSP" warning in dev is expected).
- **Local packaging inside OneDrive:** `npm run build:dir` into `release/` can fail with EPERM renaming
  `win-unpacked.tmp` (OneDrive locks the folder); build with
  `-c.directories.output=<a folder outside OneDrive>`. CI is unaffected.
- **Verifying against the real Electron app:** start it with
  `electron . --remote-debugging-port=9333` (NODE_ENV=development to load the Vite dev server, unset
  to load `dist/`), then drive the page over the DevTools protocol (Runtime.evaluate,
  Page.captureScreenshot). A hidden browser pane pauses requestAnimationFrame, so anything that waits
  on rAF (focus trap, the render loop, the splash) must be checked in a visible window.
- Vite occasionally caches an EMPTY module if it reads a big file mid-write (symptom: "does not provide
  an export named 'default'"); `touch` the file and reload.
- Vite's watcher does not see edits inside `.claude/worktrees/` (and misses some on this OneDrive path): after editing
  in a worktree, restart vite with `--force` before a live check, and confirm with `curl localhost:5173/<file>` that it
  serves the new code (found by sides 2, 3 and 4, 2026-11-21).

## Suggestions for getting the most out of Claude Code here (Matt asked for these)

- **Git + GitHub.** Done: public repo, CI (`npm test` + build) and tagged releases via
  `.github/workflows/release.yml` (TASKS.csv #39).
- **A verification hook.** Ask Claude Code to set up a `PostToolUse` hook (via `.claude/settings.json`
  or the `/hooks` command — let Claude Code wire this up itself, since it knows its own current hook
  schema better than a stale doc would) that automatically runs the `esbuild --bundle=false` syntax
  check from the verification discipline above whenever a `.js`/`.jsx` file is edited. This turns a
  manual habit into something that can't be skipped by accident.
- **Custom slash commands** (already added under `.claude/commands/` — see below) to make the
  standing workflow one command away instead of re-explained every session.
- **Plan Mode** for anything touching `ViewerModule.jsx` in more than one place, or any multi-file
  feature — worth sketching the approach before editing, given how much cross-file state threading
  this codebase has (store.jsx <-> module components <-> IPC).
- **A review pass before marking things `Done`** — for anything non-trivial, consider a second
  Claude Code look (fresh context, or Plan Mode's review-oriented framing) at the diff before
  updating TASKS.csv, especially for anything touching security-sensitive paths (the DB connection
  handling, file dialogs) or `store.jsx`'s save/load/autosave logic.

## Custom commands available in this repo

- `/next-task` — reads TASKS.csv, picks the next reasonable `Planned` item, implements it with the
  full verification discipline above, and updates TASKS.csv.
- `/log-task` — appends a completed (or explicitly-deferred) unit of work to TASKS.csv in the
  established format, without doing any new implementation work.
- `/verify` — runs the full syntax-check + live-app verification pass against currently
  uncommitted changes, without assuming anything is "done" yet.

(See each command's file under `.claude/commands/` for exactly what it does.)
