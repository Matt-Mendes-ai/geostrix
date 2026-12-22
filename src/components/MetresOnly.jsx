// TASKS.csv #5334 — a tool whose results are volumes, tonnes or lengths worked out in metres, in a project whose CRS is not in metres: the reason in
// its place (the banner above the view moves the project). Used where the tool is loaded: lazy(() => import("./X.jsx").then(metresOnly)).
import React from "react";
import StepDialog from "./StepDialog.jsx";
import { useStore } from "../lib/store.jsx";
import { figuresOff } from "../lib/metreUnits.js";
import { metresReason } from "../lib/metresBlock.js"; // TASKS.csv #5340: the one sentence
import { t as tr } from "../lib/i18n.js";

export const MetresNote = () => <div role="note" data-metres-only="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45, margin: "4px 0 8px" }}>{metresReason()}</div>;

const wrap = (Tool, Note) => function MetresOnly(props) {
  const { project } = useStore();
  return figuresOff(project) ? <Note {...props} /> : <Tool {...props} />;
};
export const metresOnly = (m) => ({ default: wrap(m.default, MetresNote) });
const DialogNote = ({ title, onClose }) => <StepDialog title={title} onClose={onClose} steps={[{ key: "units", label: tr("Units"), render: () => <MetresNote />, primary: { label: tr("Close"), onClick: onClose } }]} at={0} onAt={() => {}} width="min(420px, 94vw)" />;
export const metresOnlyDialog = (title) => (m) => ({ default: wrap(m.default, (p) => <DialogNote title={title()} onClose={p.onClose} />) });
