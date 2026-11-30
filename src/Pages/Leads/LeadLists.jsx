import React, { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { leadApi, errMsg } from "./leadsApi";
import { Feedback, LeadRow, LoadMore, SearchBox, TaskFilter, inr, taskParams, useDebounced, useFetch, useInfinite, useTasks } from "./LeadUi";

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

/* ───────────── Task leads: "All tasks" and each task listed one under the other.
   Tap one to load its leads; the back button returns to this list. ───────────── */
export function TaskLeadsTab({ ctx, members, isManager, onOpen, selected, onSelect }) {
  const tasks = useTasks(ctx);

  if (selected) {
    return (
      <div>
        <button className="lds-btn lds-btn--ghost lds-btn--sm" style={{ marginBottom: 10 }} onClick={() => onSelect(null)}>
          <ArrowLeft size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          Task leads
        </button>
        <h4 style={{ margin: "0 0 10px" }}>{selected.name}</h4>
        <PoolTab ctx={ctx} members={members} isManager={isManager} onOpen={onOpen} onlyTasks taskId={selected.id} />
      </div>
    );
  }

  const rows = [{ id: "", name: "All tasks" }, ...tasks.map((t) => ({ id: String(t.taskId), name: t.name }))];
  return (
    <div>
      {tasks.length === 0 && <p className="lds-muted">No tasks yet. Tap + to create a task and upload its leads.</p>}
      {rows.map((r) => (
        <div key={r.id || "all"} className="lds-row lds-row--click" onClick={() => onSelect(r)}>
          <div className="lds-row-main">
            <div className="lds-row-name">{r.name}</div>
          </div>
          <ChevronRight size={18} />
        </div>
      ))}
    </div>
  );
}

/* ───────────── My tasks: the tasks I have completed ─────────────
   A task counts for me when I closed at least one of its leads. Tap a task to see those leads. */
export function MyTasksTab({ ctx, onOpen, selected, onSelect }) {
  const { loading, data, error } = useFetch(async () => {
    const tasks = await leadApi.get("GetTasks", ctx);
    const rows = await Promise.all(
      tasks.map((t) =>
        leadApi
          .get("GetMyLeads", { ...ctx, status: "Closed", taskId: t.taskId, page: 1, pageSize: 1 })
          .then((r) => ({ id: String(t.taskId), name: t.name, done: r.total || 0 }))
          .catch(() => ({ id: String(t.taskId), name: t.name, done: 0 }))
      )
    );
    return rows.filter((r) => r.done > 0).sort((a, b) => b.done - a.done || a.name.localeCompare(b.name));
  }, [ctx.groupId]);

  if (selected) return <MyTaskLeads ctx={ctx} task={selected} onOpen={onOpen} onBack={() => onSelect(null)} />;

  const total = (data || []).reduce((n, r) => n + r.done, 0);
  return (
    <div>
      {error && <p className="lds-error">{error}</p>}
      {loading && !data ? (
        <p className="lds-muted">Loading…</p>
      ) : (data || []).length === 0 ? (
        <p className="lds-muted">No completed tasks yet. Close a task lead and it will show up here.</p>
      ) : (
        <>
          <p className="lds-copy">
            {data.length} task{data.length === 1 ? "" : "s"} · {total} lead{total === 1 ? "" : "s"} closed by you
          </p>
          {data.map((r) => (
            <div key={r.id} className="lds-row lds-row--click" onClick={() => onSelect({ id: r.id, name: r.name })}>
              <div className="lds-row-main">
                <div className="lds-row-name">{r.name}</div>
                <div className="lds-row-sub">{r.done} completed</div>
              </div>
              <ChevronRight size={18} />
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// The leads I closed under one task (opened from My tasks)
function MyTaskLeads({ ctx, task, onOpen, onBack }) {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const { items, loading, loadingMore, hasMore, loadMore, error } = useInfinite(
    (page) => leadApi.get("GetMyLeads", { ...ctx, status: "Closed", taskId: Number(task.id), search: q || undefined, page, pageSize: PAGE }),
    [ctx.groupId, task.id, q]
  );
  return (
    <div>
      <button className="lds-btn lds-btn--ghost lds-btn--sm" style={{ marginBottom: 10 }} onClick={onBack}>
        <ArrowLeft size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
        My tasks
      </button>
      <h4 style={{ margin: "0 0 10px" }}>{task.name}</h4>
      <SearchBox value={search} onChange={setSearch} />
      {error && <p className="lds-error">{error}</p>}
      {loading && items.length === 0 ? (
        <p className="lds-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="lds-muted">No completed leads found.</p>
      ) : (
        items.map((it) => <LeadRow key={it.leadId} item={it} onOpen={() => onOpen(it.leadId)} />)
      )}
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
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