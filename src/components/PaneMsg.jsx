// TASKS.csv #5288 — a tool pane's own message line: a plain string is drawn as it always was; a notice (lib/failedNotice.js: the line, and the raw message / file / rows behind a
// closed More) goes through NoticeLine, so a pane that keeps its message in local state shows an error in the standard shape too.
import React from "react";
import NoticeLine from "../modules/viewer/NoticeLine.jsx";

export default function PaneMsg({ msg, style, ...rest }) {
  if (!msg) return null;
  if (typeof msg === "string") return <div style={style} {...rest}>{msg}</div>;
  return <div style={style} className="pane-msg" role="alert" data-pane-error="" {...rest}><NoticeLine text={msg.text} error={msg.level === "error"} more={msg.more} /></div>;
}
