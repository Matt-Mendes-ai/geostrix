// TASKS.csv #4168 / #4180 / #4190 (the Kendal review, batch 2) — the detection limit, read in ONE place. A '<' result is stored at HALF the limit the lab reported ('<2' is stored 1),
// everywhere in the app (Identify's 'As <2 ppm', the QC export, the SQL workspace); a screen that prints '<' + the stored value shows half the limit ('<1').
export const reportedLimit = (stored) => +(Number(stored) * 2).toPrecision(4);
