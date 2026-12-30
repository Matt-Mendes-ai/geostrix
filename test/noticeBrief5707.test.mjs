// TASKS.csv #5707 — the message box over the 3D view: one short line, the full text on Details. SYNTHETIC messages.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as notices from "../src/lib/notices.js";

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const tail = " Its shape away from the drilling is an extrapolation, drawn where no hole has been, and more drilling could move it a long way from where it is shown now.";
const B = (text, extra) => notices.noticeBrief({ text, level: "info", ...extra });

test("#5707 a short message has no short form: it is shown as it is", () => { assert.equal(B("Loaded 3 collars."), null); assert.equal(B("a".repeat(140)), null); });
test("#5707 a long one: its own short line when the run gives one, else its first sentence", () => {
  assert.equal(B(`Made it.${tail}`, { brief: "80% of it lies between holes." }), "80% of it lies between holes.");
  assert.equal(B(`Added "Made-up shell": 1,204 faces, 2.5 m cells.${tail}`), 'Added "Made-up shell": 1,204 faces, 2.5 m cells.');
  assert.equal(B(`Added surfaces (e.g. contacts and faults) of 3.5 m.${tail}`), "Added surfaces (e.g. contacts and faults) of 3.5 m.");
  assert.equal(B(`Capa añadida.${tail}`), "Capa añadida."); assert.equal(B(`أضيف السطح. ${"كلمة ".repeat(40)}`), "أضيف السطح.");
  assert.equal(B(`Added the surface.\n${tail}`), "Added the surface.");
});
test("#5707 a first sentence that is itself long is cut at a word, with …", () => {
  const s = B(`${"word ".repeat(60)}end. Next.`); assert.ok(s.length <= 141 && s.endsWith("word…"), s);
});
test("#5707 an error is never shortened: it says what to do", () => { assert.equal(notices.noticeBrief({ text: `It failed.${tail}`, level: "error" }), null); assert.equal(notices.noticeBrief(new Error(`Bad.${tail}`)), null); });
test("#5707 the box shows the short line with Details; the full text is untouched and still goes to Recent messages", () => {
  const v = read("modules/ViewerModule.jsx");
  assert.match(v, /const brief = noticeBrief\(last\);/); assert.match(v, /toast\.brief && !toast\.open \? toast\.brief : toast\.text/); assert.match(v, /aria-expanded=\{!!toast\.open\}/);
  assert.match(v, /if \(!tt \|\| toastRef\.current\?\.open\) return;/, "open, it stays until dismissed");
  const r = read("modules/viewer/modellingRuns.js"), at = r.indexOf('data support — grid: {v}');
  assert.match(r.slice(at, at + 1600), /brief: .*of the shell lies between holes\./);
  assert.match(r.slice(at, at + 700), /This is a geometric data-support measure, NOT a statistical confidence or a kriging variance\."/, "the full text as it was");
});

test("#5707 the message box moves under the bar of a surface picked in 3D, which stood on top of it", () => {
  const v = read("modules/ViewerModule.jsx"), css = read("styles/app.css"), bar = v.indexOf("{meshSelect.bar}"), box = v.indexOf('data-view-toast=""');
  assert.ok(bar > 0 && box > bar, "the bar comes first, in the same box: the rule below needs that");
  assert.match(v, /data-view-toast=""\n\s+aria-live=/); assert.match(css, /\[data-mesh-select\] ~ \[data-view-toast\] \{ top: 56px !important; \}/);
});

test("#6080 the opened message scrolls inside its box, so its last lines stay on a low screen", () => {
  const v = read("modules/ViewerModule.jsx"), span = v.match(/<span style=\{\{ flex: 1, ([^\n]*?) \}\}>\{toast\.brief && !toast\.open/)?.[1] || "";
  const vh = Number(span.match(/toast\.open && \{ maxHeight: "(\d+)vh", overflowY: "auto" \}/)?.[1]);
  assert.ok(vh > 0, "the open text has a height of its own and scrolls: " + span);
  // measured in the built app: at 1024 x 600 in French, larger text, with a notice line above, the box starts at 234 and the status bar at 571
  assert.ok(234 + 18 + (vh / 100) * 600 <= 571, "it ends above the status bar");
  assert.ok((vh / 100) * 768 >= 323, "the English text of a four-layer log (323) still shows whole at 1024 x 768");
});
