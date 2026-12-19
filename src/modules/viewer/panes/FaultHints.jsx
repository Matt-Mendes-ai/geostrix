// TASKS.csv #5262 — the faults the holes suggest (lib/faultSuggest.js) in the stack's Faults step: one line, the detail on click. A list to
// judge, never added to the model: a fault is still added from the list above it.
import { useState } from "react";
import { t as tr } from "../../../lib/i18n.js";

const deg = (a) => String(Math.round(a) % 360).padStart(3, "0");

function line(f) {
  const of = (kind) => f.signs.filter((s) => s.kind === kind).map((s) => s.hole).join(", ");
  const step = f.kind !== "step" ? `${f.holes[0]} / ${f.holes[1] ?? "—"}:` // a hole sign alone: the hole and its neighbour
    : tr("Strike {strike}°, down to {down}°, about {m} m: {a} / {b}.", { strike: deg(f.strikeAz), down: deg(f.downAz), m: Math.round(f.throwM), a: f.holes[0], b: f.holes[1] });
  if (f.sign === "normal") return `${step} ${tr("Normal: section missing in {holes}.", { holes: of("missing") })}`;
  if (f.sign === "reverse") return `${step} ${tr("Reverse: units repeat in {holes}.", { holes: of("repeat") })}`;
  return step;
}

export default function FaultHints({ hints }) {
  const [open, setOpen] = useState(false);
  const list = hints?.faults || [];
  if (!list.length) return null;
  return (
    <div style={{ marginTop: 4, fontSize: "var(--font-size-xs)" }}>
      <button type="button" data-btn-own="" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--color-accent-dark)", textAlign: "left", font: "inherit" }}>
        {tr("Likely faults: {n}", { n: list.length })} {open ? "▾" : "▸"}
      </button>
      {open && (
        <ul style={{ margin: "3px 0 0", paddingLeft: 16, color: "var(--color-text-secondary)", lineHeight: 1.4 }}>
          {list.map((f, i) => <li key={i}>{line(f)}</li>)}
        </ul>
      )}
    </div>
  );
}
