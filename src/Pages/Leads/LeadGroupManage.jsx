import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Upload } from "lucide-react";
import { groupApi, leadApi, errMsg, USER_API } from "./leadsApi";
import { Feedback, TaskSelect, fmtDateTime, useFetch, useTasks } from "./LeadUi";

// Everyone in the company (same endpoint EmployeesSection uses)
function useCompanyEmployees(companyId) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let off = false;
    axios
      .get(`${USER_API}/GetAllUsers`, { params: { companyId } })
      .then((r) => !off && setList((r.data || []).map((e) => ({ id: e.id ?? e.Id, name: e.userName ?? e.UserName, mobile: e.mobileNumber ?? e.MobileNumber }))))
      .catch(() => !off && setList([]))
      .finally(() => !off && setLoading(false));
    return () => {
      off = true;
    };
  }, [companyId]);
  return { list, loading };
}

export function MemberPicker({ employees, loading, selected, onChange }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? employees.filter((e) => e.name?.toLowerCase().includes(s) || e.mobile?.includes(s)) : employees;
  }, [employees, q]);
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  if (loading) return <p className="lds-muted">Loading employees…</p>;
  if (!employees.length) return <p className="lds-muted">No one to add.</p>;
  return (
    <>
      <input className="lds-input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="lds-picker">
        {filtered.map((e) => (
          <label key={e.id}>
            <input type="checkbox" checked={selected.includes(e.id)} onChange={() => toggle(e.id)} />
            <span>{e.name}</span>
            {e.mobile && <span className="lds-row-sub" style={{ marginLeft: "auto" }}>{e.mobile}</span>}
          </label>
        ))}
      </div>
      {selected.length > 0 && <p className="lds-copy" style={{ marginTop: 6 }}>{selected.length} selected</p>}
    </>
  );
}

/* ───────────── Create a group ───────────── */
export function CreateGroupForm({ user, onDone, onCancel }) {
  const { list, loading } = useCompanyEmployees(user.companyId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [shareAllLeads, setShareAll] = useState(true);
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);

  const others = list.filter((e) => e.id !== user.userId);

  const submit = async () => {
    setBusy(true);
    setFb(null);
    try {
      const r = await groupApi.post("CreateGroup", {
        companyId: user.companyId,
        userId: user.userId,
        name: name.trim(),
        description: description.trim() || null,
        shareAllLeads,
        memberUserIds: members,
      });
      onDone(r.groupId);
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lds-card">
      <h4>New group</h4>
      <p className="lds-copy">
        A group has its own pool, customers and uploads. Only the people you add can see it. You become its manager.
      </p>
      <label className="lds-label">Group name</label>
      <input className="lds-input" maxLength={100} placeholder="e.g. Kolkata sales" value={name} onChange={(e) => setName(e.target.value)} />
      <label className="lds-label">Description (optional)</label>
      <input className="lds-input" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      <label className="lds-toggle">
        <input type="checkbox" checked={shareAllLeads} onChange={(e) => setShareAll(e.target.checked)} />
        Members can see each other’s leads (only the handler and managers can act on them)
      </label>
      <label className="lds-label">Members</label>
      <MemberPicker employees={others} loading={loading} selected={members} onChange={setMembers} />
      <Feedback f={fb} />
      <div className="lds-actions">
        <button className="lds-btn lds-btn--primary" disabled={!name.trim() || busy} onClick={submit}>
          {busy ? "Creating…" : "Create group"}
        </button>
        {onCancel && (
          <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={onCancel}>Cancel</button>
        )}
      </div>
    </div>
  );
}

/* ───────────── Create a task (Task leads → "Create task" button) ───────────── */
export function CreateTaskForm({ ctx, isManager, onDone, onCancel }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);

  if (!isManager) {
    return (
      <div>
        <p className="lds-copy">Only group managers can create tasks.</p>
        <button className="lds-btn lds-btn--ghost lds-btn--full" onClick={onCancel}>Close</button>
      </div>
    );
  }

  const submit = async () => {
    const taskName = name.trim();
    setBusy(true);
    setFb(null);
    try {
      await leadApi.post("CreateTask", { ...ctx, taskName });
      onDone(taskName);
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="lds-copy">
        A task is a label such as "Chaitra sale". After creating it you can upload leads under it.
      </p>
      <label className="lds-label">Task name</label>
      <input
        className="lds-input"
        maxLength={100}
        placeholder='e.g. "Chaitra sale"'
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
      />
      <Feedback f={fb} />
      <div className="lds-actions">
        <button className="lds-btn lds-btn--primary" disabled={!name.trim() || busy} onClick={submit}>
          {busy ? "Creating…" : "Create task"}
        </button>
        <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/* ───────────── Bulk upload for Task leads (task is mandatory) ─────────────
   initialTaskName: pre-select the task that was just created. */
export function BulkUploadForm({ ctx, isManager, initialTaskName, onDone, onCancel }) {
  const [taskTick, setTaskTick] = useState(0);
  const tasks = useTasks(ctx, taskTick);
  const [taskId, setTaskId] = useState("");
  const [newTask, setNewTask] = useState("");
  const [pendingName, setPendingName] = useState(initialTaskName || null); // select this task once it is in the list
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState(null);
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    if (!pendingName) return;
    const t = tasks.find((x) => x.name === pendingName);
    if (t) {
      setTaskId(String(t.taskId));
      setPendingName(null);
    }
  }, [tasks, pendingName]);

  if (!isManager) {
    return (
      <div>
        <p className="lds-copy">Only group managers can upload leads in bulk.</p>
        <button className="lds-btn lds-btn--ghost lds-btn--full" onClick={onCancel}>Close</button>
      </div>
    );
  }

  const createTask = async () => {
    const name = newTask.trim();
    setBusy(true);
    setFb(null);
    try {
      await leadApi.post("CreateTask", { ...ctx, taskName: name });
      setNewTask("");
      setPendingName(name);
      setTaskTick((t) => t + 1);
      setFb({ type: "success", text: "Task created." });
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setFb(null);
    setErrors([]);
    try {
      const r = await leadApi.upload({ ...ctx, file, taskId });
      onDone(r.message || "Leads uploaded.");
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      setErrors(e.response?.data?.errors || []);
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="lds-copy">
        .xlsx with a header row. A Phone / Mobile / Contact column is required; Name, Amount, Date and Invoice No are optional.
        The uploaded leads are tracked under the task you pick.
      </p>
      <label className="lds-label">New task</label>
      <input
        className="lds-input"
        maxLength={100}
        placeholder='e.g. "Chaitra sale"'
        value={newTask}
        onChange={(e) => setNewTask(e.target.value)}
      />
      <button className="lds-btn lds-btn--ghost lds-btn--full" disabled={!newTask.trim() || busy} onClick={createTask}>
        Create task
      </button>

      {tasks.length === 0 ? (
        <p className="lds-muted">No tasks yet. Create one above, then upload.</p>
      ) : (
        <>
          <label className="lds-label">Task (required)</label>
          <select className="lds-input" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">Choose a task</option>
            {tasks.map((t) => (
              <option key={t.taskId} value={t.taskId}>{t.name}</option>
            ))}
          </select>
          <label className="lds-label">File</label>
          <input className="lds-input" type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </>
      )}

      <Feedback f={fb} />
      {errors.length > 0 && (
        <div className="lds-error">
          {errors.slice(0, 8).map((m, i) => (
            <div key={i}>{m}</div>
          ))}
        </div>
      )}
      <div className="lds-actions">
        <button className="lds-btn lds-btn--primary" disabled={!taskId || !file || busy} onClick={submit}>
          <Upload size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          {busy ? "Uploading…" : "Upload"}
        </button>
        <button className="lds-btn lds-btn--ghost" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/* ───────────── Group tab: members, upload, settings ───────────── */
export function GroupTab({ ctx, user, group, isManager, onChanged, onDeleted }) {
  const { list, loading: empLoading } = useCompanyEmployees(user.companyId);
  const [adding, setAdding] = useState([]);
  const [fb, setFb] = useState(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [uploadResult, setUploadResult] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [taskTick, setTaskTick] = useState(0);
  const tasks = useTasks(ctx, taskTick);
  const [uploadTask, setUploadTask] = useState("");
  const [newTask, setNewTask] = useState("");

  const batches = useFetch(
    () => (isManager ? leadApi.get("GetImportBatches", ctx) : Promise.resolve([])),
    [ctx.groupId, isManager, uploadResult]
  );

  const memberIds = new Set(group.members.map((m) => m.userId));
  const addable = list.filter((e) => !memberIds.has(e.id));

  const act = async (fn, okText) => {
    setBusy(true);
    setFb(null);
    try {
      const r = await fn();
      setFb({ type: "success", text: okText || r?.message || "Done." });
      onChanged();
      return true;
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const addMembers = async () => {
    const ok = await act(() => groupApi.post("AddMembers", { ...ctx, userIds: adding }));
    if (ok) setAdding([]);
  };
  const removeMember = (id) => act(() => groupApi.post("RemoveMember", { ...ctx, memberUserId: id }));
  const setManager = (id, isMgr) => act(() => groupApi.post("SetManager", { ...ctx, memberUserId: id, isManager: isMgr }));
  const createTask = async () => {
    const ok = await act(() => leadApi.post("CreateTask", { ...ctx, taskName: newTask.trim() }));
    if (ok) {
      setNewTask("");
      setTaskTick((t) => t + 1); // refresh the Task dropdown above
    }
  };
  const toggleShare = (v) => act(() => groupApi.post("UpdateGroup", { ...ctx, shareAllLeads: v }));

  // Soft delete on the server. Not routed through act(): onChanged() would re-fetch the group we just deleted.
  const deleteGroup = async () => {
    if (!window.confirm(`Delete "${group.name}"? It will disappear for all members.`)) return;
    setBusy(true);
    setFb(null);
    try {
      await groupApi.post("DeleteGroup", { ...ctx });
      onDeleted?.();
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      setBusy(false);
    }
  };

  const upload = async () => {
    setBusy(true);
    setFb(null);
    setUploadResult(null);
    try {
      const r = await leadApi.upload({ ...ctx, file, taskId: uploadTask || null });
      setUploadResult(r);
      setFb({ type: "success", text: r.message });
      setFile(null);
      setFileKey((k) => k + 1);
    } catch (e) {
      setFb({ type: "error", text: errMsg(e) });
      const errs = e.response?.data?.errors;
      if (errs?.length) setUploadResult({ errors: errs });
    } finally {
      setBusy(false);
    }
  };

  const b = uploadResult?.batch;

  return (
    <div>
      <Feedback f={fb} />

      <div className="lds-card">
        <h4>{group.name}</h4>
        {group.description && <p className="lds-copy">{group.description}</p>}
        {isManager ? (
          <label className="lds-toggle">
            <input type="checkbox" checked={group.shareAllLeads} disabled={busy} onChange={(e) => toggleShare(e.target.checked)} />
            Members can see each other’s leads
          </label>
        ) : (
          <p className="lds-copy">
            {group.shareAllLeads ? "Everyone in the group can see all leads." : "You see leads handled by you and the people below you."}
          </p>
        )}
      </div>

      {isManager && (
        <div className="lds-card">
          <h4>Create a task</h4>
          <p className="lds-copy">
            A task is a label such as "Chaitra sale". Tag uploads and leads with it to track progress under Monitor.
            {tasks.length > 0 && ` Existing: ${tasks.map((t) => t.name).join(", ")}.`}
          </p>
          <input
            className="lds-input"
            maxLength={100}
            placeholder="Task name"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
          />
          <button className="lds-btn lds-btn--primary lds-btn--full" disabled={!newTask.trim() || busy} onClick={createTask}>
            Create task
          </button>
        </div>
      )}

      {isManager && (
        <div className="lds-card">
          <h4>Upload leads (Excel)</h4>
          <p className="lds-copy">
            .xlsx with a header row. A Phone / Mobile / Contact column is required; Name, Amount, Date and Invoice No are optional.
            Pick a task to track the new leads under it. Uploading the same file again is safe — nothing is duplicated.
          </p>
          <TaskSelect tasks={tasks} value={uploadTask} onChange={setUploadTask} noneLabel="No task (not tracked)" />
          <label className="lds-label">File</label>
          <input
            key={fileKey}
            className="lds-input"
            type="file"
            accept=".xlsx"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <button className="lds-btn lds-btn--primary lds-btn--full" disabled={!file || busy} onClick={upload}>
            <Upload size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            {busy ? "Uploading…" : "Upload"}
          </button>

          {b && (
            <p className="lds-copy" style={{ marginTop: 10 }}>
              {b.customersAdded} new customers · {b.customersAlreadyPresent} already there · {b.purchasesAdded} purchases added ·{" "}
              {b.duplicateRowsSkipped} duplicate rows skipped · {b.invalidRows} invalid rows
            </p>
          )}
          {uploadResult?.errors?.length > 0 && (
            <div className="lds-error">
              {uploadResult.errors.slice(0, 8).map((m, i) => (
                <div key={i}>{m}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="lds-card">
        <h4>Members ({group.members.length})</h4>
        {group.members.map((m) => (
          <div key={m.userId} className="lds-row">
            <div className="lds-row-main">
              <div className="lds-row-name">{m.name}</div>
              {m.isManager && <span className="lds-badge lds-badge--amber">Manager</span>}
            </div>
            {isManager && (
              <div className="lds-actions" style={{ marginTop: 0 }}>
                <button className="lds-btn lds-btn--ghost lds-btn--sm" disabled={busy} onClick={() => setManager(m.userId, !m.isManager)}>
                  {m.isManager ? "Remove manager" : "Make manager"}
                </button>
                <button className="lds-btn lds-btn--danger lds-btn--sm" disabled={busy} onClick={() => window.confirm(`Remove ${m.name} from this group?`) && removeMember(m.userId)}>
                  Remove
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {isManager && (
        <div className="lds-card">
          <h4>Add members</h4>
          <MemberPicker employees={addable} loading={empLoading} selected={adding} onChange={setAdding} />
          <button className="lds-btn lds-btn--primary lds-btn--full" disabled={!adding.length || busy} onClick={addMembers}>
            Add {adding.length || ""} to group
          </button>
        </div>
      )}

      {isManager && (
        <div className="lds-card">
          <h4>Upload history</h4>
          {batches.loading && !batches.data ? (
            <p className="lds-muted">Loading…</p>
          ) : (batches.data || []).length === 0 ? (
            <p className="lds-muted">No uploads yet.</p>
          ) : (
            batches.data.map((u) => (
              <div key={u.id} className="lds-row">
                <div className="lds-row-main">
                  <div className="lds-row-name">{u.fileName}</div>
                  <div className="lds-row-sub">
                    {fmtDateTime(u.uploadedAt)} · {u.uploadedBy}{u.taskName ? ` · ${u.taskName}` : ""}
                  </div>
                  <div className="lds-row-sub">
                    +{u.customersAdded} customers · +{u.purchasesAdded} purchases · {u.duplicateRowsSkipped} dup · {u.invalidRows} invalid
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {isManager && (
        <div className="lds-card">
          <h4>Delete group</h4>
          <p className="lds-copy">
            Removes this group for every member. Its leads and customers are kept in the database, not erased.
          </p>
          <button className="lds-btn lds-btn--danger lds-btn--full" style={{ marginTop: 0 }} disabled={busy} onClick={deleteGroup}>
            Delete group
          </button>
        </div>
      )}
    </div>
  );
}