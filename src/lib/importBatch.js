// TASKS.csv #5436 — files imported one after another belong to the project they started in. shown(): that project is still the one shown.
// say(text): tells the person, once. -> gone(quiet): true once another project is shown; expect(n) / took() count the files for the message.
import { t as tr } from "./i18n.js";

export function importBatch(shown, say) {
  let told = false, total = 0, done = 0;
  const tell = () => {
    if (told) return;
    told = true;
    say(total > 1 ? tr("Another project was opened (files imported: {done}, left out: {left}).", { done, left: Math.max(0, total - done) }) : tr("Another project was opened: what was still waiting to be imported was left out."));
  };
  const gone = (quiet = false) => {
    if (shown()) return false;
    if (!quiet) tell();
    return true;
  };
  gone.expect = (n) => { total += n; };
  gone.took = () => { done++; };
  gone.leave = (one) => { if (one || total > 1) tell(); }; // said before the switch: the question drops the waiting files itself (one: #5731, a single file's window)
  return gone;
}
