// TASKS.csv #5706 (part 2 c; Matt: "yes to all four") — the New project window: square buttons for every choice, "Fetch terrain" ("Make terrain" until #5887) / "Skip terrain",
// and in step 2 a checklist whose rows are real buttons that open the file picker: nothing only looks like a button.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const win = read("src/components/StartDialogs.jsx");

test("every choice is a button, with a symbol and a short name", () => {
  assert.match(win, /function Tile\([^)]*\) \{\n\s+return \(\n\s+<button type="button" className="gs-btn gs-tile" aria-pressed=\{pressed\}/);
  for (const name of ["Fetch terrain", "Skip terrain", "Drilling", "No drilling"]) assert.ok(win.includes(`label={tr("${name}")}`), name);
  assert.match(win, /label=\{tr\("Drilling"\)\} pressed=\{!noDrill\}/);
  assert.match(win, /label=\{tr\("No drilling"\)\} pressed=\{noDrill\}/);
  assert.ok(!win.includes('type="checkbox" checked={noDrill}'));
});

test("#5887 Fetch terrain has the Terrain tool's symbol and colour, and the window says fetch, not make", () => {
  const maps = read("src/modules/MapsModule.jsx"), ribbon = maps.match(/<RibbonButton icon=\{(\w+)\} label="Terrain" tone="(\w+)"/);
  assert.ok(win.includes(`<Tile icon={${ribbon[1]}} tone={RIBBON_TONES.${ribbon[2]}} label={tr("Fetch terrain")}`));
  const said = [...(win + read("src/lib/startChecklist.js")).matchAll(/tr\("([^"]*)"/g)].map((m) => m[1]);
  assert.ok(said.length > 30);
  assert.deepEqual(said.filter((s) => /\b(make|made)\b/i.test(s)), []);
});

test("step 2's rows are buttons that open a file picker, and keep their row and done marks", () => {
  assert.match(win, /data-start-checklist="" className="gs-tile-grid"/);
  assert.match(win, /<Tile key=\{r\.key\}[\s\S]{0,400}data-row=\{r\.key\} data-done=\{r\.done \? "1" : "0"\} onClick=\{\(\) => \{ tileAs\.current = TILE_AS\[r\.key\]; tilePicker\.current\?\.click\(\); \}\} \/>/); // a picker of its own, with the row's layer: #6080
  assert.match(win, /inputRef=\{picker2\}/);
  assert.ok(!/<li [^>]*data-row/.test(win) && !win.includes('"○"'), "no empty circles that read as radio buttons");
});

test("the buttons are styled as buttons, and the chosen one of a pair is marked", () => {
  const css = read("src/styles/app.css");
  assert.match(css, /^\.gs-tile \{ flex-direction: column;/m);
  assert.match(css, /^\.gs-tile\[aria-pressed="true"\] \{ background: var\(--color-selected-bg\)/m);
});

test("#5706 the window's focus starts on Browse, not on the Help button (Enter opened Help)", () => {
  assert.match(win, /<button type="button" data-autofocus="" className="gs-btn" disabled=\{busy\} onClick=\{\(\) => input\.current\?\.click\(\)\}>/);
  assert.match(read("src/lib/useFocusTrap.js"), /dialog\.querySelector\("\[data-autofocus\]:not\(\[disabled\]\)"\)/);
});
