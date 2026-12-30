// TASKS.csv #598 — Help > Report a problem. Matt (2026-10-03): "a tool in the help menu that they can send me a
// message directly, add screenshots or videos of the bug/crash and describe what they were doing". No server
// (offline + privacy pillars): GeoStrix builds a zip in the user's Downloads folder — their description, a picture
// of the window, their own screenshots / videos, system facts, recent errors, the Python engine's log, and the
// project only if they tick it — then opens their email app addressed to support@geostrix.com, asking them to
// attach the zip (a mailto: link cannot attach files). Nothing is sent by GeoStrix itself.
// TASKS.csv #6044 — also Feedback in the menu bar: Problem (all of the above, chosen first), Idea or Comment. Those two are one box and an email with that text: no .zip, nothing about the computer.
// TASKS.csv #6062 — whatever the way in, a text too long for the email link is copied whole and the email asks for it; if it cannot be copied, no .zip is made and no email opens.
// TASKS.csv #6065 — the same for the public GitHub page: copied first, then the page opens and asks for it.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Paperclip, FolderOpen, Mail } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell
import { useStore } from "../lib/store.jsx";
import { problemReportInfo, saveProblemReport, emailSupport, showReportFile, copyText, SUPPORT_EMAIL } from "../lib/desktop.js";
import { githubIssue } from "../lib/reportLinks.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786

const EMAIL_LIMIT = 20 * 1e6; // most mail services refuse attachments above ~20-25 MB
const MAX_ATTACH = 100 * 1e6;
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
const intoView = (node) => node?.scrollIntoView?.({ block: "nearest" }); // the step may scroll
const freeName = (files) => { let name = "screenshot.png"; for (let n = 2; files.some((f) => f.name === name); n++) name = `screenshot (${n}).png`; return name; }; // the clipboard calls every picture image.png
const fmtMB = (b) => `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`;

export default function ReportProblemModal({ screenshot, crashed = false, onClose }) {
  const { getProjectPayload, project } = useStore();
  const given = crashed ? "GeoStrix closed unexpectedly." : "";
  const [what, setWhat] = useState(given);
  const [kind, setKind] = useState("problem"), problem = kind === "problem", message = !problem && what === given ? "" : what; // #6044: one text for the three, so a change of mind keeps it
  const [sent, setSent] = useState(null), [copied, setCopied] = useState(false); // #6044: { long }, an email was opened
  const [steps, setSteps] = useState(""), [posted, setPosted] = useState(false); // posted: a long text was copied for the GitHub page
  const [includeShot, setIncludeShot] = useState(!!screenshot);
  const [includeLog, setIncludeLog] = useState(true);
  const [includeProject, setIncludeProject] = useState(false);
  const [files, setFiles] = useState([]);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // { name, path }
  const [error, setError] = useState(null);
  useEffect(() => { problemReportInfo().then(setInfo).catch(() => setInfo({})); }, []);
  const shotUrl = useMemo(() => (screenshot ? URL.createObjectURL(new Blob([screenshot], { type: "image/png" })) : null), [screenshot]);
  useEffect(() => () => { if (shotUrl) URL.revokeObjectURL(shotUrl); }, [shotUrl]);
  const attachBytes = files.reduce((t, f) => t + f.size, 0);
  const errors = (typeof window !== "undefined" && window.__geostrixErrors) || [];
  const version = info?.app || "?", paste = tr("Paste your message here.");

  const build = async () => {
    if (!what.trim()) { setError(sayFirst); return; }
    if (attachBytes > MAX_ATTACH) { setError(tr("The attachments are {v} — over 100 MB. Leave the largest video out and share it through a cloud link.", { v: fmtMB(attachBytes) })); return; }
    await run(async () => {
      const fileData = [];
      for (const f of files) fileData.push({ name: f.name, data: new Uint8Array(await f.arrayBuffer().catch((err) => { throw new Error(tr("Could not read {name}: {message}", { name: f.name, message: err.message })); })) });
      const { buildProblemReport } = await import("../lib/problemReport.js");
      const { bytes } = buildProblemReport({ what, steps, crashed, info: { ...info, render: window.__geostrixRenderInfo?.() ?? null /* #3620 */ }, screenshot, includeShot, includeLog, includeProject, projectPayload: includeProject ? getProjectPayload() : null, files: fileData, errors, project, userAgent: navigator.userAgent });
      const name = `GeoStrix-report-${stamp()}.zip`, { long, text } = await report(name, bytes.length);
      if (long) await copy(text); // before the .zip: if this fails nothing was made
      const res = await saveProblemReport(bytes, name);
      if (!res?.ok) throw new Error(res?.error || tr("The report could not be saved."));
      const mail = await report(res.name, bytes.length); // another report of this minute: the name got a number
      await mailTo(mail, long ? null : mail.text);
      setDone({ name: res.name, path: res.path, size: bytes.length });
    });
  };
  const run = async (job) => { setBusy(true); setError(null); setPosted(false); try { await job(); } catch (err) { setError(err.message || String(err)); } finally { setBusy(false); } };
  const report = async (fileName, bytes) => (await import("../lib/problemReport.js")).problemReportEmail({ what, steps, version, fileName, bytes, emailLimit: EMAIL_LIMIT, paste });
  const mailTo = async ({ subject, body, long }, text) => {
    if (long && text !== null) await copy(text);
    const r = await emailSupport(subject, body);
    if (r?.ok === false) throw new Error(r.error);
    setSent({ long });
  };

  const send = () => run(async () => {
      const { feedbackEmail } = await import("../lib/problemReport.js");
      await mailTo(feedbackEmail({ kind, text: message, version, paste }), message.trim()); setAt(1);
  });
  const issue = () => githubIssue({ what, steps, version, paste });
  const post = (e) => { // a short text: the link itself is followed
    const { long, text, url } = issue();
    if (!long || e.button > 1) return;
    e.preventDefault();
    if (!busy) run(async () => { await copy(text); window.open(url, "_blank", "noreferrer"); setPosted(true); });
  };
  const copy = async (text) => { const r = await copyText(text); if (!r?.ok) throw new Error(r?.error); };

  const lbl = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", display: "block", marginBottom: 4 };
  const area = { width: "100%", boxSizing: "border-box", fontFamily: "inherit", fontSize: "var(--font-size-base)", padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 5, resize: "vertical" };
  const chk = { display: "flex", alignItems: "flex-start", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginBottom: 6 };
  const btn = (primary) => ({ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 6, cursor: "pointer", fontSize: "var(--font-size-base)", border: primary ? "1px solid var(--color-success-border)" : "1px solid var(--color-border)", background: primary ? "var(--color-success-bg)" : "var(--color-bg)", color: primary ? "var(--color-success-text)" : "var(--color-text)" });
  // TASKS.csv #4073 (Matt: "similar for all pop up windows") — steps: 1 Describe, 2 Include -> Create report & open email, 3 Send (attach the file and send it)
  const [at, setAt] = useState(0);
  useEffect(() => { if (done) setAt(2); }, [done]);
  const heading = tr("Feedback"), sayFirst = tr("Say briefly what went wrong first."), nothingSent = tr("Nothing is sent without you."), mailLine = <>{tr("It opens in your email.")}{" "}{nothingSent}</>; // heading: the dialog's name, seen (not a tooltip)
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{heading}</summary>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{!problem ? mailLine : tr("{v}What you write here and the details below go into a .zip in Downloads, and an email to {SUPPORT_EMAIL} opens: you attach and send it. Nothing is sent without you.", { v: crashed ? tr("GeoStrix didn't close normally last time. ") : "", SUPPORT_EMAIL })}</div>
    </details>
  );
  const picture = tr("A picture of the GeoStrix window{v}", { v: screenshot ? "" : tr(" (not available here)") }), addFiles = tr("Add screenshots or videos…"), close = { label: tr("Done"), onClick: onClose };
  // TASKS.csv #6076 — a picture or file pasted or dropped anywhere in the window is one more file. Not while the report is made or once it is (Email): the email is the place then
  const takes = useRef(false); takes.current = !busy && !(problem && at === 2);
  useEffect(() => {
    const take = (e) => {
      const data = e.clipboardData || e.dataTransfer, given = Array.from(data?.files || []);
      if (!given.length || !takes.current) return;
      const pasted = e.type === "paste", text = pasted && /^(TEXTAREA|INPUT)$/.test(e.target?.tagName) && data.getData("text/plain");
      if (!text) e.preventDefault(); // text with a picture (Word, a browser, Excel): the text goes to its box as well
      setFiles((p) => given.reduce((l, f) => [...l, pasted && f.name === "image.png" ? new File([f], freeName(l), { type: f.type }) : f], p));
    };
    for (const type of ["paste", "drop"]) window.addEventListener(type, take);
    return () => { for (const type of ["paste", "drop"]) window.removeEventListener(type, take); };
  }, []);
  const fileList = files.length > 0 && (
    <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: "var(--font-size-sm)" }}>
      {files.map((f, i) => <li key={`${f.name}-${i}`}>{f.name} ({fmtMB(f.size)}) <button data-btn-own="" type="button" onClick={() => setFiles((p) => p.filter((_, k) => k !== i))} aria-label={tr("Remove {name}", { name: f.name })} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-danger-icon)" }}>{tr("remove")}</button></li>)}
    </ul>
  );
  const byHand = <strong>{tr("Attach the file to that email before you send it")}</strong>;
  const kinds = { problem: tr("Problem"), idea: tr("Idea"), comment: tr("Comment") };
  const opened = tr("Your email app should have opened a message to {SUPPORT_EMAIL}.", { SUPPORT_EMAIL }), noApp = <p style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>{tr("No email app? Write to {SUPPORT_EMAIL} from your webmail.", { SUPPORT_EMAIL })}</p>;
  const pasteIt = <p><strong>{tr("Too long for a link: your message is copied. Paste it where asked.")}</strong></p>;
  const again = (onClick) => <button type="button" className="gs-btn" onClick={onClick}><Mail size={14} />{" "}{tr("Open the email again")}</button>;
  const describe = { key: "describe", label: tr("Message"), primary: problem ? { label: tr("Next: contents"), disabled: !what.trim() } : { label: tr("Open email"), onClick: send, disabled: busy || !message.trim() }, hint: !problem || what.trim() ? "" : sayFirst, render: () => (
      <div style={{ flex: 1, minWidth: 0 }}>
        <div role="radiogroup" aria-label={heading} style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px", marginBottom: 10, fontSize: "var(--font-size-base)" }}>
          {Object.entries(kinds).map(([k, name]) => <label key={k} style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer", fontWeight: k === kind ? 600 : 400 }}><input type="radio" name="rp-kind" value={k} checked={k === kind} onChange={() => { setKind(k); setError(null); }} />{name}</label>)}
        </div>
        <p style={{ marginTop: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.5 }}>{problem && crashed ? `${tr("GeoStrix didn't close normally last time. ")}` : ""}{problem ? <>{tr("It goes into a .zip you attach to an email.")}{" "}{nothingSent}</> : mailLine}</p>
            <label style={lbl} htmlFor="rp-what">{problem ? tr("What went wrong? *") : kind === "idea" ? tr("What would help you?") : kinds.comment}</label>
            <textarea id="rp-what" rows={problem ? 3 : 6} value={message} onChange={(e) => { setWhat(e.target.value); setCopied(false); setPosted(false); }} style={area} placeholder={problem ? tr("e.g. The grade shell never finishes; the window can't be clicked after an import") : undefined} autoFocus />
            {problem && <><label style={{ ...lbl, marginTop: 10 }} htmlFor="rp-steps">{tr("What were you doing just before? (steps help a lot)")}</label>
            <textarea id="rp-steps" rows={3} value={steps} onChange={(e) => { setSteps(e.target.value); setPosted(false); }} style={area} placeholder={tr("1. Imported collars.csv 2. Opened Grade shell 3. Clicked Generate…")} /></>}
            {fileList && <div role="status" key={files.length} ref={intoView}>{fileList}{!problem && byHand}</div>}
      </div>
    ) };
  const flow = problem ? [describe,
    { key: "include", label: tr("Contents"), primary: { label: busy ? tr("Making the report…") : tr("Create report & open email"), onClick: build, disabled: busy }, render: () => (
      <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ marginTop: 12 }}>
              <div style={lbl}>{tr("Include")}</div>
              <label style={chk}><input type="checkbox" checked={includeShot && !!screenshot} disabled={!screenshot} onChange={(e) => setIncludeShot(e.target.checked)} style={{ marginTop: 2 }} />
                <span>{picture}{shotUrl && includeShot ? <img src={shotUrl} alt={picture} style={{ display: "block", maxWidth: 220, marginTop: 4, border: "1px solid var(--color-border)", borderRadius: 4 }} /> : null}</span></label>
              <label style={chk}><input type="checkbox" checked={includeLog && !!info?.sidecarLogTail} disabled={!info?.sidecarLogTail} onChange={(e) => setIncludeLog(e.target.checked)} style={{ marginTop: 2 }} />
                <span>{tr("The Python engine's recent log{v} — can show file names and folders from your computer", { v: info && !info.sidecarLogTail ? tr(" (none yet)") : "" })}</span></label>
              <label style={chk}><input type="checkbox" checked={includeProject} onChange={(e) => setIncludeProject(e.target.checked)} style={{ marginTop: 2 }} />
                <span><strong>{tr("The current project")}</strong>{" "}{tr("— off by default: it contains your data (holes, assays, locations). Only tick it if you're happy to share them.")}</span></label>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                <label style={{ ...btn(false), position: "relative" }}>
                  <Paperclip size={14} />{" "}{addFiles}<input type="file" multiple accept="image/*,video/*,.txt,.log,.csv" onChange={(e) => { const chosen = Array.from(e.target.files || []); e.target.value = ""; setFiles((p) => [...p, ...chosen]); }} /* #6070: read before the box is cleared */ style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }} aria-label={addFiles} />
                </label>
                <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Or paste or drop them here. Video: Win + Alt + R.")}</span>
              </div>
              {fileList}
              {attachBytes > EMAIL_LIMIT && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginTop: 6 }}>{tr("Attachments add up to {v}, over most email limits (≈ 20 MB): a cloud link may be needed.", { v: fmtMB(attachBytes) })}</div>}
              <details style={{ marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
                <summary style={{ cursor: "pointer" }}>{tr("Always included: system details and recent errors")}</summary>
                <div style={{ marginTop: 4, lineHeight: 1.5 }}>{tr("GeoStrix {version}{v}{v2}{v3}{v4}. {v5} No passwords, no account details.", { version, v: info?.os ? ` · ${info.os}` : "", v2: info?.memoryGB ? tr(" · {total} GB RAM", { total: info.memoryGB.total }) : "", v3: info?.cpu ? ` · ${info.cpu}` : "", v4: info?.display ? ` · display ${info.display}` : "", v5: errors.length ? tr("{errors} error(s) recorded this session.", { errors: errors.length }) : tr("No errors recorded this session.") })}</div>
              </details>
            </div>
              <a href={issue().url} onClick={post} onAuxClick={post} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 8, fontSize: "var(--font-size-sm)" }}>{tr("Or report it on GitHub (public)")}</a>
              {posted && <div role="status" ref={intoView}>{pasteIt}</div>}
      </div>
    ) },
    { key: "send", label: tr("Email"), primary: close, render: () => (
      <div style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", lineHeight: 1.5 }}>
        {done && (<>
            <p style={{ marginTop: 0 }}><strong>{tr("Saved {name}", { name: done.name })}</strong>{" "}{tr("({v}) in your Downloads folder.", { v: fmtMB(done.size) })}{" "}{opened}</p>
            {sent?.long && pasteIt}
            <p>{byHand}{" "}{tr("— GeoStrix can't attach it for you.{v}", { v: done.size > EMAIL_LIMIT ? tr(" It is too big for most email services: upload it to a cloud drive and paste the link into the email instead.") : "" })}</p>
            {noApp}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {done.path && <button type="button" className="gs-btn" onClick={() => showReportFile(done.path)}><FolderOpen size={14} />{" "}{tr("Show the file")}</button>}
              {again(() => run(async () => { const mail = await report(done.name, done.size); await mailTo(mail, mail.text); }))}
            </div>
        </>)}
      </div>
    ) },
  ] : [describe, { key: "sent", label: tr("Email"), hint: "", primary: close, render: () => (
      <div style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", lineHeight: 1.5 }}>
        <p style={{ marginTop: 0 }}>{opened}</p>
        {sent?.long && pasteIt}{fileList && <p>{byHand}</p>}
        {noApp}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="gs-btn" onClick={() => copy(message.trim()).then(() => setCopied(true), (err) => setError(err.message))}>{copied ? tr("Copied") : tr("Copy")}</button>
          {again(send)}
        </div>
      </div>
    ) }];
  return <StepDialog title={heading} onClose={onClose} steps={flow} at={at} onAt={(i) => setAt(done || !problem ? i : Math.min(i, 1))} help={help} error={error} width="min(620px, 94vw)" />;
}
