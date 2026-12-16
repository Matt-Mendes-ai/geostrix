// TASKS.csv #5226 — the Help says what #4829 found: Windows will not let the app read a file whose full path passes 260 characters (a Sentinel-2
// .SAFE folder keeps its bands five folders down), and the way out. Also: the iron-mineral limits are defaults the user changes under Limits (#4666).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("#5226 the Maps > GeoTIFF / GXF Help: the 260-character path limit for a .SAFE folder, and the Limits fold", () => {
  const src = fs.readFileSync("src/help/pages/maps.js", "utf8");
  const more = src.slice(src.indexOf('id: "geotiff-gxf"'), src.indexOf('id: "terrain"'));
  assert.match(more, /\.SAFE folder[^"]*260 characters[^"]*shorter folder path/);
  assert.match(more, /change them under Limits/);
  for (const f of ["website/help/maps/geotiff-gxf.html", "website/es/help/maps/geotiff-gxf.html"]) assert.match(fs.readFileSync(f, "utf8"), /260 characters/, f);
});
