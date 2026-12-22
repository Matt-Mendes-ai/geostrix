// TASKS.csv #5349 — one loader for the sidebar's file: ViewerModule draws it and fetches it when idle, App fetches it when the pointer or focus reaches its tab
export const loadModellingSidebar = () => import("../modules/viewer/ModellingSidebar.jsx");
