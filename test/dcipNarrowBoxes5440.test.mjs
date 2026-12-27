// TASKS.csv #5440 — in the narrowest sidebar with Larger text the DC / IP number boxes shrank to 14 px: their rows wrap there now.
// Only when the pane itself is narrow (a container query), so nothing moves at normal widths.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("#5440 the DC / IP pane is a size container, and in a narrow one a row of number boxes wraps", () => {
  const css = read("styles/app.css");
  assert.match(css, /^\.ge-dcip \{ container-type: inline-size; \}/m);
  assert.match(css, /@container \(max-width: 240px\) \{ \.ge-dcip div:has\(> span > input\[inputmode="decimal"\]\) \{ flex-wrap: wrap; \} \}/);
  // the four DC / IP panels are inside it: the other three are rendered by DcipPanel, through DcipMoreTools (#5779)
  const panel = read("components/DcipPanel.jsx");
  assert.match(panel, /<div className="ge-dcip"/);
  assert.match(panel, /<DcipMoreTools /);
  for (const c of ["DcipMergePanel", "Dcip3dPanel", "Dcip3dArrayPanel"]) assert.match(read("components/DcipMoreTools.jsx"), new RegExp(`<${c} />`), c);
});

test("#5452 in a narrow pane the 3D voxels check boxes go under their label, and only there", () => {
  assert.match(read("styles/app.css"), /@container \(max-width: 240px\) \{ \.ge-dcip \.ge-dcip-voxels \{ flex-wrap: wrap; \} \}/);
  assert.match(read("components/DcipPanel.jsx"), /<div className="ge-dcip-voxels"[^>]*>\s*<span style=\{lbl\}>\{tr\("3D voxels"\)\}/);
});
