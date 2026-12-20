// TASKS.csv #5214 — an error in the standard shape, kept OUT of notices.js (which every start loads): the flows that use it are lazy chunks, so it costs startup nothing.
import { createElement, lazy, Suspense } from "react";
import { errorNotice } from "./notices.js";
import { t as tr } from "./i18n.js";

// The shape: what happened and what it touched, then how to go on (all one translated line, from translated parts), and the
// details behind More: details { file, rows, ids, message } (formatted in noticeDetails.js, loaded only when a notice with details is drawn: startup +0).
const Details = lazy(() => import("./noticeDetails.js"));
export const describeError = ({ what, affected, next, details }) => errorNotice([what, affected, next].filter(Boolean).join(" "), details ? createElement(Suspense, { fallback: null }, createElement(Details, { details })) : null);
// the standard problem with a file the user gave: "Couldn't read {name}." / "{name} has no rows.", how to go on, the file and the raw message behind More
export const fileProblem = (file, kind, e) => describeError({ what: kind === "read" ? tr("Couldn't read {name}.", { name: file.name }) : tr("{name} has no rows.", { name: file.name }), next: tr("Check the file and try again."), details: { file: file.name, message: kind === "read" ? (e?.message || String(e)) : null } });
