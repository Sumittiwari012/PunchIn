import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { leadApi, errMsg } from "./leadsApi";
import { Feedback, LeadRow, LoadMore, SearchBox, TaskBar, TaskFilter, inr, taskParams, useDebounced, useFetch, useInfinite, useReturnFromCall, useTasks } from "./LeadUi";

import { TaskPeople } from "./LeadMonitoring";

const PAGE = 20;

/* ───────────── Add one lead (opened from the floating + button) ───────────── */
export function AddLeadForm({ ctx, onDone, onCancel }) {
  const [f, setF] = useState({ name: "", phone: "", amount: "", date: "", reference: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const [dupId, setDupId] = useState(null); // existing closed customer that can be re-queued
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const hasPurchase = f.amount !== "";

  const submit = async () => {
    setBusy(true);
    setFb(null);
    setDupId(null);
    try {
      await leadApi.post("AddLead", {
        ...ctx,
        name: f.name.trim() || null,
        phone: f.phone.trim(),
        amount: hasPurchase ? Number(f.amount) : null,
        purchaseDate: hasPurchase && f.date ? f.date : null,
        reference: hasPurchase && f.reference.trim() ? f.reference.trim() : null,
        note: f.note.trim() || null,
      });
      onDone("Lead added to All leads.");
    } catch (e) {
      const d = e.response?.data;
      setFb({ type: "error", text: errMsg(e) });
      if (e.response?.status === 409 && d?.canRequeue) setDupId(d.customerId);
    } finally {
      setBusy(false);
    }
  };

  const requeue = async () => {
    setBusy(true);
    try {
      const r = await leadApi.post("RequeueCustomers", { ...ctx, customerIds: [dupId] });
      if (r.addedToPool > 0) onDone("Added back to All leads.");
      else setFb({ type: "error", text: "Could not re-queue (not allowed, or the customer already has an open lead)." });
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="lds-copy">
        The lead goes into All leads, where anyone in the group can claim it. A phone number that is already in this group is not added twice.
      </p>
      <label className="lds-label">Mobile number</label>
      <input className="lds-input" inputMode="tel" maxLength={15} placeholder="10-digit number" value={f.phone} onChange={set("phone")} autoFocus />
      <label className="lds-label">Name (optional)</label>
      <input className="lds-input" maxLength={200} value={f.name} onChange={set("name")} />
      <label className="lds-label">Purchase amount (optional)</label>
      <input className="lds-input" type="number" min="0" inputMode="decimal" value={f.amount} onChange={set("amount")} />
      {hasPurchase && (
        <>
          <label className="lds-label">Purchase date</label>
          <input className="lds-input" type="date" value={f.date} onChange={set("date")} />
          <label className="lds-label">Invoice no</label>
          <input className="lds-input" maxLength={100} value={f.reference} onChange={set("reference")} />
        </>
      )}
      <label className="lds-label">Note (optional)</label>
      <textarea className="lds-input" maxLength={900} value={f.note} onChange={set("note")} />
      <Feedback f={fb} />
      <div className="lds-actions">
        <button className="lds-btn lds-btn--primary" disabled={busy || f.phone.replace(/\D/g, "").length < 10} onClick={submit}>
          {busy ? "Saving…" : "Add lead"}
        </button>
        {dupId && (
          <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={requeue}>Re-queue existing</button>
        )}
        <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/* ───────────── All leads: claim, or (managers) hand leads to someone ───────────── */
export function PoolTab({ ctx, members, isManager, onOpen }) {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [selected, setSelected] = useState([]);
  const [assignTo, setAssignTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);

  const { items, loading, loadingMore, hasMore, loadMore, error, reload } = useInfinite(
    (page) => leadApi.get("GetPool", { ...ctx, search: q || undefined, page, pageSize: PAGE }),
    [ctx.groupId, q]
  );

  const claim = async (leadId) => {
    setFb(null);
    try {
      await leadApi.post("ClaimLead", { ...ctx, leadId });
      setFb({ type: "success", text: "Lead is now yours. Find it under My task." });
      reload();
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      reload();
    }
  };

  const assign = async () => {
    setBusy(true);
    setFb(null);
    try {
      const r = await leadApi.post("AssignFromPool", {
        ...ctx,
        leadIds: selected,
        toUserId: Number(assignTo),
        note: note.trim() || null,
      });
      setFb({ type: "success", text: r.message });
      setSelected([]);
      setNote("");
      reload();
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <div>
      <SearchBox value={search} onChange={setSearch} />
      <Feedback f={fb} />
      {error && <p className="lds-error">{error}</p>}

      {isManager && selected.length > 0 && (
        <div className="lds-card">
          <h4>Hand {selected.length} lead(s) to…</h4>
          <select className="lds-input" value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
            <option value="">Choose a member</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>{m.name}</option>
            ))}
          </select>
          <textarea className="lds-input" style={{ marginTop: 8 }} placeholder="Instruction (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="lds-btn lds-btn--primary lds-btn--full" disabled={!assignTo || busy} onClick={assign}>
            {busy ? "Assigning…" : "Assign"}
          </button>
        </div>
      )}

      <div>
        {loading && items.length === 0 ? (
          <p className="lds-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="lds-muted">No leads here yet. Tap + to add one.</p>
        ) : (
          items.map((it) => (
            <LeadRow
              key={it.leadId}
              item={it}
              onOpen={() => onOpen(it.leadId)}
              check={isManager ? { checked: selected.includes(it.leadId), onChange: () => toggle(it.leadId) } : null}
              right={
                <button className="lds-btn lds-btn--primary lds-btn--sm" onClick={() => claim(it.leadId)}>
                  Claim
                </button>
              }
            />
          ))
        )}
      </div>
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
    </div>
  );
}

/* ───────────── TASKS ─────────────
   A task is a seasonal campaign with hundreds or thousands of leads, split TOP-DOWN:
     · managers start with every lead of the task and give them to the people who report DIRECTLY to them
     · each of those can work their list, or give leads on to their own direct reports, and so on down the chain
     · a person higher up can take back what a direct report has not worked yet
   The last person in the chain works their list:
     To contact  → call / WhatsApp, then either
        · CLAIM the ones that are ready to do business (they stay with you under My task, tagged with the task), or
        · mark them CONTACTED (not interested / no response / wrong number / other): off the to-do list
     Contacted   → the ones already reached; can be moved back to To contact, or claimed later
   When "To contact" reaches zero the task is complete. Monitoring reads the same counts. */

// Endpoint names for LeadTaskWorkController. If yours differ, change them here only.
const TASK_API = { list: "GetTaskLeads", claim: "ClaimTaskLeads", mark: "MarkTaskLeadsContacted", reset: "ResetTaskLeads" };
const CONTACT_OUTCOMES = [
  ["NotInterested", "Not interested"],
  ["NoResponse", "No response"],
  ["WrongNumber", "Wrong number"],
  ["Other", "Other"],
];
const MAX_BATCH = 500; // same cap the backend uses for SetLeadTask

function TaskCard({ name, total, pending, contacted, claimed, complete, taken, percent, extra, onClick, onSplit }) {
  const pct = percent ?? (total ? Math.round(((contacted + claimed) / total) * 100) : 0);
  return (
    <div className="lds-task-item lds-row--click" onClick={onClick}>
      <div className="lds-task-head">
        <div className="lds-row-name">{name}</div>
        <span className="lds-task-pct">{pct}%</span>
      </div>
      <TaskBar claimed={claimed} contacted={contacted} pending={pending} />
      <div className="lds-row-sub">
        {pending} to contact · {contacted} contacted · {claimed} claimed · {total} total
      </div>
      <div className="lds-badges">
        {complete && <span className="lds-badge lds-badge--task">Complete</span>}
        {taken && <span className="lds-badge lds-badge--teal">On my list</span>}
        {extra}
      </div>
      {onSplit && (
        <div className="lds-actions" style={{ marginTop: 8 }}>
          <button
            className="lds-btn lds-btn--primary lds-btn--sm"
            onClick={(e) => {
              e.stopPropagation();
              onSplit();
            }}
          >
            Split to my team
          </button>
        </div>
      )}
    </div>
  );
}

/* One task opened. Used by both Task leads and My task.
   Leads are split top-down: you work the list that was given to you, and (if people report to you) give leads on
   to your IMMEDIATE reporters, or take back what they have not worked yet. */
function TaskWork({ ctx, task, isManager, onOpen, onBack, backLabel, onChanged }) {
  const taskId = Number(task.id);
  const stats = useFetch(() => leadApi.get("GetTasks", ctx), [ctx.groupId]);
  const team = useFetch(() => leadApi.get("GetTaskTeam", { ...ctx, taskId }), [ctx.groupId, taskId]);
  const s = (stats.data || []).find((t) => t.taskId === taskId);
  const t = team.data;
  const reports = t?.reports || [];
  const available = t?.available ?? 0;

  // opened from the "Split to my team" button on a My task card: scroll to the split panel once it is on screen
  const splitRef = useRef(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (task.split && t && !scrolled.current && splitRef.current) {
      scrolled.current = true;
      splitRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [task.split, t]);

  const [view, setView] = useState("pending"); // pending | contacted   (claimed leads are in the My leads tab)
  const [holder, setHolder] = useState(""); // "" = my list, otherwise the userId of a report whose list I look at
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [selected, setSelected] = useState([]);
  const [panel, setPanel] = useState(false); // "mark contacted" form
  const [outcome, setOutcome] = useState("NotInterested");
  const [note, setNote] = useState("");
  const [counts, setCounts] = useState({}); // userId -> how many leads to give
  const [giveSel, setGiveSel] = useState(""); // give the selected leads to…
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const [callItem, setCallItem] = useState(null);
  // A task opens on its PROGRESS (my share, split, progress per person). The lead list is only loaded
  // when I choose "Work my list", so this screen is not another All leads list.
  const [working, setWorking] = useState(false);

  const mine = holder === "";
  const canAct = mine;
  const { items, loading, loadingMore, hasMore, loadMore, error, reload } = useInfinite(
    (page) => {
      if (!working) return Promise.resolve({ total: 0, page, pageSize: PAGE, items: [] });
      const p = { ...ctx, taskId, search: q || undefined, page, pageSize: PAGE };
      return leadApi.get(TASK_API.list, { ...p, state: view, holderUserId: view === "pending" && holder ? Number(holder) : undefined });
    },
    [ctx.groupId, taskId, view, holder, q, working]
  );

  // Call tapped on a row: when the user comes back from the dialer, ask how it went
  const startCall = useReturnFromCall((item) => setCallItem(item));
  const onCall = (item) => startCall(item);

  const switchView = (v) => {
    setView(v);
    setSelected([]);
    setPanel(false);
  };
  const toggle = (id) => setSelected((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
  const allSelected = items.length > 0 && items.every((i) => selected.includes(i.leadId));
  const toggleAll = () => setSelected(allSelected ? [] : items.map((i) => i.leadId));
  const tooMany = selected.length > MAX_BATCH;

  const run = async (path, body, okText) => {
    setBusy(true);
    setFb(null);
    try {
      const r = await leadApi.post(path, { ...ctx, taskId, ...body });
      setFb({ type: "success", text: r.message || okText });
      setSelected([]);
      setPanel(false);
      setNote("");
      setCallItem(null);
      reload();
      stats.reload();
      team.reload();
      onChanged?.();
      return true;
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const claim = (ids) => run(TASK_API.claim, { leadIds: ids }, "Claimed. Find them under My leads.");
  const markContacted = (ids, o = outcome, n = note) => run(TASK_API.mark, { leadIds: ids, outcome: o, note: n.trim() || null }, "Marked as contacted.");
  const reset = (ids) => run(TASK_API.reset, { leadIds: ids }, "Moved back to To contact.");

  // ----- splitting -----
  // A manager can also KEEP some leads: they move from the pool every manager shares onto their own list
  const keep = isManager ? Math.max(0, Math.floor(Number(counts.keep) || 0)) : 0;
  const splits = [
    ...reports.map((r) => ({ toUserId: r.userId, count: Math.floor(Number(counts[r.userId]) || 0) })),
    ...(keep > 0 ? [{ toUserId: Number(ctx.userId), count: keep }] : []),
  ].filter((x) => x.count > 0);
  const splitTotal = splits.reduce((n, x) => n + x.count, 0);
  const splitEvenly = () => {
    const n = reports.length;
    if (!n || !available) return;
    const left = Math.max(0, available - keep); // what is not kept is shared evenly among the reports
    const base = Math.floor(left / n);
    const extra = left % n;
    const next = { keep: counts.keep };
    reports.forEach((r, i) => (next[r.userId] = base + (i < extra ? 1 : 0)));
    setCounts(next);
  };
  const giveSplits = async () => {
    if (await run("AllocateTaskLeads", { splits }, "Leads given.")) setCounts({});
  };
  const giveSelected = async () => {
    if (await run("AllocateTaskLeads", { leadIds: selected, toUserId: Number(giveSel) }, "Leads given.")) setGiveSel("");
  };
  const takeBack = (r) => {
    if (window.confirm(`Take back the ${r.pending} unworked lead(s) from ${r.name}?`)) run("RecallTaskLeads", { fromUserId: r.userId }, "Leads taken back.");
  };

  const chips = [
    ["pending", `To contact${t ? ` (${mine ? available : reports.find((r) => String(r.userId) === holder)?.pending ?? 0})` : ""}`],
    ["contacted", `Contacted${s ? ` (${s.contacted})` : ""}`],
  ];

  return (
    <div>
      <button className="lds-btn lds-btn--ghost lds-btn--sm" style={{ marginBottom: 10 }} onClick={onBack}>
        <ArrowLeft size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
        {backLabel}
      </button>

      <div className="lds-card">
        <h4>{task.name}</h4>
        {s ? (
          <>
            <TaskBar claimed={s.claimed} contacted={s.contacted} pending={s.pending} />
            <div className="lds-stats" style={{ gridTemplateColumns: "repeat(4, 1fr)", marginBottom: 8 }}>
              <div className="lds-stat"><b>{s.total}</b><span>Total</span></div>
              <div className="lds-stat"><b>{s.pending}</b><span>To contact</span></div>
              <div className="lds-stat"><b>{s.contacted}</b><span>Contacted</span></div>
              <div className="lds-stat"><b>{s.claimed}</b><span>Claimed</span></div>
            </div>
            {s.isComplete && <p className="lds-success" style={{ margin: "0 0 8px" }}>Every lead in this task has been contacted or claimed.</p>}
            <div className="lds-row-sub">
              {t ? `${t.mine.pending} on your list` : ""}
              {isManager && t?.unallocated > 0 ? ` · ${t.unallocated} not given out yet` : ""}
              {` · ${s.handlerCount} ${s.handlerCount === 1 ? "person holds" : "people hold"} unworked leads`}
            </div>
          </>
        ) : (
          <p className="lds-muted">Loading…</p>
        )}
      </div>

      <Feedback f={fb} />

      {/* ── my share of the task ── */}
      {!working && t && (
        <div className="lds-card">
          <h4>My share</h4>
          <div className="lds-stats" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginBottom: 8 }}>
            <div className="lds-stat"><b>{t.mine.pending}</b><span>To contact</span></div>
            <div className="lds-stat"><b>{t.mine.contacted}</b><span>Contacted</span></div>
            <div className="lds-stat"><b>{t.mine.claimed}</b><span>Claimed</span></div>
          </div>
          <button className="lds-btn lds-btn--primary lds-btn--full" style={{ marginTop: 0 }} onClick={() => setWorking(true)}>
            Work my list{available > 0 ? ` (${available})` : ""}
          </button>
        </div>
      )}

      {/* ── give leads on / take back ── */}
      {!working && (reports.length > 0 || (isManager && (t?.unallocated ?? 0) > 0)) && (
        <div className="lds-card" ref={splitRef}>
          <h4>Split this task</h4>
          <p className="lds-copy">
            {available > 0
              ? `You have ${available} lead(s). Give some to the people who report to you${isManager ? ", and keep some for yourself" : ""}. They can pass theirs on to their own team.`
              : "You have no unworked leads left to give. You can take back what your team has not worked yet."}
          </p>
          {isManager && available > 0 && (
            <div className="lds-row">
              <div className="lds-row-main">
                <div className="lds-row-name">Keep for me</div>
                <div className="lds-row-sub">Moves them from the shared pool onto your own list</div>
              </div>
              <input
                className="lds-input"
                style={{ width: 84, marginLeft: 8 }}
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="How many"
                value={counts.keep ?? ""}
                onChange={(e) => setCounts((c) => ({ ...c, keep: e.target.value }))}
              />
            </div>
          )}
          {reports.map((r) => (
            <div key={r.userId} className="lds-row">
              <div className="lds-row-main">
                <div className="lds-row-name">{r.name}</div>
                <div className="lds-row-sub">
                  {r.pending} to contact{r.peopleBelow > 0 ? ` · team ${r.teamPending}` : ""} · {r.teamContacted} contacted · {r.teamClaimed} claimed
                </div>
                <div className="lds-actions" style={{ marginTop: 6 }}>
                  <button className="lds-btn lds-btn--ghost lds-btn--sm" onClick={() => { setHolder(String(r.userId)); setView("pending"); setSelected([]); setWorking(true); }}>View list</button>
                  {r.pending > 0 && (
                    <button className="lds-btn lds-btn--ghost lds-btn--sm" disabled={busy} onClick={() => takeBack(r)}>Take back</button>
                  )}
                </div>
              </div>
              {available > 0 && (
                <input
                  className="lds-input"
                  style={{ width: 84, marginLeft: 8 }}
                  type="number"
                  min="0"
                  inputMode="numeric"
                  placeholder="How many"
                  value={counts[r.userId] ?? ""}
                  onChange={(e) => setCounts((c) => ({ ...c, [r.userId]: e.target.value }))}
                />
              )}
            </div>
          ))}
          {available > 0 && (
            <>
              {splitTotal > available && <p className="lds-error">You only have {available} lead(s).</p>}
              {isManager && splitTotal > 0 && splitTotal <= available && available > splitTotal && (
                <p className="lds-copy">{available - splitTotal} lead(s) stay in the pool that all managers share.</p>
              )}
              <div className="lds-actions" style={{ marginTop: 8 }}>
                <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={splitEvenly}>Split evenly</button>
                <button className="lds-btn lds-btn--primary" disabled={busy || splitTotal === 0 || splitTotal > available} onClick={giveSplits}>
                  {busy ? "Saving…" : splitTotal ? `Split ${splitTotal} lead(s)` : "Split"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── progress of everyone in my scope: tap a person to see their claims, notes and purchases ── */}
      {!working && (
        <div className="lds-card">
          <h4>Progress by person</h4>
          <p className="lds-copy">
            {isManager ? "Everyone in the group." : "You and the people below you."} Tap a person to see the leads they claimed.
          </p>
          <TaskPeople ctx={ctx} taskId={taskId} onOpen={onOpen} />
        </div>
      )}

      {working && (
        <>
      <button
        className="lds-btn lds-btn--ghost lds-btn--sm"
        style={{ marginBottom: 8 }}
        onClick={() => { setWorking(false); setHolder(""); setSelected([]); setPanel(false); }}
      >
        <ArrowLeft size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
        Task progress
      </button>

      {callItem && (
        <div className="lds-card">
          <h4>How did the call with {callItem.name} go?</h4>
          <div className="lds-actions">
            <button className="lds-btn lds-btn--primary" disabled={busy} onClick={() => claim([callItem.leadId])}>Ready — claim</button>
            {CONTACT_OUTCOMES.slice(0, 3).map(([v, label]) => (
              <button key={v} className="lds-btn lds-btn--ghost" disabled={busy} onClick={() => markContacted([callItem.leadId], v, "")}>{label}</button>
            ))}
            <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={() => setCallItem(null)}>Later</button>
          </div>
        </div>
      )}

      <SearchBox value={search} onChange={setSearch} />
      <div className="lds-chips">
        {chips.map(([v, label]) => (
          <button key={v} className={`lds-chip ${view === v ? "lds-chip--active" : ""}`} onClick={() => switchView(v)}>{label}</button>
        ))}
      </div>
      {view === "pending" && reports.length > 0 && (
        <select className="lds-input" style={{ marginBottom: 8 }} value={holder} onChange={(e) => { setHolder(e.target.value); setSelected([]); setPanel(false); }}>
          <option value="">My list</option>
          {reports.map((r) => (
            <option key={r.userId} value={r.userId}>{r.name}'s list</option>
          ))}
        </select>
      )}
      {error && <p className="lds-error">{error}</p>}
      {!mine && view === "pending" && <p className="lds-copy">You are looking at someone else's list. Take the leads back to work or give them on yourself.</p>}

      {canAct && items.length > 0 && (
        <div className="lds-top" style={{ alignItems: "center", marginBottom: 8 }}>
          <label className="lds-toggle" style={{ margin: 0, flex: 1 }}>
            <input type="checkbox" checked={allSelected} onChange={toggleAll} />
            {selected.length > 0 ? `${selected.length} selected` : "Select all loaded"}
          </label>
        </div>
      )}

      {canAct && selected.length > 0 && (
        <div className="lds-card">
          <h4>{selected.length} selected</h4>
          {tooMany && <p className="lds-error">Select at most {MAX_BATCH} leads at a time.</p>}
          <div className="lds-actions" style={{ marginTop: 6 }}>
            <button className="lds-btn lds-btn--primary" disabled={busy || tooMany} onClick={() => claim(selected)}>Claim</button>
            {view === "pending" ? (
              <button className="lds-btn lds-btn--ghost" disabled={busy || tooMany} onClick={() => setPanel((v) => !v)}>Mark contacted</button>
            ) : (
              <button className="lds-btn lds-btn--ghost" disabled={busy || tooMany} onClick={() => reset(selected)}>Back to To contact</button>
            )}
            <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={() => setSelected([])}>Clear</button>
          </div>
          {view === "pending" && (reports.length > 0 || isManager) && (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <select className="lds-input" value={giveSel} onChange={(e) => setGiveSel(e.target.value)}>
                <option value="">Give these to…</option>
                {isManager && <option value={ctx.userId}>Keep for me</option>}
                {reports.map((r) => (
                  <option key={r.userId} value={r.userId}>{r.name}</option>
                ))}
              </select>
              <button className="lds-btn lds-btn--ghost" disabled={!giveSel || busy || tooMany} onClick={giveSelected}>Give</button>
            </div>
          )}
          {panel && view === "pending" && (
            <>
              <label className="lds-label">What happened?</label>
              <select className="lds-input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                {CONTACT_OUTCOMES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
              <textarea className="lds-input" style={{ marginTop: 8 }} maxLength={1000} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="lds-btn lds-btn--primary lds-btn--full" disabled={busy || tooMany} onClick={() => markContacted(selected)}>
                {busy ? "Saving…" : `Mark ${selected.length} as contacted`}
              </button>
            </>
          )}
        </div>
      )}

      {loading && items.length === 0 ? (
        <p className="lds-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="lds-muted">
          {view === "pending"
            ? !mine
              ? "This person has no unworked leads of this task."
              : s?.total && s.pending === 0
              ? "Nothing left to contact in this task."
              : reports.length > 0
              ? "Nothing on your list. Give or take back leads in Your team above."
              : "Nothing on your list yet. Your manager splits the task leads among the team."
            : "No contacted leads yet."}
        </p>
      ) : (
        items.map((it) => (
          <LeadRow
            key={it.leadId}
            item={it}
            onOpen={() => onOpen(it.leadId)}
            onCall={canAct ? onCall : undefined}
            check={canAct ? { checked: selected.includes(it.leadId), onChange: () => toggle(it.leadId) } : null}
            right={
              canAct ? (
                <button className="lds-btn lds-btn--primary lds-btn--sm" disabled={busy} onClick={() => claim([it.leadId])}>Claim</button>
              ) : null
            }
          />
        ))
      )}
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
        </>
      )}
    </div>
  );
}

/* Task leads: every task in the group with its progress. Open one to browse it or work your own list.
   Nobody picks a task: leads reach each person from the person above them (see My task). */
export function TaskLeadsTab({ ctx, members, isManager, onOpen, selected, onSelect, onChanged }) {
  const { loading, data, error } = useFetch(() => leadApi.get("GetTasks", ctx), [ctx.groupId, selected]);

  if (selected) {
    return (
      <TaskWork ctx={ctx} task={selected} members={members} isManager={isManager} onOpen={onOpen} onChanged={onChanged}
        backLabel="Task leads" onBack={() => onSelect(null)} />
    );
  }

  const tasks = data || [];
  return (
    <div>
      <p className="lds-copy">Seasonal campaigns. Leads are given down the team by the person above. Open a task to see its progress and your list.</p>
      {error && <p className="lds-error">{error}</p>}
      {loading && !data ? (
        <p className="lds-muted">Loading…</p>
      ) : tasks.length === 0 ? (
        <p className="lds-muted">No tasks yet.{isManager ? " Tap + to create a task and upload its leads." : ""}</p>
      ) : (
        tasks.map((t) => (
          <TaskCard
            key={t.taskId}
            {...t}
            complete={t.isComplete}
            taken={t.takenByMe}
            extra={<span className="lds-badge lds-badge--muted">{t.handlerCount} holding leads</span>}
            onClick={() => onSelect({ id: String(t.taskId), name: t.name })}
          />
        ))
      )}
    </div>
  );
}

/* My task: one card per task given to me by the person above me (managers also hold the leads nobody has been given
   yet, and can keep some for themselves). Open a task to see its progress (mine and everyone's), split it, or choose
   "Work my list" to call / claim the leads on my list. "Split to my team" gives leads to my IMMEDIATE
   reporters; they can pass theirs on, and I can take back what they have not worked yet.
   Only the task work is here (To contact / Contacted, split, take back). Every lead I claim, from a task or not,
   moves to the My leads tab. */
export function MyTaskTab({ ctx, members, isManager, onOpen, onCall, selected, onSelect, onChanged }) {
  const { loading, data, error } = useFetch(() => leadApi.get("GetMyTasks", ctx), [ctx.groupId, selected]);

  if (selected) {
    return (
      <TaskWork ctx={ctx} task={selected} members={members} isManager={isManager} onOpen={onOpen} onChanged={onChanged}
        backLabel="My task" onBack={() => onSelect(null)} />
    );
  }

  const tasks = data || [];
  return (
    <div>
      <p className="lds-copy">Tasks given to you by the person above you. Work them, or give them on to the people who report to you.</p>
      {error && <p className="lds-error">{error}</p>}
      {loading && !data ? (
        <p className="lds-muted">Loading…</p>
      ) : tasks.length === 0 ? (
        <p className="lds-muted">No task on your list yet.{isManager ? " Tap + to create a task and upload its leads." : " Your manager gives out task leads."}</p>
      ) : (
        tasks.map((t) => (
          <TaskCard
            key={t.taskId}
            {...t}
            percent={t.percentDone}
            complete={t.isComplete}
            taken={t.total > 0}
            onSplit={t.canSplit ? () => onSelect({ id: String(t.taskId), name: t.name, split: true }) : undefined}
            extra={
              <>
                {t.total > 0 && <span className="lds-badge lds-badge--muted">I contacted {t.myContacted} · I claimed {t.myClaimed}</span>}
                {t.teamTotal > 0 && (
                  <span className="lds-badge lds-badge--muted">Team: {t.teamPending} to contact · {t.teamContacted} contacted · {t.teamClaimed} claimed</span>
                )}
              </>
            }
            onClick={() => onSelect({ id: String(t.taskId), name: t.name })}
          />
        ))
      )}
    </div>
  );
}


/* ───────────── Team leads (and my claimed leads that have no task) ─────────────
   mine = every lead I claimed, team = my team's leads */
export function LeadsTab({ ctx, mode, members, onOpen, onCall, presetHandler, onClearHandler, fixedTask }) {
  const [status, setStatus] = useState("InProgress");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [handler, setHandler] = useState(presetHandler ? String(presetHandler) : "");
  const tasks = useTasks(ctx);
  const [taskF, setTaskF] = useState(fixedTask ?? "");

  useEffect(() => {
    if (presetHandler) setHandler(String(presetHandler));
  }, [presetHandler]);

  const path = mode === "team" ? "GetTeamLeads" : "GetMyLeads";
  const { items, loading, loadingMore, hasMore, loadMore, error } = useInfinite(
    (page) =>
      leadApi.get(path, {
        ...ctx,
        status,
        search: q || undefined,
        handlerUserId: mode === "team" && handler ? Number(handler) : undefined,
        ...taskParams(taskF),
        page,
        pageSize: PAGE,
      }),
    [ctx.groupId, mode, path, status, q, handler, taskF]
  );

  return (
    <div>
      <SearchBox value={search} onChange={setSearch} />
      {fixedTask === undefined && <TaskFilter tasks={tasks} value={taskF} onChange={setTaskF} allowAny allowNone />}
      <div className="lds-chips">
        {["InProgress", "Closed"].map((s) => (
          <button key={s} className={`lds-chip ${status === s ? "lds-chip--active" : ""}`} onClick={() => setStatus(s)}>
            {s === "InProgress" ? "In progress" : "Closed"}
          </button>
        ))}
      </div>
      {mode === "team" && (
        <select
          className="lds-input"
          style={{ marginBottom: 8 }}
          value={handler}
          onChange={(e) => {
            setHandler(e.target.value);
            if (!e.target.value) onClearHandler?.();
          }}
        >
          <option value="">Everyone I can see</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>{m.name}</option>
          ))}
        </select>
      )}
      {error && <p className="lds-error">{error}</p>}

      <div>
        {loading && items.length === 0 ? (
          <p className="lds-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="lds-muted">
            {mode === "mine" ? "Nothing here yet." : "No leads to show."}
          </p>
        ) : (
          items.map((it) => <LeadRow key={it.leadId} item={it} onOpen={() => onOpen(it.leadId)} onCall={onCall} />)
        )}
      </div>
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
    </div>
  );
}

/* ───────────── Customers: new / existing / repeat, purchase count ───────────── */
export function CustomersTab({ ctx }) {
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("recent");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [openId, setOpenId] = useState(null);
  const [purchases, setPurchases] = useState(null);
  const [fb, setFb] = useState(null);

  const { items, data, loading, loadingMore, hasMore, loadMore, error, reload } = useInfinite(
    (page) => leadApi.get("GetCustomers", { ...ctx, type, sort, search: q || undefined, page, pageSize: PAGE }),
    [ctx.groupId, type, sort, q]
  );

  const toggleOpen = async (c) => {
    if (openId === c.customerId) return setOpenId(null);
    setOpenId(c.customerId);
    setPurchases(null);
    try {
      const r = await leadApi.get("GetCustomerPurchases", { ...ctx, customerId: c.customerId });
      setPurchases(r.purchases);
    } catch (e) {
      setPurchases([]);
      setFb({ type: "error", text: errMsg(e) });
    }
  };

  const requeue = async (customerId) => {
    setFb(null);
    try {
      const r = await leadApi.post("RequeueCustomers", { ...ctx, customerIds: [customerId] });
      setFb({ type: r.addedToPool > 0 ? "success" : "error", text: r.addedToPool > 0 ? "Added back to All leads." : "Could not re-queue (already open, or you are not allowed)." });
      reload();
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    }
  };

  const s = data?.summary;
  const chips = [
    ["all", `All${s ? ` (${s.totalCustomers})` : ""}`],
    ["new", `New${s ? ` (${s.newCustomers})` : ""}`],
    ["existing", `Existing${s ? ` (${s.existingCustomers})` : ""}`],
    ["repeat", `Repeat${s ? ` (${s.repeatCustomers})` : ""}`],
  ];

  return (
    <div>
      <SearchBox value={search} onChange={setSearch} placeholder="Search customers…" />
      <div className="lds-chips">
        {chips.map(([v, label]) => (
          <button key={v} className={`lds-chip ${type === v ? "lds-chip--active" : ""}`} onClick={() => setType(v)}>
            {label}
          </button>
        ))}
      </div>
      <select className="lds-input" style={{ marginBottom: 10 }} value={sort} onChange={(e) => setSort(e.target.value)}>
        <option value="recent">Sort: Recent</option>
        <option value="purchases">Sort: Most purchases</option>
        <option value="amount">Sort: Highest amount</option>
        <option value="name">Sort: Name</option>
      </select>
      <Feedback f={fb} />
      {error && <p className="lds-error">{error}</p>}

      {loading && items.length === 0 ? (
        <p className="lds-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="lds-muted">No customers found.</p>
      ) : (
        items.map((c) => (
          <div key={c.customerId}>
            <LeadRow
              item={c}
              onOpen={() => toggleOpen(c)}
              right={
                c.latestLeadStatus === "Closed" ? (
                  <button className="lds-btn lds-btn--ghost lds-btn--sm" onClick={() => requeue(c.customerId)}>
                    Re-queue
                  </button>
                ) : null
              }
            />
            {openId === c.customerId && (
              <div className="lds-card" style={{ marginTop: 8 }}>
                {purchases === null ? (
                  <p className="lds-muted">Loading purchases…</p>
                ) : purchases.length === 0 ? (
                  <p className="lds-muted">No purchases yet — new customer.</p>
                ) : (
                  purchases.map((p) => (
                    <div key={p.id} className="lds-row-sub" style={{ padding: "4px 0" }}>
                      {p.purchaseDate ? new Date(p.purchaseDate).toLocaleDateString("en-IN") : "No date"} · {inr(p.amount)}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ))
      )}
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
    </div>
  );
}