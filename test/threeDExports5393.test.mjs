// TASKS.csv #5393 — in a project in feet a hole's depth is metres and its easting and northing are feet, so a 3D file written there sets one
// beside the other. There is one rule, in saveFile; every export of anything but a table, a picture, a settings file or the project itself has to say which it is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { saveFile } from "../src/lib/desktop.js";
import { setUnitsProject } from "../src/lib/metreUnits.js";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const FLAT = new Set(["csv", "json", "svg", "png", "jpg", "jpeg", "pdf", "tif", "tiff", "html", "txt", "md"]);

// every saveFile({ … }) in src, as its text
function calls() {
  const out = [];
  for (const rel of readdirSync(SRC, { recursive: true })) {
    if (!/\.(js|jsx)$/.test(rel) || /desktop\.js$/.test(rel)) continue;
    const text = readFileSync(`${SRC}/${rel}`, "utf8");
    for (let at = text.indexOf("saveFile("); at >= 0; at = text.indexOf("saveFile(", at + 1)) {
      const line = text.slice(text.lastIndexOf("\n", at) + 1, at);
      if (/[\w.]/.test(text[at - 1]) || line.includes("//") || /function\s*$/.test(line)) continue;
      let depth = 0, i = at + "saveFile".length;
      for (; i < text.length; i++) { if (text[i] === "(") depth++; else if (text[i] === ")" && !--depth) break; }
      out.push({ file: rel.replace(/\\/g, "/"), text: text.slice(at, i + 1) });
    }
  }
  return out;
}
const extensions = (c) => [...c.text.matchAll(/extensions:\s*\[([^\]]*)\]/g)].flatMap((m) => m[1].split(",").map((s) => s.trim()).filter(Boolean));

test("every export of a format that can hold a 3D thing says whether this one does", () => {
  const all = calls();
  assert.ok(all.length > 40, `found ${all.length} saveFile calls`);
  const silent = all.filter((c) => extensions(c).some((e) => !FLAT.has(e.replace(/["']/g, "").split(".").pop())) && !/\bthreeD\b/.test(c.text));
  assert.deepEqual(silent.map((c) => `${c.file}: ${c.text.slice(0, 110)}`), []);
});

test("the 3D formats are all held to the rule", () => {
  const held = calls().filter((c) => extensions(c).some((e) => /"(obj|ts|dxf|glb|vtk|omf|geoh5)"/.test(e)));
  assert.ok(held.length >= 14, `found ${held.length}`);
  for (const c of held) assert.ok(/threeD: (true|!built\?\.flat)/.test(c.text), `${c.file}: ${c.text.slice(0, 110)}`);
});

test("a project in feet or degrees writes no 3D file, and says the way out; tables are still written", async (t) => {
  t.after(() => setUnitsProject(null));
  for (const epsg of [2227, 4326]) {
    setUnitsProject({ epsg, crsSet: true });
    const res = await saveFile({ threeD: true, quiet: true, suggestedName: "a.obj", content: "v 0 0 0" });
    assert.equal(res.ok, false, `EPSG:${epsg}`);
    assert.match(res.error, /Needs a CRS in metres\. Use “Move to”/);
  }
  setUnitsProject({ epsg: 2227, crsSet: true });
  const made = [];
  globalThis.document = { createElement: () => ({ click() { made.push(this.download); }, set href(v) {} }), body: { appendChild() {}, removeChild() {} } };
  const url = URL.createObjectURL, revoke = URL.revokeObjectURL;
  URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = () => {};
  t.after(() => { delete globalThis.document; URL.createObjectURL = url; URL.revokeObjectURL = revoke; });
  assert.equal((await saveFile({ quiet: true, suggestedName: "a.csv", content: "x,y" })).ok, true);
  setUnitsProject({ epsg: 32610, crsSet: true });
  assert.equal((await saveFile({ threeD: true, quiet: true, suggestedName: "a.obj", content: "v 0 0 0" })).ok, true);
  assert.deepEqual(made, ["a.csv", "a.obj"]);
});
