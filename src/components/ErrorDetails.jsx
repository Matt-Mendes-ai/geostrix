// TASKS.csv #5287 — an error shown in a dialog: a string as it is, or a describeError notice (#5214: what happened, how to go on) with its
// details behind More, so the dialog's state stays and the raw message is one click away.
import React from "react";
import MoreFold from "./MoreFold.jsx";

export default function ErrorDetails({ error }) {
  if (!error) return null;
  if (typeof error === "string") return error;
  return <>{error.text}{error.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{error.more}</div></MoreFold>}</>;
}
