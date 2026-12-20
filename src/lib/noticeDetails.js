// TASKS.csv #5214 — the lines behind a notice's More (describeError's details): File, Rows, Samples, Message; a list over 10 is cut ("1, 2, 3 … +N").
import { t } from "./i18n.js";

const cut = (a, k = 10) => (a.length > k ? `${a.slice(0, k).join(", ")} … +${a.length - k}` : a.join(", "));
export const detailsText = (d) => {
  const list = (l, a) => (a?.length ? `${t(l)}: ${cut(a)}` : null);
  return [d.file ? `${t("File")}: ${d.file}` : null, list("Rows", d.rows), list("Samples", d.ids), d.message ? `${t("Message")}: ${d.message}` : null].filter(Boolean).join("\n");
};
export default function NoticeDetails({ details }) { return detailsText(details); } // a component, so a notice can carry it lazily
