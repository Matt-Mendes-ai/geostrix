// TASKS.csv #476 — what saving and recovery need only now and then, in ONE chunk loaded on use (desktop.js saveLazy): each separate
// import() costs about 200 bytes of startup JavaScript for its loader.
export * from "./SaveRecoveredText.js";
export * from "./autosaveSend.js";
export * from "./recoveryRead.js";
export * from "./holeNameText.js"; // #5644
export * from "./recoveryRestore.js";
export * from "./projectFileCheck.js";
export * from "./goodKept.js"; // #6056
export { withoutBadCounts } from "./storedCounts.js"; // #4686
// TASKS.csv #5796 — loaded only for a file that could need it; imported here outright, what it reads joined the startup JavaScript's preload lists
export const oldSampleCredit = (data) => (data?.savedBy || data?.project?.dataCredit ? data : import("./oldSampleCredit.js").then((m) => m.oldSampleCredit(data)));
