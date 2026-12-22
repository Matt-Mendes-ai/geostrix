// TASKS.csv #5214 (step 2, command search) — reads the ribbons' source and lists every button with a literal name: [{ tab, name, adv }].
// The command search's list (src/lib/commandList.js) is written from this (node scripts/scan-ribbon-buttons.mjs --write) and test/commandSearch5214 re-reads it,
// so a new ribbon button cannot be left out of the search unnoticed. A <RibbonButton label="…"> or a raw <button className="…ge-ribbon-btn…"> whose
// text is a tr("…") counts; a button with a computed label (a few in Layout and Raster) is not listed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// file -> the tab its ribbon belongs to (ModeRibbons: the `mode === "…"` it sits under; ViewerParts: StrixViewer, and from "Geology map" on the Geological Mapping tab)
const FILES = { "GeochemModule.jsx": "geochem", "GeophysicsModule.jsx": "geophysics", "LayoutModule.jsx": "layout", "MapsModule.jsx": "maps", "CartographyModule.jsx": "maps", "RasterModule.jsx": "maps", "ModeRibbons.jsx": null, "ViewerParts.jsx": "viewer" };
const DIRS = ["src/modules", "src/modules/viewer"];

export function scanRibbon() {
  const out = [];
  for (const [file, fileTab] of Object.entries(FILES)) {
    const dir = DIRS.find((d) => fs.existsSync(path.join(ROOT, d, file)));
    const src = fs.readFileSync(path.join(ROOT, dir, file), "utf8");
    const ast = parse(src, { sourceType: "module", plugins: ["jsx"] });
    const here = [];
    traverse(ast, {
      JSXOpeningElement(p) {
        const nm = p.node.name.name;
        let name = null, adv = false;
        if (nm === "RibbonButton") {
          for (const a of p.node.attributes) { if (a.type !== "JSXAttribute") continue; if (a.name.name === "advanced") adv = true; if (a.name.name === "label" && a.value?.type === "StringLiteral") name = a.value.value; }
        } else if (nm === "button") {
          const c = p.node.attributes.find((a) => a.type === "JSXAttribute" && a.name.name === "className");
          if (!c || !src.slice(c.start, c.end).includes("ge-ribbon-btn")) return;
          p.parentPath.traverse({ CallExpression(q) { if (!name && !q.findParent((x) => x.isJSXAttribute() && x.node.name.name === "aria-description") && q.node.callee.name === "tr" && q.node.arguments[0]?.type === "StringLiteral") name = q.node.arguments[0].value; } });
          adv = !!p.findParent((q) => q.isJSXElement() && /ge-adv/.test(src.slice(q.node.openingElement.start, q.node.openingElement.end)));
        } else return;
        if (!name) return;
        let mode = null;
        p.findParent((q) => {
          if (!q.isLogicalExpression() && !q.isConditionalExpression()) return false;
          const t = q.node.left || q.node.test, m = /mode === "(\w+)"/.exec(src.slice(t.start, t.end));
          if (m) { mode = m[1]; return true; }
          return false;
        });
        here.push({ name, adv, tab: fileTab || mode });
      },
    });
    if (file === "ViewerParts.jsx") { const i = here.findIndex((b) => b.name === "Geology map"); here.forEach((b, k) => { if (k >= i) b.tab = "surface"; }); }
    out.push(...here);
  }
  const seen = new Set();
  return out.filter((b) => b.tab && !seen.has(b.tab + "\0" + b.name) && seen.add(b.tab + "\0" + b.name));
}

if (process.argv.includes("--write")) {
  const list = scanRibbon();
  const lines = list.map((b) => `  [${JSON.stringify(b.name)}, "${b.tab}"${b.adv ? ', "a"' : ""}],`);
  const head = `// TASKS.csv #5214 (step 2) — every ribbon button with a literal name: [name, tab, "a" when Basic tools hides it]. Written by scripts/scan-ribbon-buttons.mjs --write;
// test/commandSearch5214 re-reads the source and fails when a button is missing here. Loaded only with the command search (a lazy chunk).
export const RIBBON_COMMANDS = [\n`;
  fs.writeFileSync(path.join(ROOT, "src/lib/commandList.js"), head + lines.join("\n") + "\n];\n");
  console.log(list.length, "written");
}
