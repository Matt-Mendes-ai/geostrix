// TASKS.csv #4162 — a workbook's sheets reach the import as files named '<workbook> - <sheet>.csv': that name is a KEY (the import guesses the layer from the sheet name,
// and the layer name and every row's source file come from it), so it stays. What the user READS in a dialog heading or a notice is the workbook and the sheet: 'Kendal.xlsx › Assays'.
export const SHEET_SEP = " › ";
export const sheetDisplayName = (workbookName, sheet) => {
  const wb = String(workbookName || "workbook");
  const base = wb.replace(/\.xlsx$/i, "");
  return !sheet || sheet === base ? wb : `${wb}${SHEET_SEP}${sheet}`;
};
// A File for one sheet: the key as its name, the display name beside it (a File takes a plain property)
export const sheetFile = (s) => { const f = new File([s.text], s.name, { type: "text/csv" }); if (s.display) f.shownName = s.display; return f; };
export const fileShown = (file) => file?.shownName || file?.name || "";
export const modalShown = (modal) => modal?.shownName || modal?.file?.shownName || modal?.fileName || ""; // a dialog heading
