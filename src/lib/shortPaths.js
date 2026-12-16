// TASKS.csv #5229 — a system message's Windows paths cut to their file names: "copyfile 'C:\...\x.pdf.tmp' -> 'C:\...\x.pdf'" ran off the save notice
export const shortPaths = (message) => String(message ?? "").replace(/(?:\b[A-Za-z]:|\\)\\(?:[^'"\\\r\n]*\\)+/g, "");
