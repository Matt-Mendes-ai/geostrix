// TASKS.csv #5220 — every label of every Help diagram stays inside its figure and off the other labels, in five languages (Arabic right to left) at
// every text size. The layout is static arithmetic (figureText.js), so this renders the real diagrams and reads the drawing back; no browser is needed.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkdtempSync(path.join(here, "..", "node_modules", ".cache", "gs-fig5220-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const src = (p) => JSON.stringify(path.join(here, "..", "src", p).replace(/\\/g, "/"));
const out = path.join(dir, "figs.mjs");
writeFileSync(out, buildSync({
  stdin: {
    contents: `export { DIAGRAMS } from ${src("help/diagrams/index.jsx")}; export * from ${src("help/diagrams/figureText.js")};
      export { setTextSize, TEXT_BUMP } from ${src("lib/textSize.js")}; export { useDictionary } from ${src("lib/i18n.js")};`,
    resolveDir: here, loader: "js",
  },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".jsx": "jsx" }, external: ["react", "react-dom"],
}).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const F = await import(pathToFileURL(out).href);

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const attr = (tag, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];

// the drawn labels of one rendered diagram: for each <svg>, its box and every text line with its extent (estimated, as laid out)
function figures(html, px) {
  const figs = [], stack = [];
  let svg = null, text = null;
  for (const [, close, name, attrs, self, chars] of html.matchAll(/<(\/)?([a-zA-Z][\w:-]*)((?:"[^"]*"|[^>"])*?)(\/)?>|([^<]+)/g)) {
    if (chars !== undefined) { if (text) text.lines[text.lines.length - 1].t += unescape(chars); continue; }
    if (close) {
      if (name === "svg") svg = null;
      if (name === "text" && text) { svg.texts.push(text); text = null; }
      stack.pop(); continue;
    }
    const up = stack[stack.length - 1] || { x: 0, y: 0, turned: false };
    const tr = attr(attrs, "transform") || "", move = /^\s*translate\(\s*([-\d.]+)[ ,]*([-\d.]+)?\s*\)\s*$/.exec(tr);
    const here_ = { x: up.x + (move ? +move[1] : 0), y: up.y + (move ? +(move[2] || 0) : 0), turned: up.turned || (!!tr && !move) };
    if (name === "svg") {
      const [x, y, w, h] = (attr(attrs, "viewBox") || "0 0 0 0").split(" ").map(Number);
      svg = { box: { x, y, w, h }, texts: [] }; figs.push(svg);
    } else if (name === "text" && svg) {
      const style = attr(attrs, "style") || "", named = /font-size:([^;]+)/.exec(style)?.[1], x = +(attr(attrs, "x") || 0);
      text = {
        size: px[named] ?? (parseFloat(named) || px["var(--fig-note-size)"]), weight: /font-weight:(\w+)/.exec(style)?.[1] ?? attr(attrs, "font-weight") ?? 400,
        mono: /font-family:[^;]*mono/.test(style), anchor: attr(attrs, "text-anchor") || "start", turn: /rotate\(-90/.test(tr), skip: here_.turned && !/rotate\(-90/.test(tr),
        lines: [{ x: here_.x + x, y: here_.y + +(attr(attrs, "y") || 0), t: "" }],
      };
    } else if (name === "tspan" && text) {
      const first = text.lines.length === 1 && !text.lines[0].t, dy = parseFloat(attr(attrs, "dy") || 0) * (/em/.test(attr(attrs, "dy") || "") ? text.size : 1);
      const x = attr(attrs, "x") !== undefined ? here_.x + +attr(attrs, "x") : null;
      if (first) { if (x !== null) text.lines[0].x = x; text.lines[0].y += dy; }
      else if (x !== null || dy) { const last = text.lines[text.lines.length - 1]; text.lines.push({ x: x ?? last.x, y: last.y + dy, t: "" }); }
    }
    if (!self) stack.push(here_);
  }
  return figs;
}

function extent(text, line) {
  const w = F.estimateWidth(line.t, text.size, text.weight === "bold" ? 700 : +text.weight || 400, text.mono);
  const l = text.anchor === "middle" ? line.x - w / 2 : text.anchor === "end" ? line.x - w : line.x;
  if (text.turn) return { l: line.x - 0.75 * text.size, r: line.x + 0.25 * text.size, t: line.y - w / 2, b: line.y + w / 2 };
  return { l, r: l + w, t: line.y - 0.7 * text.size, b: line.y + 0.15 * text.size };
}

const problems = (size, lang) => {
  F.useDictionary(lang || "en", lang ? JSON.parse(readFileSync(path.join(here, "..", "src", "locales", `${lang}.json`), "utf8")) : {});
  F.setTextSize(size);
  const px = F.figurePx(F.TEXT_BUMP[size]), found = [];
  let labels = 0;
  for (const [id, Fig] of Object.entries(F.DIAGRAMS)) {
    for (const { box, texts } of figures(renderToStaticMarkup(React.createElement(Fig)), px)) {
      if (!box.w) continue;
      const drawn = texts.filter((t) => !t.skip).flatMap((t) => t.lines.filter((line) => line.t.trim()).map((line) => ({ t, line: line.t, e: extent(t, line) })));
      labels += drawn.length;
      for (const { line, e } of drawn) {
        if (e.l < box.x - 0.5 || e.r > box.x + box.w + 0.5 || e.t < box.y - 1 || e.b > box.y + box.h + 1) found.push(`${lang || "en"} ${size} ${id}: "${line}" leaves the figure`);
      }
      for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) {
        const a = drawn[i], b = drawn[j];
        if (a.t === b.t) continue;
        if (Math.min(a.e.r, b.e.r) - Math.max(a.e.l, b.e.l) > 4 && Math.min(a.e.b, b.e.b) - Math.max(a.e.t, b.e.t) > 4) found.push(`${lang || "en"} ${size} ${id}: "${a.line}" runs into "${b.line}"`);
      }
    }
  }
  return { found, labels };
};

for (const lang of ["", "es", "pt", "fr", "ar"]) {
  test(`#5220: ${lang || "en"} — every diagram label stays in its figure and off the others, at every text size`, () => {
    for (const size of ["normal", "large", "larger"]) {
      const { found, labels } = problems(size, lang);
      assert.ok(labels > 300, `the diagrams were read (${labels} labels)`);
      assert.deepEqual(found, []);
    }
  });
}

// widths Chromium measured in Exo 2 (Arabic: the system font), in ems: the widest against the estimate, and the longest, per script
const MEASURED = [
  ["40", 1.219], ["Un grupo", 4.147], ["Drop", 2.199], ["Unidadmodelada", 7.71], ["Umagrupamento", 7.692], ["Rumbo", 3.202], ["Dont", 2.194], ["Downholelength", 7.552],
  ["Auto-numbered", 7.222], ["Ground", 3.308], ["Unidad", 3.191], ["Unidademodelada", 8.248], ["☑ Drape on terrain", 8.488], ["Blando", 3.188],
  ["Les deux ajustent les données. Fiez-vous à ce qu'ilsont en commun.", 30.434], ["Ambos ajustam os dados. Confie no que elestêm em comum.", 27.278], ["Ambos ajustan los datos. Confíe en lo que comparten.", 24.219],
  ["مضغوط", 3.507], ["سطح ضمني", 5.233], ["موصل", 2.755], ["متصل", 2.589], ["خريطةمسقطية", 6.346], ["سمت المضرب", 5.9], ["منسوبالمستشعر", 7.348], ["سطح صريح", 4.816], ["نشط", 2.004],
  ["تفصيلالسطح", 5.676], ["طرف قصير", 4.645], ["■ المسح ب", 4.815], ["تشتت", 2.422], ["خريطة مسقطية", 6.57], ["كلاهما يلائم البيانات. ثق بما يتفقانعليه.", 15.6],
  ["Leapfrog: الطول المتبقي في النهاية", 14.79], ["حيث يغادر كل ثقب حفر الغطاء", 12.134], ["N وS وE وW: من ذلك الجانب", 11.448],
];

test("#5220: the width estimate is never under a measured width", () => {
  for (const [t, em] of MEASURED) assert.ok(F.estimateWidth(t, 1) >= em, `"${t}": estimate ${F.estimateWidth(t, 1).toFixed(2)} em, measured ${em}`);
});

test("#5220: a label too long for its place wraps, moves in or moves down", () => {
  const box = { x: 0, y: 0, w: 200, h: 100 };
  const long = "a label much longer than the room to the right of it";
  const one = F.placeLabel({ text: long, x: 150, y: 50, size: 14, box });
  assert.ok(one.lines.length > 1);
  for (const line of one.lines) {
    const w = F.estimateWidth(line, 14);
    assert.ok(one.x >= 0 && one.x + w <= 200, `"${line}" at ${one.x}`);
  }
  assert.equal(F.placeLabel({ text: "short", x: 10, y: 50, size: 14, box }), null);
  const two = F.layoutLabels([{ text: "one line", x: 10, y: 50, anchor: "start", size: 14, weight: 400 }, { text: "over it", x: 12, y: 60, anchor: "start", size: 14, weight: 400 }], { x: 0, y: 0, w: 200, h: 60 });
  assert.ok(two.placed[1].y >= 50 + 14, "the second label moved below the first");
  assert.ok(two.height > 60, "and the figure grew to hold it");
});
