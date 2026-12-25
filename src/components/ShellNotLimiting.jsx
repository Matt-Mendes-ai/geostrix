// TASKS.csv #5614, #5618 — said by Grade estimation and Grade-tonnage alike: the element's grade shell does not limit them, and why it is no default
// (lib/estimatePlane.js gradeShellOf: #5521, #5597). shell: { name, notByDefault: undefined | "wall" | "misses", wallShare }
import { t as tr } from "../lib/i18n.js";
import { wallText } from "../lib/shellWithheld.js";

export default function ShellNotLimiting({ shell }) {
  return <>{tr("Not limited to the grade shell \"{name}\".", { name: shell.name })}{" "}
    {shell.notByDefault === "wall" ? wallText(shell.wallShare) + " " : shell.notByDefault ? tr("It holds under half of its composites.") + " " : ""}</>;
}
