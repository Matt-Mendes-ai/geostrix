// TASKS.csv #5779 (group 8, Matt's yes of 2026-12-27) — the DC / IP tools that take more than one line: 3D lines (#643), a 3D array (#1967) and Merge (#640), one card with three squares and the
// chosen one's cards under it. While it is open the line's own cards make way for it (DcipPanel), so one gold button is on screen. All three stay mounted: their choices survive.
import React from "react";
import { FoldCard, TabBody } from "./CardPane.jsx";
import { Squares } from "./tileParts.jsx";
import { Box, Grid3x3, Combine } from "./icons.js";
import DcipMergePanel from "./DcipMergePanel.jsx";
import Dcip3dPanel from "./Dcip3dPanel.jsx";
import Dcip3dArrayPanel from "./Dcip3dArrayPanel.jsx";
import { t as tr } from "../lib/i18n.js";

export default function DcipMoreTools({ lines, open, setOpen, tool: picked, setTool }) {
  const tool = picked || (lines > 1 ? "lines" : "array");
  const square = (id, Icon, label, title) => ({ id, Icon, label, title, pressed: tool === id, onClick: () => setTool(id) });
  return (<>
    <FoldCard label={tr("Merge lines, 3D arrays")} sum={!open && lines ? tr(lines === 1 ? "{n} line in this project" : "{n} lines in this project", { n: lines }) : null} data-more-dcip="" open={open} onOpen={setOpen}>
      <Squares items={[
        square("lines", Box, tr("3D lines"), `${tr("True 3D inversion")}. ${tr("Inverts every reading of the chosen lines, cross lines included, in one 3D model. Far heavier than 2D: check the estimate.")}`),
        square("array", Grid3x3, tr("3D array"), tr("3D survey from electrode coordinates")),
        square("merge", Combine, tr("Merge"), tr("Merge lines into 3D")),
      ]} />
    </FoldCard>
    <div hidden={!open} data-dcip-tool={tool}><TabBody>
      <div hidden={tool !== "lines"}><Dcip3dPanel /></div>
      <div hidden={tool !== "array"}><Dcip3dArrayPanel /></div>
      <div hidden={tool !== "merge"}><DcipMergePanel /></div>
    </TabBody></div>
  </>);
}
