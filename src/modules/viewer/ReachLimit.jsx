// TASKS.csv #5590 (Matt, 2026-12-24) — the switch for the reach limit of halos and closed bodies (lib/haloSupport.js clipToReach), on by
// default, beside the settings of both panes that build one.
import { t as tr } from "../../lib/i18n.js";

export default function ReachLimit({ on, set }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, marginBottom: 4, fontSize: "var(--font-size-sm)", cursor: "pointer" }}
      title={tr("Stops it three quarters of a hole spacing from the nearest logged sample inside it. Off: as far as the search takes it.")}>
      <input type="checkbox" checked={on !== false} onChange={(e) => set(e.target.checked)} />{tr("Limit reach")}
    </label>
  );
}
