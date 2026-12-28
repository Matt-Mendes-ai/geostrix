// TASKS.csv #5944 — what a panel of two tabs shares. Head: 3D Modelling gives its own head (header: it shows that tab's notices too), Geophysics has the plain one.
// ImportNote: what an import said, and the raw message behind More; of: { text, info, more }
import React from "react";
import { TaskPaneHeader } from "./Ribbon.jsx";
import MoreFold from "./MoreFold.jsx";
import { StepMessage } from "./StepPane.jsx";

export const Head = ({ header, title, icon, tone, sub = null, onClose }) => (header ? header(title, icon, tone, true, sub) : <TaskPaneHeader title={title} icon={icon} tone={tone} sub={sub} onClose={onClose} />);

export function ImportNote({ of }) {
  return <div>
    <StepMessage message={{ text: of.text, level: of.info ? "info" : "error" }} />
    {of.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{of.more}</div></MoreFold>}
  </div>;
}
