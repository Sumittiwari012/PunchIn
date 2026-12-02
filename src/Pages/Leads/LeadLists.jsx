import React, { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { leadApi, errMsg } from "./leadsApi";
import { Feedback, LeadRow, LoadMore, SearchBox, TaskBar, TaskFilter, inr, taskParams, useDebounced, useFetch, useInfinite, useReturnFromCall, useTasks } from "./LeadUi";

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
export function PoolTab({ ctx, members, isManager, onOpen, onlyTasks = false, taskId = "" }) {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [selected, setSelected] = useState([]);
  const [assignTo, setAssignTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);

  const { items, loading, loadingMore, hasMore, loadMore, error, reload } = useInfinite(
    (page) => leadApi.get("GetPool", { ...ctx, search: q || undefined, ...taskParams(taskId), hasTask: onlyTasks, page, pageSize: PAGE }),
    [ctx.groupId, q, taskId, onlyTasks]
  );

  const claim = async (leadId) => {
    setFb(null);
    try {
      await leadApi.post("ClaimLead", { ...ctx, leadId });
      setFb({ type: "success", text: "Lead is now yours. Find it under My leads." });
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
          <p className="lds-muted">{onlyTasks ? "No task leads waiting. Tap + to upload leads under a task." : "No leads here yet. Tap + to add one."}</p>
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
   A task is a seasonal campaign with hundreds or thousands of leads. Nobody owns those leads up front.
   A handler TAKES the task, then works through it at their own pace:
     To contact  → call / WhatsApp, then either
        · CLAIM the ones that are ready to do business (they move to My leads, tagged with the task), or
        · mark them CONTACTED (not interested / no response / wrong number / other) — they stay in the task, off the to-do list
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

function TaskCard({ name, total, pending, contacted, claimed, complete, taken, percent, extra, onClick }) {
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
        {taken && <span className="lds-badge lds-badge--teal">Taken</span>}
        {extra}
      </div>
    </div>
  );
}

/* One task opened: stats, take / leave, and the working list. Used by both Task leads and My task. */
function TaskWork({ ctx, task, members, isManager, onOpen, onBack, backLabel, onChanged }) {
  const stats = useFetch(() => leadApi.get("GetTasks", ctx), [ctx.groupId]);
  const s = (stats.data || []).find((t) => t.taskId === Number(task.id));
  const taken = !!s?.takenByMe;

  const [view, setView] = useState("pending"); // pending | contacted | inprogress | closed
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [selected, setSelected] = useState([]);
  const [panel, setPanel] = useState(false); // "mark contacted" form
  const [outcome, setOutcome] = useState("NotInterested");
  const [note, setNote] = useState("");
  const [giveTo, setGiveTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const [callItem, setCallItem] = useState(null);

  const isTaskView = view === "pending" || view === "contacted";
  const { items, loading, loadingMore, hasMore, loadMore, error, reload } = useInfinite(
    (page) => {
      const p = { ...ctx, taskId: Number(task.id), search: q || undefined, page, pageSize: PAGE };
      return isTaskView
        ? leadApi.get(TASK_API.list, { ...p, state: view })
        : leadApi.get("GetMyLeads", { ...p, status: view === "inprogress" ? "InProgress" : "Closed" });
    },
    [ctx.groupId, task.id, view, q]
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
      const r = await leadApi.post(path, { ...ctx, taskId: Number(task.id), ...body });
      setFb({ type: "success", text: r.message || okText });
      setSelected([]);
      setPanel(false);
      setNote("");
      setCallItem(null);
      reload();
      stats.reload();
      onChanged?.();
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const claim = (ids) => run(TASK_API.claim, { leadIds: ids }, "Claimed. Find them under My leads.");
  const markContacted = (ids, o = outcome, n = note) => run(TASK_API.mark, { leadIds: ids, outcome: o, note: n.trim() || null }, "Marked as contacted.");
  const reset = (ids) => run(TASK_API.reset, { leadIds: ids }, "Moved back to To contact.");
  const take = () => run("TakeTask", {}, "Task taken.");
  const give = async () => {
    await run("TakeTask", { forUserId: Number(giveTo) }, "Task given.");
    setGiveTo("");
  };
  const leave = () => {
    if (window.confirm("Leave this task? Leads you already claimed stay with you.")) run("LeaveTask", {}, "Task released.");
  };

  const chips = [
    ["pending", `To contact${s ? ` (${s.pending})` : ""}`],
    ["contacted", `Contacted${s ? ` (${s.contacted})` : ""}`],
    ["inprogress", "My in progress"],
    ["closed", "My closed"],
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
            {s.isComplete ? (
              <p className="lds-success" style={{ margin: "0 0 8px" }}>Every lead in this task has been contacted or claimed.</p>
            ) : (
              <p className="lds-copy" style={{ marginBottom: 8 }}>
                Pick the leads you want to contact. Claim the ones ready to do business; mark the rest as contacted so they leave your to-do list.
              </p>
            )}
            <div className="lds-row-sub">{s.handlerCount} {s.handlerCount === 1 ? "person has" : "people have"} taken this task</div>
            <div className="lds-actions">
              {taken ? (
                <button className="lds-btn lds-btn--ghost lds-btn--sm" disabled={busy} onClick={leave}>Leave task</button>
              ) : (
                <button className="lds-btn lds-btn--primary" disabled={busy} onClick={take}>Take this task</button>
              )}
            </div>
            {isManager && members?.length > 0 && (
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <select className="lds-input" value={giveTo} onChange={(e) => setGiveTo(e.target.value)}>
                  <option value="">Give this task to…</option>
                  {members.filter((m) => m.userId !== ctx.userId).map((m) => (
                    <option key={m.userId} value={m.userId}>{m.name}</option>
                  ))}
                </select>
                <button className="lds-btn lds-btn--ghost" disabled={!giveTo || busy} onClick={give}>Give</button>
              </div>
            )}
          </>
        ) : (
          <p className="lds-muted">Loading…</p>
        )}
      </div>

      <Feedback f={fb} />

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
      {error && <p className="lds-error">{error}</p>}

      {isTaskView && !taken && s && (
        <p className="lds-copy">Take this task to start working its leads. You can still browse them.</p>
      )}

      {isTaskView && taken && items.length > 0 && (
        <div className="lds-top" style={{ alignItems: "center", marginBottom: 8 }}>
          <label className="lds-toggle" style={{ margin: 0, flex: 1 }}>
            <input type="checkbox" checked={allSelected} onChange={toggleAll} />
            {selected.length > 0 ? `${selected.length} selected` : "Select all loaded"}
          </label>
        </div>
      )}

      {isTaskView && taken && selected.length > 0 && (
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
            ? s?.total ? "Nothing left to contact in this task." : "No leads in this task yet."
            : view === "contacted"
            ? "No contacted leads yet."
            : "Nothing here yet. Leads you claim from this task show up here and in My leads."}
        </p>
      ) : (
        items.map((it) => (
          <LeadRow
            key={it.leadId}
            item={it}
            onOpen={() => onOpen(it.leadId)}
            onCall={isTaskView && taken ? onCall : undefined}
            check={isTaskView && taken ? { checked: selected.includes(it.leadId), onChange: () => toggle(it.leadId) } : null}
            right={
              isTaskView && taken ? (
                <button className="lds-btn lds-btn--primary lds-btn--sm" disabled={busy} onClick={() => claim([it.leadId])}>Claim</button>
              ) : null
            }
          />
        ))
      )}
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
    </div>
  );
}

/* Task leads: every task in the group with its progress. Take one, or open it to browse / work it. */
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
      <p className="lds-copy">Seasonal campaigns. Open a task to see its leads; take it to start contacting and claiming.</p>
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
            extra={<span className="lds-badge lds-badge--muted">{t.handlerCount} on it</span>}
            onClick={() => onSelect({ id: String(t.taskId), name: t.name })}
          />
        ))
      )}
    </div>
  );
}

/* My task: the tasks I have taken, with my own progress. Tap one to keep working it. */
export function MyTaskTab({ ctx, members, isManager, onOpen, selected, onSelect, onChanged }) {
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
      <p className="lds-copy">Tasks you have taken. Leads you claim move to My leads and keep their task tag.</p>
      {error && <p className="lds-error">{error}</p>}
      {loading && !data ? (
        <p className="lds-muted">Loading…</p>
      ) : tasks.length === 0 ? (
        <p className="lds-muted">You have not taken a task yet. Open Task leads and take one.</p>
      ) : (
        tasks.map((t) => (
          <TaskCard
            key={t.taskId}
            {...t}
            percent={t.percentDone}
            complete={t.isComplete}
            taken
            extra={<span className="lds-badge lds-badge--muted">I contacted {t.myContacted} · I claimed {t.myClaimed}</span>}
            onClick={() => onSelect({ id: String(t.taskId), name: t.name })}
          />
        ))
      )}
    </div>
  );
}


/* ───────────── My leads / Team leads ─────────────
   mine = every lead I claimed (task leads keep their task tag), team = my team's leads */
export function LeadsTab({ ctx, mode, members, onOpen, onCall, presetHandler, onClearHandler }) {
  const [status, setStatus] = useState("InProgress");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [handler, setHandler] = useState(presetHandler ? String(presetHandler) : "");
  const tasks = useTasks(ctx);
  const [taskF, setTaskF] = useState("");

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
      <TaskFilter tasks={tasks} value={taskF} onChange={setTaskF} allowAny allowNone />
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
            {mode === "mine" ? "Nothing here yet. Claim a lead from All leads or Task leads." : "No leads to show."}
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