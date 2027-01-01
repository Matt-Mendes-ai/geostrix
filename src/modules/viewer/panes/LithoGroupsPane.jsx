// TASKS.csv #4070 — the Lithology groups pane of 3D Modelling.
import { retryLazy } from "../../../lib/lazyRetry.js";
import { ChevronDown, ChevronRight, Group, Plus } from "../../../components/icons.js";
import StepPane from "../../../components/StepPane.jsx";
import { askConfirm } from "../../../lib/confirmDialog.js";
import { t as tr } from "../../../lib/i18n.js";
import { colorForLithology, groupMemberRole, groupNameHint } from "../../../lib/layers.js";
import { caseVariantGroups, groupOfCode, groupOverlaps, subdivisionGroups } from "../../../lib/lithoGroups.js";
import { MoreMenu } from "../../../components/toolParts.jsx";
import { amberBox, Head, menuItem, muted, num } from "./paneParts.jsx";
import React, { Suspense } from "react";

const LithoSuggestBox = retryLazy(() => import("../../../components/LithoSuggestBox.jsx")); // TASKS.csv #2004

const SHOWN = 8;

// "V2J 334 + v2j 1": one unit under several codes
function SameRow({ s, title, label, onGroup }) {
  return (
    <div className="lg-same">
      <span title={tr("{codes} = {n} intervals", { codes: s.codes.map((c) => `${c} (${s.counts[c].toLocaleString()})`).join(" + "), n: s.total.toLocaleString() })}>{s.codes.map((c, i) => <React.Fragment key={c}>{i > 0 && " + "}<b><bdi>{c}</bdi></b> <i>{num(s.counts[c].toLocaleString())}</i></React.Fragment>)}</span>
      <button type="button" onClick={onGroup} title={title} className="gs-btn gs-btn--sm">{label}</button>
    </div>
  );
}

// TASKS.csv #2386 — one unit logged in several spellings (case, spaces); #2928 (2) — sub-divided codes of one unit (DID_U / DID_M / DID_L beside DID): offered as one group each, one click
function SameRock({ litho, lithoGroups, addLithoGroup }) {
  const spelt = caseVariantGroups(litho, lithoGroups), parts = subdivisionGroups(litho, lithoGroups), more = Math.max(0, spelt.length - SHOWN) + Math.max(0, parts.length - SHOWN);
  if (!spelt.length && !parts.length) return null;
  const add = (s) => addLithoGroup({ name: s.name, codes: s.codes });
  return (
    <div className="tl-card" role="group" aria-label={tr("Same rock, several codes")} style={{ gap: 7 }}>
      <Head end={spelt.length > 1 && <button type="button" onClick={() => spelt.forEach(add)} title={tr("Group all {n}", { n: spelt.length })} className="gs-btn gs-btn--sm">{tr("Group all")}</button>}><span style={{ flex: 1 }}>{tr("Same rock, several codes")}</span></Head>
      {spelt.slice(0, SHOWN).map((s) => <SameRow key={s.name} s={s} label={tr("Group")} onGroup={() => add(s)} />)}
      {parts.slice(0, SHOWN).map((s) => <SameRow key={"part " + s.name} s={s} label={tr("Group as {name}", { name: s.name })} title={tr("Model the parts as one unit, \"{name}\". Leave them apart when the parts are units of their own.", { name: s.name })} onGroup={() => add(s)} />)}
      {more > 0 && <div style={muted}>{tr("({n} more not listed)", { n: more })}</div>}
    </div>
  );
}

function GroupCard({ g, open, setOpen, crossCuts, role, setRole /* #6144: under Modelling codes, wins over the codes */, all, lithoGroups, update, remove, askPrompt }) {
  const codes = g.codes || [], [before, after] = tr("Role: {role}", { role: "\u0001" }).split("\u0001"), Mark = open ? ChevronDown : ChevronRight;
  return (
    <div className="tl-card lg-group" data-open={open || undefined}>
      <div className="lg-head">
        <input type="color" value={g.color || "#8a7fbf"} onChange={(e) => update(g.id, { color: e.target.value })} title={tr("Surface / legend colour for this group")} aria-label={tr("Colour of {name}", { name: g.name })} />
        <button type="button" data-btn-own="" className="lg-open" aria-expanded={open} title={open ? g.name : `${g.name}: ${tr("Choose which codes belong to this group")}`} onClick={() => setOpen(open ? null : g.id)}>
          <span className="lg-name"><bdi>{g.name}</bdi></span>
          {crossCuts && role !== "overburden" && <span className="lg-badge lg-badge--cut" title={tr("Contains a cross-cutting code (fault/dyke/breccia) — excluded from the Stratigraphic stack, same rail as a raw cross-cutting code")}>{tr("X-cut")}</span>}
          {role === "overburden" && <span className="lg-badge" title={setRole ? tr("Modelling codes") : tr("Every member is overburden — modelled as an overburden_base surface")}>{tr("OB")}</span>}
          <small>{num(codes.length)}</small><Mark size={14} className={open ? undefined : "sp-flip"} />
        </button>
      </div>
      {open && <>
        <div className="lg-codes" role="group" aria-label={g.name}>
          {all.length === 0 && <div style={muted}>{tr("No lithology codes loaded yet — import a litho CSV first.")}</div>}
          {all.map((u) => {
            const on = codes.includes(u);
            const elsewhere = on ? null : groupOfCode(lithoGroups, u, g.id); // TASKS.csv #1685 — held by another group: a click moves it here
            return (
              <button key={u} type="button" data-btn-own="" className="gs-chip" aria-pressed={on} data-elsewhere={elsewhere ? "" : undefined} onClick={() => update(g.id, { codes: on ? codes.filter((c) => c !== u) : [...codes, u] })}
                title={on ? tr("Remove {u} from this group", { u }) : elsewhere ? tr("In \"{group}\" — click to move it here", { group: elsewhere.name }) : tr("Add {u} to this group", { u })}><i style={{ background: colorForLithology(u) }} /><bdi>{u}</bdi></button>
            );
          })}
        </div>
        {codes.length > 0 && !setRole && groupNameHint(g) && <div style={muted}>{tr("Its name suggests {role}: set that in Modelling codes if it is what you mean.", { role: tr(groupNameHint(g)) })}</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {/* TASKS.csv #2052 — one rule for the group's role, said here */}
          <span style={{ ...muted, flex: 1 }} title={setRole ? tr("Modelling codes") : codes.length ? tr("Role: {role}, from its codes (Modelling codes, the implicit picker and the stack all read it).", { role: tr(groupMemberRole(g)) }) : undefined}>{codes.length > 0 && <>{before}<b>{tr(setRole || groupMemberRole(g))}</b>{after}</>}</span>
          <MoreMenu title={tr("More")} down fit>
            <button type="button" className="gs-btn gs-btn--sm" onClick={menuItem(() => askPrompt("Rename lithology group:", g.name, (name) => { if (name && name.trim()) update(g.id, { name: name.trim() }); }))}>{tr("Rename")}</button>
            <button type="button" className="gs-btn gs-btn--sm" style={{ color: "var(--color-danger-icon)" }} title={tr("Delete lithology group \"{name}\" (its codes stay in the log, just ungrouped)", { name: g.name })} onClick={menuItem(async () => { if (await askConfirm(tr("Delete lithology group \"{name}\"? Its codes stay in the log — they just stop being modelled together.", { name: g.name }))) remove(g.id); })}>{tr("Delete")}</button>
          </MoreMenu>
        </div>
      </>}
    </div>
  );
}

// TASKS.csv #5779 group 17 (Matt, 2026-12-27: "build all five as drawn") — a card for one rock under several codes, a card per group, the suggestions, then New group
export default function LithoGroupsPane({ addLithoGroup, askPrompt, emptyPaneHint, expandedLithoGroupId, layers, lithoGroupCrossCuts, lithoGroupRole, lithoGroups, lithoUnitsAll, litho_units, paneHeader, removeLithoGroup, setRoleOf, setExpandedLithoGroupId, toolPane, updateLithoGroup }) {
  if (toolPane !== "groups") return null;
  const none = lithoGroups.length === 0, noneYet = none && <div style={muted}>{tr("No groups yet.")}</div>;
  return (<>
    {paneHeader("Lithology groups", Group, "model", true /* #4070 */)}
    <StepPane id="groups" label={tr("Lithology groups")} column
      top={!litho_units.length && emptyPaneHint(tr("No lithology log yet: import one (Add data).") /* #4260 (6) — the cards' one door */) /* TASKS.csv #3606 — said first, as Implicit surface does */}
      steps={[{ key: "groups", label: tr("Groups"), named: true, bare: true, body: (<>
        <SameRock litho={layers.litho || []} lithoGroups={lithoGroups} addLithoGroup={addLithoGroup} />
        {groupOverlaps(lithoGroups).map((o) => ( // TASKS.csv #1685 — a saved project with a code in two groups: the tools would disagree
          <div key={o.code} style={amberBox}>{tr("{code} is in {n} groups ({groups}): the tools would read different memberships. Click it in the group it belongs to, and it leaves the others.", { code: o.code, n: o.groups.length, groups: o.groups.join(", ") })}</div>
        ))}
        {lithoGroups.map((g) => <GroupCard key={g.id} g={g} open={expandedLithoGroupId === g.id} setOpen={setExpandedLithoGroupId} crossCuts={lithoGroupCrossCuts(g)} role={lithoGroupRole(g)} setRole={setRoleOf?.(g)} all={lithoUnitsAll} lithoGroups={lithoGroups} update={updateLithoGroup} remove={removeLithoGroup} askPrompt={askPrompt} />)}
        <Suspense fallback={noneYet && <div className="tl-card">{noneYet}</div>}><LithoSuggestBox noneYet={noneYet} /></Suspense>{/* TASKS.csv #2004 — codes that name the same rock, proposed into groups from their meaning */}
      </>) }]}
      action={{ label: tr("New group"), icon: <Plus size={14} />, onClick: () => askPrompt("New lithology group name:", "", (name) => { if (name && name.trim()) setExpandedLithoGroupId(addLithoGroup({ name: name.trim() })); }), title: tr("New lithology group") }} />
  </>);
}
