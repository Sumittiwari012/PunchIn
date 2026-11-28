import React, { useEffect, useState } from "react";
import { leadApi, errMsg } from "./leadsApi";
import { Feedback, LeadRow, Pager, inr, useDebounced, useFetch } from "./LeadUi";

const PAGE = 20;

/* ───────────── Add one lead to the pool ───────────── */
function AddLeadForm({ ctx, onDone, onCancel }) {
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
      const r = await leadApi.post("AddLead", {
        ...ctx,
        name: f.name.trim() || null,
        phone: f.phone.trim(),
        amount: hasPurchase ? Number(f.amount) : null,
        purchaseDate: hasPurchase && f.date ? f.date : null,
        reference: hasPurchase && f.reference.trim() ? f.reference.trim() : null,
        note: f.note.trim() || null,
      });
      onDone(r.message);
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
      if (r.addedToPool > 0) onDone("Added back to the pool.");
      else setFb({ type: "error", text: "Could not re-queue (not allowed, or the customer already has an open lead)." });
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lds-card" style={{ marginTop: 12 }}>
      <h4>Add a lead to the pool</h4>
      <p className="lds-copy">Anyone in the group can claim it. A phone number that is already in this group is not added twice.</p>
      <label className="lds-label">Mobile number</label>
      <input className="lds-input" inputMode="tel" maxLength={15} placeholder="10-digit number" value={f.phone} onChange={set("phone")} />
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
          {busy ? "Saving…" : "Add to pool"}
        </button>
        {dupId && (
          <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={requeue}>Re-queue existing</button>
        )}
        <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/* ───────────── Pool: claim, or (managers) hand leads to someone ───────────── */
export function PoolTab({ ctx, members, isManager, onOpen }) {
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState([]);
  const [assignTo, setAssignTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => setPage(1), [q]);

  const { loading, data, error, reload } = useFetch(
    () => leadApi.get("GetPool", { ...ctx, search: q || undefined, page, pageSize: PAGE }),
    [ctx.groupId, q, page]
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
      <div className="lds-top" style={{ marginBottom: 0 }}>
        <input className="lds-input" style={{ flex: 1 }} placeholder="Search name or number…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="lds-btn lds-btn--ghost" onClick={() => setAdding((v) => !v)}>Add lead</button>
      </div>
      {adding && (
        <AddLeadForm
          ctx={ctx}
          onCancel={() => setAdding(false)}
          onDone={(message) => {
            setAdding(false);
            setFb({ type: "success", text: message });
            reload();
          }}
        />
      )}
      <Feedback f={fb} />
      {error && <p className="lds-error">{error}</p>}

      {isManager && selected.length > 0 && (
        <div className="lds-card" style={{ marginTop: 12 }}>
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

      <div style={{ marginTop: 12 }}>
        {loading && !data ? (
          <p className="lds-muted">Loading pool…</p>
        ) : items.length === 0 ? (
          <p className="lds-muted">The pool is empty.</p>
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

/* ───────────── My leads / Team leads ───────────── */
export function LeadsTab({ ctx, mode, members, onOpen, onCall, presetHandler, onClearHandler }) {
  const [status, setStatus] = useState("InProgress");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [page, setPage] = useState(1);
  const [handler, setHandler] = useState(presetHandler ? String(presetHandler) : "");

  useEffect(() => setPage(1), [q, status, handler]);
  useEffect(() => {
    if (presetHandler) setHandler(String(presetHandler));
  }, [presetHandler]);

  const path = mode === "mine" ? "GetMyLeads" : "GetTeamLeads";
  const { loading, data, error } = useFetch(
    () =>
      leadApi.get(path, {
        ...ctx,
        status,
        search: q || undefined,
        handlerUserId: mode === "team" && handler ? Number(handler) : undefined,
        page,
        pageSize: PAGE,
      }),
    [ctx.groupId, path, status, q, page, handler]
  );
  const items = data?.items || [];

  return (
    <div>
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
      <input className="lds-input" placeholder="Search name or number…" value={search} onChange={(e) => setSearch(e.target.value)} />
      {error && <p className="lds-error">{error}</p>}

      <div style={{ marginTop: 12 }}>
        {loading && !data ? (
          <p className="lds-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="lds-muted">{mode === "mine" ? "Nothing here yet. Claim a lead from the Pool." : "No leads to show."}</p>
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
      setFb({ type: r.addedToPool > 0 ? "success" : "error", text: r.addedToPool > 0 ? "Added back to the pool." : "Could not re-queue (already open, or you are not allowed)." });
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
      <div className="lds-chips">
        {chips.map(([v, label]) => (
          <button key={v} className={`lds-chip ${type === v ? "lds-chip--active" : ""}`} onClick={() => setType(v)}>
            {label}
          </button>
        ))}
      </div>
      <div className="lds-top">
        <input className="lds-input" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="lds-input" style={{ maxWidth: 130 }} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Recent</option>
          <option value="purchases">Most purchases</option>
          <option value="amount">Highest amount</option>
          <option value="name">Name</option>
        </select>
      </div>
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
              <div className="lds-card" style={{ marginTop: -4 }}>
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
