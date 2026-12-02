import React, { useEffect, useState } from "react";
import { leadApi, errMsg } from "./leadsApi";
import { CallButtons, Feedback, Sheet, TaskSelect, fmtDateTime, inr, useFetch, useReturnFromCall, useTasks } from "./LeadUi";

const OUTCOMES = ["Confirm", "NotInterested", "NoResponse", "WrongNumber", "Other"];
const CALL_RESULTS = [
  "Spoke, interested",
  "Spoke, call back later",
  "Spoke, not interested",
  "No answer",
  "Busy or switched off",
  "Wrong number",
];

export default function LeadDetail({ ctx, leadId, members, onClose, onChanged, askCallResult }) {
  const { loading, data, error, reload } = useFetch(
    () => leadApi.get("GetLeadDetail", { ...ctx, leadId }),
    [leadId]
  );
  const [mode, setMode] = useState(null); // note | transfer | release | close | reopen
  const [text, setText] = useState("");
  const [toUser, setToUser] = useState("");
  const [outcome, setOutcome] = useState("Confirm");
  const [billAmount, setBillAmount] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [callResult, setCallResult] = useState(CALL_RESULTS[0]);
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const tasks = useTasks(ctx);
  const [taskSel, setTaskSel] = useState("");

  // opened straight from a Call button on a list row: ask how the call went
  useEffect(() => {
    if (askCallResult && data?.status === "InProgress") setMode("call");
  }, [askCallResult, data?.status]);

  // Call tapped inside this sheet: when the user returns, ask how it went
  const startCall = useReturnFromCall(() => {
    if (data?.status === "InProgress" && !mode) setMode("call");
  });

  const cancel = () => {
    setMode(null);
    setText("");
    setToUser("");
    setBillAmount("");
    setBillNumber("");
  };

  const run = async (path, body) => {
    setBusy(true);
    setFb(null);
    try {
      const r = await leadApi.post(path, { ...ctx, leadId, ...body });
      setFb({ type: "success", text: r.message });
      cancel();
      reload();
      onChanged?.();
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const saveTask = async () => {
    setBusy(true);
    setFb(null);
    try {
      const r = await leadApi.post("SetLeadTask", { ...ctx, leadIds: [leadId], taskId: taskSel ? Number(taskSel) : null });
      if (r.changed > 0) {
        setFb({ type: "success", text: taskSel ? "Task updated." : "Task removed." });
        cancel();
        reload();
        onChanged?.();
      } else if (r.skippedNotAllowed > 0) {
        setFb({ type: "error", text: "You are not allowed to change the task of this lead." });
      } else {
        setFb({ type: "success", text: "Nothing to change." });
      }
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const openTask = () => {
    setTaskSel(data?.taskId ? String(data.taskId) : "");
    setMode("task");
  };

  const submit = () => {
    const note = text.trim();
    if (mode === "task") return saveTask();
    if (mode === "note") return run("AddNote", { note });
    if (mode === "call") return run("AddNote", { note: note ? `Call: ${callResult}. ${note}` : `Call: ${callResult}` });
    if (mode === "transfer") return run("TransferLead", { toUserId: Number(toUser), note });
    if (mode === "release") return run("ReleaseToPool", { note });
    if (mode === "close") {
      const confirmed = outcome === "Confirm";
      return run("CloseLead", {
        outcome,
        note: note || null,
        billAmount: confirmed ? Number(billAmount) : null,
        billNumber: confirmed ? billNumber.trim() : null,
      });
    }
    if (mode === "reopen") return run("ReopenLead", { note });
  };

  const needsNote = mode !== "close" && mode !== "call" && mode !== "task" && mode !== "reopen";
  const billOk = mode !== "close" || outcome !== "Confirm" || (Number(billAmount) > 0 && billNumber.trim());
  const canSubmit = !busy && (!needsNote || text.trim()) && (mode !== "transfer" || toUser) && billOk;

  // a lead of a task is claimed through its task (the person it was given to); a pool lead through the pool
  const claim = () => (data?.taskId ? run("ClaimTaskLeads", { taskId: data.taskId, leadIds: [leadId] }) : run("ClaimLead", {}));
  const labels = { call: "Save call note", note: "Add note", transfer: "Hand over", release: "Back to All leads", close: "Close lead", reopen: "Restart conversation", task: "Save task" };
  const placeholders = {
    call: "Anything to remember? (optional)",
    note: "What happened on this lead?",
    transfer: "Handover note — where did you stop? (required)",
    release: "Why is it going back to All leads? (required)",
    close: "Closing note (optional)",
    reopen: "Anything to remember? (optional)",
  };

  return (
    <Sheet title={data?.customer?.name || "Lead"} onClose={onClose}>
      {loading && !data && <p className="lds-muted">Loading…</p>}
      {error && <p className="lds-error">{error}</p>}

      {data && (
        <>
          <div className="lds-card">
            <div className="lds-row-name">{data.customer.name}</div>
            <div className="lds-row-sub">{data.customer.phone}</div>
            <div className="lds-badges">
              {data.customer.isNew && <span className="lds-badge lds-badge--teal">New customer</span>}
              <span className="lds-badge">{data.status === "InProgress" ? "In progress" : data.status === "Pool" ? "All leads" : data.status}</span>
              {data.outcome && <span className="lds-badge">{data.outcome}</span>}
              {data.handler && <span className="lds-badge lds-badge--muted">Handler: {data.handler}</span>}
              {data.task && <span className="lds-badge lds-badge--task">{data.task}</span>}
            </div>
            <div className="lds-row-sub" style={{ marginTop: 8 }}>
              {data.customer.purchaseCount} purchase(s) · {inr(data.customer.totalAmount)}
            </div>
            {data.purchases.slice(0, 5).map((p) => (
              <div key={p.id} className="lds-row-sub">
                {p.purchaseDate ? new Date(p.purchaseDate).toLocaleDateString("en-IN") : "No date"} · {inr(p.amount)}
                {p.reference ? ` · ${p.reference}` : ""}
              </div>
            ))}
            {data.purchases.length > 5 && <div className="lds-row-sub">+ {data.purchases.length - 5} more</div>}

            <div style={{ marginTop: 10 }}>
              <CallButtons phone={data.customer.phone} size="md" onCall={startCall} />
            </div>
          </div>

          <Feedback f={fb} />

          {!mode && data.status === "Pool" && (
            <>
              <button className="lds-btn lds-btn--primary lds-btn--full" disabled={busy} onClick={claim}>
                Claim this lead
              </button>
              {data.task && (
                <button className="lds-btn lds-btn--ghost lds-btn--full" disabled={busy} onClick={openTask}>
                  Change task
                </button>
              )}
            </>
          )}
          {!mode && data.status === "InProgress" && (
            <div className="lds-actions">
              <button className="lds-btn lds-btn--primary" onClick={() => setMode("note")}>Add note</button>
              <button className="lds-btn lds-btn--ghost" onClick={() => setMode("call")}>Log call</button>
              <button className="lds-btn lds-btn--ghost" onClick={() => setMode("transfer")}>Hand over</button>
              <button className="lds-btn lds-btn--ghost" onClick={() => setMode("release")}>Back to All leads</button>
              <button className="lds-btn lds-btn--ghost" onClick={openTask}>{data.task ? "Change task" : "Set task"}</button>
              <button className="lds-btn lds-btn--danger" onClick={() => setMode("close")}>Close</button>
            </div>
          )}
          {!mode && data.status === "Closed" && (
            <div className="lds-actions">
              <button className="lds-btn lds-btn--primary" onClick={() => setMode("reopen")}>Restart conversation</button>
              <button className="lds-btn lds-btn--ghost" onClick={() => setMode("transfer")}>Hand over</button>
              <button className="lds-btn lds-btn--ghost" onClick={() => setMode("release")}>Back to All leads</button>
            </div>
          )}

          {mode && (
            <div className="lds-card">
              <h4>{labels[mode]}</h4>
              {mode === "call" && (
                <>
                  <label className="lds-label">How did the call go?</label>
                  <select className="lds-input" value={callResult} onChange={(e) => setCallResult(e.target.value)}>
                    {CALL_RESULTS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </>
              )}
              {mode === "task" && <TaskSelect tasks={tasks} value={taskSel} onChange={setTaskSel} />}
              {mode === "transfer" && (
                <>
                  <label className="lds-label">Hand over to</label>
                  <select className="lds-input" value={toUser} onChange={(e) => setToUser(e.target.value)}>
                    <option value="">Choose a member</option>
                    {members.filter((m) => m.userId !== data.handlerUserId).map((m) => (
                      <option key={m.userId} value={m.userId}>{m.name}</option>
                    ))}
                  </select>
                </>
              )}
              {mode === "close" && (
                <>
                  <label className="lds-label">Outcome</label>
                  <select className="lds-input" value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                    {OUTCOMES.map((o) => (
                      <option key={o} value={o}>{o.replace(/([A-Z])/g, " $1").trim()}</option>
                    ))}
                  </select>
                  {outcome === "Confirm" && (
                    <>
                      <label className="lds-label">Billing amount (required)</label>
                      <input className="lds-input" type="number" min="0" inputMode="decimal" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} />
                      <label className="lds-label">Bill number (required)</label>
                      <input className="lds-input" maxLength={100} value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
                    </>
                  )}
                </>
              )}
              {mode !== "task" && (
                <>
                  <label className="lds-label">Note</label>
                  <textarea className="lds-input" maxLength={1000} placeholder={placeholders[mode]} value={text} onChange={(e) => setText(e.target.value)} />
                </>
              )}
              <div className="lds-actions">
                <button className="lds-btn lds-btn--primary" disabled={!canSubmit} onClick={submit}>
                  {busy ? "Saving…" : labels[mode]}
                </button>
                <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={cancel}>Cancel</button>
              </div>
            </div>
          )}

          {data.closures?.length > 0 && (
            <div className="lds-card">
              <h4>Conversations</h4>
              <p className="lds-copy">Every time this lead was closed. Restarting never erases an earlier round.</p>
              <div className="lds-timeline">
                {data.closures.map((c) => (
                  <div key={c.id} className="lds-tl-item">
                    <div className="lds-tl-meta">Round {c.round} · {c.outcome.replace(/([A-Z])/g, " $1").trim()} · {c.by} · {fmtDateTime(c.at)}</div>
                    {c.billNumber ? `Bill ${c.billNumber} · ${inr(c.billAmount)}` : null}
                    {c.note ? <div>{c.note}</div> : null}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="lds-card">
            <h4>Notes</h4>
            <p className="lds-copy">Everything written on this customer, including earlier rounds.</p>
            {data.notes.length === 0 ? (
              <p className="lds-muted">No notes yet.</p>
            ) : (
              <div className="lds-timeline">
                {data.notes.map((n) => (
                  <div key={n.id} className="lds-tl-item">
                    <div className="lds-tl-meta">{n.by} · {n.kind} · {fmtDateTime(n.at)}</div>
                    {n.note}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lds-card">
            <h4>Who handled it</h4>
            {data.history.length === 0 ? (
              <p className="lds-muted">Nobody yet.</p>
            ) : (
              <div className="lds-timeline">
                {data.history.map((h, i) => (
                  <div key={i} className="lds-tl-item">
                    <div className="lds-tl-meta">{fmtDateTime(h.at)} · {h.type}</div>
                    {h.from ? `${h.from} → ` : ""}{h.to || "Pool"} <span className="lds-tl-meta">(by {h.by})</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}
