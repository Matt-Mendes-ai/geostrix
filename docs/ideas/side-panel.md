# 3D Modelling's side panel in three tabs (TASKS.csv #5689)

Plan, 2026-12-24 (side 2). Matt likes the direction; building needs a new yes. Pictures: `Review data/Side panel 2026-12/`.

**Today, measured** in a browser preview (not the desktop app): a made-up 66-hole project, 1,366 × 690 px, panel 300 px, Large text (the default). The panel shows 497 px at a time.

- Nothing built, no tool: 10 controls above the holes, 6 of them greyed.
- Grade shell open: the holes start 696 px down, more than one screen.
- One shell's row open: the row alone is 1,212 px. Density is 1,453 px down, Export 1,939, Holes 2,021 (four screens).

The drawing's left picture still matches the code.

## 1. Every control and its new place

| Today | New place |
|---|---|
| Tool header (?, ×), its last message, "clusters of holes" note, the 15 tool panes with their steps and Fine-tune | **Tool**, unchanged |
| Result blocks: Add unit volumes, Add as block model, Add "modelled unit" layer; geoML's Add buttons and Undo; fold, close | **Tool**, under the tool that made them |
| Import solid | **Model › + Add**: opens the file window |
| Solid blocks from surfaces (roles, block size, height, base, extend, cut at terrain, Build) | **+ Add**, then opens in **Tool** |
| Section outlines, ends (flat / extend / pinch), Link into a solid | **+ Add › Link outlines**, then **Tool** |
| Vein solid: hangingwall, footwall, Make the solid | **+ Add › Vein solid**, then **Tool** |
| Check relationships; Distance / inside query | **Model** foot: **Check ▾** |
| Row: eye, name, version badge, "source changed", assays changed, out-of-date and drawn-wrong notes | **Model** row. A colour square is added; the badge opens Compare |
| Row: zoom, ▾, × | Press the row for its card: Zoom to there, Remove in **More** |
| Stope runs: eye, Manage | **Model › Solids**, unchanged |
| Volume, density and its two "Use the SG…" buttons, tonnage, mean grade, pieces, closure and vein notes, reasons for no volume | Card, first thing seen |
| Export: OBJ, DXF, glTF, VTK, OMF, TSurf, Model inputs (GemPy CSV) | Card: **Export ▾** |
| Right-click only today: Style, Solid tools, Rename | Card: **Style**, **Clip or combine**; **More ▾** |
| Type; Relationships (add, remove); Cross-cutting (cut with…, Apply) | **More › Type and relationships** |
| Sculpt; Offset copy; Clip to a boundary; Colour by data support | **More**, one line each |
| New version of; Compare versions; Accept; Parameters used | **More › Versions**, **More › Parameters used** |
| Domains: + Domain, open, add a fault and side, Flip, remove, delete, holes inside | **Model › Domains**, card per domain |
| Holes: filter box, by a field, + Add another, by what holes have, colour holes, Make them one, Check / Uncheck / Only these / Highlight, count | **Holes**, unchanged |
| Hole row: eye, highlight, zoom, section, strip log. Holes without collars | **Holes**, the list as tall as the panel |
| Right-click menus: surface (7 actions), hole (8: with Core photos, Highlight ids, Rename, Delete) | Kept as they are, on the same rows |
| Recent messages: Show all, Copy | One line at the foot of every tab; press it for the list |

**New in 3D Modelling:** Block models are listed only in StrixViewer today. Their rows (eye, opacity, zoom, legend, remove) are reused.

**Could go, for Matt to decide:** *Distance / inside query* opens the same window as the ribbon's Surface query (in Basic tools, under Show all). *The × on each row*: one slip away from the eye; Remove stays in More and on right-click.

## 2. When an action shows, and what is said when it can't be used

Rule: an action that can't be used is not drawn. If its absence would puzzle, one short line says why. Only + Add keeps all its items, each with its reason beneath.

| Action | Shows when | Otherwise |
|---|---|---|
| Volume | The body is closed | "Open: no volume", with today's reason on a press |
| Tonnage | Closed, a density typed, a metre CRS | An empty Density box; or "Set a metre CRS for m³ and tonnes" |
| Solid blocks | 1 surface or more | "Needs a surface" |
| Link outlines | An outline that can be linked | "Needs an outline drawn on a section" |
| Vein solid | 2 surfaces or more | "Needs two surfaces" |
| Check ▾; Compare | Anything built; 2 versions or more | Not drawn |
| Sculpt | Not an explicit surface, metre CRS | "Edit its picks in Explicit surface" |
| + Domain | A fault surface exists | "Needs a fault surface" (today: a domain that matches everything) |

## 3. What needs care

| Point | Rule |
|---|---|
| Entering 3D Modelling | Model. No tool is open then, as today |
| Opening a tool (ribbon, Find, a guide) | Tool, scrolled to the top. With none open it says "Pick a tool above" |
| A run ends | Stay on Tool with the result. Model's count turns amber, "1 new", until Model is opened. A failed run says why under the tool's name, as today |
| Clicking a surface in 3D | Today's bar over the view, and the row is marked. Its Properties button opens Model at that row. The tab never changes by itself |
| Clicking a hole in 3D | As today; Holes scrolls to it if open |
| Some holes unchecked | The tab reads **3/66** in amber: Model settings can model only the checked holes, and with Holes out of sight nobody would notice |
| Scroll and tab | Each tab keeps its own scroll. Both are kept per project tab while GeoStrix runs, never in the project file |
| Several picked | Ctrl or Shift + click. The card gives way to: Show / hide, Export, Clip or combine (two), Compare (two), Remove. No summed volume: bodies overlap |
| 200 surfaces | Groups fold and show counts; a filter box from 15 rows; older versions fold under the newest; only rows in sight are drawn (today all are). The list code needs one taller row |
| 30,000 holes | The list already draws only what is in sight. The tab reads "30k" |
| 220 px, Larger text | Spanish does not fit: *Herramienta, Modelo, Sondajes* need 214 px before any space or count. Under 260 px, counts go below the names, in smaller text |
| Arabic | Tabs run right to left; hole ids and numbers stay left to right |
| Keyboard | ← → between tabs, ↑ ↓ in lists, Enter opens, Space is the eye, Menu key is the right-click. Focus stays on the tab after a run |
| 1,366 px laptop | The card's figures and buttons must fit in 497 px with the row in sight. More opens in place of the card, with Back |
| Startup | The panel already loads on demand; the tabs go in that file. ViewerModule hands it the holes list. Target: no added startup code (limit 1,840 kB) |
| Words | The panel's file holds 148 texts, 1,270 words. About 12 short ones are new; the long "None yet" text and the lines about what is "above" go. Fewer at the end, or it is not done |

## 4. What else points at today's places

| What | Count | Work |
|---|---|---|
| Find (Ctrl+K) | 12 entries reach a control inside a 3D Modelling tool | None if a tool always opens Tool; test it |
| Learning paths | 10 steps open a 3D Modelling tool, by its ribbon button | None |
| Help | 12 lines name "Generated surfaces" (10 are the same Export line), 3 name + Domain, on 3 pages | Reword, rebuild the manual |
| Texts in the app, in 4 languages | 9 say "Generated surfaces", 3 say "messages under the sidebar" | Reword |
| Tests | 19 read the panel's source, 16 the holes list | Edit with the move |
| Walkthrough scripts | 2, and my looks script | Edit |
| Guided card, Tasks, AI tools, Help pictures, saved settings | None names or shows a place in this panel | None |

## 5. What gets slower

A press counts as one; choosing from a list as two. "Today" was gone through in the preview, except the surface job (it needs the Python engine), the last press of the clip and "again": those are read from the code. "New" is counted on the plan. All start with no tool open.

| Job | Today | New |
|---|---|---|
| Build a surface, check its fit | 4 | 4 |
| Build a grade shell, read its tonnage | 6, and 2 screens of scroll | 6, no scroll |
| Clip a solid by a surface | 6, and 1 screen | 6 from Model, 7 from Tool |
| Hide all holes but three | 2, and 1 to 3 screens | 3, no scroll |
| Compare two runs, first time | 4, and 3 screens | 5, no scroll (the fifth links them) |
| Compare them again | 2, and 3 screens | 2 (the badge) |

One more press, with how often. That is my judgement: GeoStrix records no use.

| Thing | How often | Softened by |
|---|---|---|
| Hide a surface while a tool is open | Many times a day | An eye beside the result in Tool; Hide on the 3D bar |
| Check a hole while a tool is open | Several times a day | The tab keeps its filter and scroll |
| Export a mesh (2 more) | A few times a week | Saves 3 screens of scroll |
| Offset, clip to boundary, sculpt, type | Now and then | |

## 6. Phases

Each leaves a working panel. Sizes are estimates.

| Phase | What | Size |
|---|---|---|
| 1 | Split the panel's file into Tool, Model and Holes parts. Nothing looks different | 600 lines moved, about 20 tests edited |
| 2 | The three tabs behind a switch: today's parts inside, tab rules, counts, scroll, messages line | 250 new lines |
| 3 | Model: groups, cards, More, + Add with reasons, block models, several picked, long lists | 500 new lines, the largest |
| 4 | Help, texts, languages, narrow and Arabic checks; the switch turned on for everyone | Mostly text |
| 5 | One release later: today's panel and the switch are removed | 300 lines out |

**Phase 4 is built** (Matt, 2026-12-27: "yes, make the three-tab side panel the standard one"): on for everyone in 3D Modelling, also where the trial had been switched on and off again. Find lists "Old side panel", and "New side panel" while the old one is in use, until phase 5. The choice is kept on this computer.

**The trial's switch, until then:** "New side panel (trial)", kept on this computer, off at first. Both panels are made of the same parts, so a fix reaches both. Matt can try phase 2 on his own project before phase 3 starts.

## 7. Where I disagree with the drawing

1. **Tonnage is shown with no density.** GeoStrix has no default density, on purpose. The card shows an empty Density box until one is typed.
2. **+ Add holds four alike items.** Three have settings of their own, so they open in Tool; only Import acts at once.
3. **"Domains: None yet" is always there.** Leave empty groups out. Today Basic tools hides Domains until there is one.
4. **Holes says 66 whatever is checked.** It must say 3/66 (section 3).
5. **It does not show Tool with no tool open.** Hence opening on Model.

## Questions for Matt

1. Clicking a surface in 3D while a tool is open: stay on the tool (my pick), or jump to the surface in Model?
2. May the two in section 1 go: Distance / inside query, and the × on each row? (My pick: yes to both.)
3. The trial switch: only for you until you approve, or in a release so others can try it? (My pick: only you.)
4. If it works, should StrixViewer and Targeting get the same tabs later, or stay as they are? (My pick: decide after a month of use.)
