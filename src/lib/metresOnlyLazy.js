// TASKS.csv #5334 — a tool given only in a metric project: retryLazy(() => import("./X.jsx"), metresOnly); the wrapper loads with the tool, not at the start.
// Apart from metreUnits.js (#5555): workers import that, and each of seven worker builds then took React and every icon in through MetresOnly.jsx.
export const metresOnly = (m) => import("../components/MetresOnly.jsx").then((x) => x.metresOnly(m));
export const metresOnlyDialog = (title) => (m) => import("../components/MetresOnly.jsx").then((x) => x.metresOnlyDialog(title)(m));
