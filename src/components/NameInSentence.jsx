// TASKS.csv #5867 — "Terrain: {name}" on one line, in Arabic: an English name inside the Arabic sentence lost its START ("… (CGM 71)" for "Fold axes (CGM 71)"). There the
// name is a part of its own, which gives way at its own end; left to right it is the one text it always was. text: a sentence with NAME_HERE where the name goes.
import React from "react";

export const NAME_HERE = "\u0001";

export default function NameInSentence({ text, name, title, style = null }) {
  const cut = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  const [before, after = ""] = String(text).split(NAME_HERE);
  if (document.documentElement.dir !== "rtl") return <span title={title} style={{ ...cut, ...style }}>{before}{name}{after}</span>;
  return (
    <span title={title} style={{ minWidth: 0, display: "flex", overflow: "hidden", whiteSpace: "pre", ...style }}>
      {before && <span style={{ flexShrink: 0 }}>{before}</span>}<span style={cut}>{name}</span>{after && <span style={{ flexShrink: 0 }}>{after}</span>}
    </span>
  );
}
