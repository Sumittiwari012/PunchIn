import React, { useEffect, useState } from "react";
import { leadApi, errMsg } from "./leadsApi";
import { Feedback, LeadRow, Pager, SearchBox, TaskFilter, TaskSelect, inr, taskParams, useDebounced, useFetch, useTasks } from "./LeadUi";

const PAGE = 20;

/* ───────────── Add one lead (opened from the floating + button) ───────────── */
export function AddLeadForm({ ctx, onDone, onCancel }) {
  const [f, setF] = useState({ name: "", phone: "", amount: "", date: "", reference: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const [dupId, setDupId] = useState(null); // existing closed customer that can be re-queued
  const tasks = useTasks(ctx);
  const [taskId, setTaskId] = useState("");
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
        taskId: taskId ? Number(taskId) : null,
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
      const r = await leadApi.post("RequeueCustomers", { ...ctx, customerIds: [dupId], taskId: taskId ? Number(taskId) : undefined });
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
      <TaskSelect tasks={tasks} value={taskId} onChange={setTaskId} />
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
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [assignTo, setAssignTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const tasks = useTasks(ctx);
  const [taskF, setTaskF] = useState("");

  useEffect(() => setPage(1), [q, taskF]);

  const { loading, data, error, reload } = useFetch(
    () => leadApi.get("GetPool", { ...ctx, search: q || undefined, ...taskParams(taskF), page, pageSize: PAGE }),
    [ctx.groupId, q, page, taskF]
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
  const items = data?.items || [];

  return (
    <div>
      <SearchBox value={search} onChange={setSearch} />
      <TaskFilter tasks={tasks} value={taskF} onChange={setTaskF} allowAny />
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
        {loading && !data ? (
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
      <Pager page={page} pageSize={PAGE} total={data?.total} onPage={setPage} />
    </div>
  );
}

/* ───────────── My leads / Task leads / Team leads ─────────────
   mine = leads I claimed that have NO task, task = leads I claimed that carry a task, team = my team's leads */
export function LeadsTab({ ctx, mode, members, onOpen, onCall, presetHandler, onClearHandler }) {
  const [status, setStatus] = useState("InProgress");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [page, setPage] = useState(1);
  const [handler, setHandler] = useState(presetHandler ? String(presetHandler) : "");
  const tasks = useTasks(ctx);
  const [taskF, setTaskF] = useState("");

  useEffect(() => setPage(1), [q, status, handler, taskF]);
  useEffect(() => {
    if (presetHandler) setHandler(String(presetHandler));
  }, [presetHandler]);

  const path = mode === "team" ? "GetTeamLeads" : "GetMyLeads";
  // My leads keeps the regular (untagged) leads, Task leads keeps the tagged ones
  const taskScope = mode === "mine" ? { hasTask: false } : mode === "task" ? { hasTask: true } : {};
  const { loading, data, error } = useFetch(
    () =>
      leadApi.get(path, {
        ...ctx,
        status,
        search: q || undefined,
        handlerUserId: mode === "team" && handler ? Number(handler) : undefined,
        ...taskParams(taskF),
        ...taskScope,
        page,
        pageSize: PAGE,
      }),
    [ctx.groupId, mode, path, status, q, page, handler, taskF]
  );
  const items = data?.items || [];

  return (
    <div>
      <SearchBox value={search} onChange={setSearch} />
      {mode !== "mine" && (
        <TaskFilter tasks={tasks} value={taskF} onChange={setTaskF} allowAny={mode === "team"} allowNone={mode === "team"} />
      )}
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
        {loading && !data ? (
          <p className="lds-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="lds-muted">
            {mode === "mine"
              ? "Nothing here yet. Claim a lead from All leads."
              : mode === "task"
                ? "No task leads yet. Claim a lead that has a task from All leads."
                : "No leads to show."}
          </p>
        ) : (
          items.map((it) => <LeadRow key={it.leadId} item={it} onOpen={() => onOpen(it.leadId)} onCall={onCall} />)
        )}
      </div>
      <Pager page={page} pageSize={PAGE} total={data?.total} onPage={setPage} />
    </div>
  );
}

/* ───────────── Customers: new / existing / repeat, purchase count ───────────── */
export function CustomersTab({ ctx }) {
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("recent");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const [purchases, setPurchases] = useState(null);
  const [fb, setFb] = useState(null);

  useEffect(() => setPage(1), [q, type, sort]);

  const { loading, data, error, reload } = useFetch(
    () => leadApi.get("GetCustomers", { ...ctx, type, sort, search: q || undefined, page, pageSize: PAGE }),
    [ctx.groupId, type, sort, q, page]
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
  const items = data?.items || [];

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

      {loading && !data ? (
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
      <Pager page={page} pageSize={PAGE} total={data?.total} onPage={setPage} />
    </div>
  );
}
