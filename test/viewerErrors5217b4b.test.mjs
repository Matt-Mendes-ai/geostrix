// TASKS.csv #5217 B4b — the 3D View's five error messages: what happened and to what, then a step that works, the rest behind More.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { detailsText } from "../src/lib/noticeDetails.js";

const lib = () => import("../src/lib/viewerErrors.js");
const moreText = (n) => (n?.more?.props?.children?.props?.details ? detailsText(n.more.props.children.props.details) : "");
const said = (n, line) => { assert.equal(noticeLevel(n), "error"); assert.equal(noticeText(n), line); return moreText(n); };

test("markers: each hole or sample named once in the line, the program's message behind More", async () => {
  const { assayMarkersFailed, surfaceSamplesFailed } = await lib();
  const holes = [{ id: "H1", message: "boom" }, { id: "H1", message: "boom" }, { id: "H2", message: "bang" }, { id: "H3", message: "x" }, { id: "H4", message: "y" }];
  assert.match(said(assayMarkersFailed(holes), "4 hole(s) failed to draw assay markers: H1 · H2 · H3 Check the file and try again."), /H4: y/);
  assert.match(said(surfaceSamplesFailed([{ id: "R1", message: "boom" }]), "1 surface sample(s) failed to render: R1 Check the file and try again."), /R1: boom/);
  assert.match(said(surfaceSamplesFailed([{ id: undefined, message: "boom" }]), "1 surface sample(s) failed to render: — Check the file and try again."), /boom/);
});

test("survey points: the surveys named; a part that did not load asks for a restart", async () => {
  const { surveyPointsNotLoaded, surveyPointsNotDrawn } = await lib();
  const rows = [{ _src: "Mag A" }, { _src: "Mag A" }, { _src: "IP B" }];
  assert.match(said(surveyPointsNotLoaded(rows, new Error("fetch failed")), "The survey points could not be drawn: Mag A · IP B Restart GeoStrix."), /fetch failed/);
  assert.match(said(surveyPointsNotDrawn(rows, new Error("boom")), "3 geophysics point(s) failed to render: Mag A · IP B Check the file and try again."), /boom/);
});

test("a hole rename that can't happen says what to type", async () => {
  const { renameRefused } = await lib();
  said(renameRefused("exists", "H1", "H2"), "Can't rename H1: a hole called H2 already exists. Try another id.");
  said(renameRefused("empty", "H1", ""), "Can't rename H1: the new id is empty. Try another id.");
});

test("the 3D View builds these five through the shared module", () => {
  const src = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  for (const f of ["assayMarkersFailed", "surveyPointsNotLoaded", "surveyPointsNotDrawn", "surfaceSamplesFailed", "renameRefused"]) assert.ok(src.includes(`${f}(`), f);
  assert.equal((src.match(/errorNotice\(/g) || []).length, 0);
});
