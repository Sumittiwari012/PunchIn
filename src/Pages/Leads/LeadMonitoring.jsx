import React, { useState } from "react";
import { leadApi } from "./leadsApi";
import { LoadMore, ProgressBar, TaskBar, fmtDateTime, inr, useFetch, useInfinite } from "./LeadUi";

const CLAIM_PAGE = 20;

// One claimed lead: who it is, whether a purchase was made, and the notes written on it
function ClaimRow({ c, onOpen }) {
  const [showNotes, setShowNotes] = useState(false);
  const outcome = c.outcome ? c.outcome.replace(/([A-Z])/g, " $1").trim() : "";
  const purchase = c.purchased
    ? `Purchase done${c.billNumber ? ` · Bill ${c.billNumber}` : ""}${c.billAmount != null ? ` · ${inr(c.billAmount)}` : ""}`
    : c.status === "Closed"
    ? `No purchase · closed${outcome ? ` (${outcome})` : ""}`
    : "No purchase yet · in progress";
  return (
    <div className="lds-row" style={{ display: "block" }}>
      <div className="lds-task-head">
        <div className="lds-row-name">{c.name}</div>
        <span className={`lds-badge ${c.purchased ? "lds-badge--teal" : "lds-badge--muted"}`}>{c.purchased ? "Purchased" : c.status === "Closed" ? "Closed" : "Open"}</span>
      </div>
      <div className="lds-row-sub">{c.phone}</div>
      <div className="lds-row-sub">{purchase}</div>
      {c.earlierPurchases > 0 && <div className="lds-row-sub">Earlier purchases: {c.earlierPurchases} · {inr(c.earlierAmount)}</div>}
      <div className="lds-row-sub">
        Claimed {c.claimedAt ? fmtDateTime(c.claimedAt) : "—"}
        {c.closedAt ? ` · Closed ${fmtDateTime(c.closedAt)}` : ""}
      </div>
      <div className="lds-actions" style={{ marginTop: 6 }}>
        <button className="lds-btn lds-btn--ghost lds-btn--sm" onClick={() => setShowNotes((v) => !v)}>
          {showNotes ? "Hide notes" : `Notes (${c.noteCount})`}
        </button>
        {onOpen && (
          <button className="lds-btn lds-btn--ghost lds-btn--sm" onClick={() => onOpen(c.leadId)}>Open lead</button>
        )}
      </div>
      {showNotes &&
        (c.notes?.length ? (
          <div className="lds-timeline" style={{ marginTop: 6 }}>
            {c.notes.map((n, i) => (
              <div key={i} className="lds-tl-item">
                <div className="lds-tl-meta">{n.by} · {n.kind} · {fmtDateTime(n.at)}</div>
                {n.note}
              </div>
            ))}
            {c.noteCount > c.notes.length && <div className="lds-row-sub">Showing the latest {c.notes.length}. Open the lead for all notes.</div>}
          </div>
        ) : (
          <p className="lds-muted">No notes yet.</p>
        ))}
    </div>
  );
}

// The claims one person handles inside one task
function PersonClaims({ ctx, taskId, handlerUserId, onOpen }) {
  const [filter, setFilter] = useState("all");
  const { items, data, loading, loadingMore, hasMore, loadMore, error } = useInfinite(
    (page) => leadApi.get("GetTaskClaims", { ...ctx, taskId, handlerUserId, status: filter, page, pageSize: CLAIM_PAGE }),
    [ctx.groupId, taskId, handlerUserId, filter]
  );
  const s = data?.summary;
  const chips = [
    ["all", `All${s ? ` (${s.total})` : ""}`],
    ["purchased", `Purchased${s ? ` (${s.purchased})` : ""}`],
    ["open", `In progress${s ? ` (${s.open})` : ""}`],
    ["closed", `Closed${s ? ` (${s.closed})` : ""}`],
  ];
  return (
    <div style={{ marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
      <div className="lds-chips">
        {chips.map(([v, label]) => (
          <button key={v} className={`lds-chip ${filter === v ? "lds-chip--active" : ""}`} onClick={() => setFilter(v)}>{label}</button>
        ))}
      </div>
      {error && <p className="lds-error">{error}</p>}
      {loading && items.length === 0 ? (
        <p className="lds-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="lds-muted">No claimed leads here.</p>
      ) : (
        items.map((c) => <ClaimRow key={c.leadId} c={c} onOpen={onOpen} />)
      )}
      <LoadMore hasMore={hasMore} loading={loadingMore} onMore={loadMore} />
    </div>
  );
}

// One task, person by person: what each was given and how much of it is done.
// Managers see everyone in the group; others see themselves and the people below them.
export function TaskPeople({ ctx, taskId, onViewPerson, onOpen }) {
  const { loading, data, error } = useFetch(() => leadApi.get("GetTaskProgress", { ...ctx, taskId }), [ctx.groupId, taskId]);
  const [openPerson, setOpenPerson] = useState(null); // person whose claimed leads are shown
  if (loading && !data) return <p className="lds-muted">Loading…</p>;
  if (error) return <p className="lds-error">{error}</p>;
  if (!data) return null;
  return (
    <div style={{ marginTop: 8 }}>
      {data.unallocated > 0 && (
        <div className="lds-row">
          <div className="lds-row-main">
            <div className="lds-row-name">Not given out yet</div>
            <div className="lds-row-sub">{data.unallocated} lead(s) still with the managers</div>
          </div>
        </div>
      )}
      {data.people.length === 0 ? (
        <p className="lds-muted">Nobody has been given leads of this task yet.</p>
      ) : (
        data.people.map((p) => (
          <div
            key={p.userId}
            className="lds-row lds-row--click"
            style={{ display: "block" }}
            onClick={() => p.claimed > 0 && setOpenPerson(openPerson === p.userId ? null : p.userId)}
          >
            <div className="lds-row-main">
              <div className="lds-task-head">
                <div className="lds-row-name">{p.name}</div>
                <span className="lds-task-pct">{Math.round(p.percentDone)}%</span>
              </div>
              <TaskBar claimed={p.claimed} contacted={p.contacted} pending={p.pending} />
              <div className="lds-row-sub">
                {p.contacted + p.claimed} of {p.assigned} done · {p.pending} to contact
              </div>
              <div className="lds-row-sub">
                {p.contacted} contacted · {p.claimed} claimed ({p.inProgress} open, {p.closed} closed) · {p.converted} confirmed
              </div>
              {p.claimed > 0 && <div className="lds-row-sub">{openPerson === p.userId ? "Hide their claims" : "Tap to see their claims"}</div>}
            </div>
            {openPerson === p.userId && <PersonClaims ctx={ctx} taskId={taskId} handlerUserId={p.userId} onOpen={onOpen} />}
          </div>
        ))
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="lds-stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export default function LeadMonitoring({ ctx, onViewPerson, onOpen }) {
  const { loading, data, error } = useFetch(() => leadApi.get("GetMonitoring", ctx), [ctx.groupId]);
  const tasksFetch = useFetch(() => leadApi.get("GetTasks", ctx), [ctx.groupId]);
  const outreach = (tasksFetch.data || []).filter((t) => t.total > 0);
  const [openTask, setOpenTask] = useState(null); // task whose per-person breakdown is shown

  if (loading && !data) return <p className="lds-muted">Loading…</p>;
  if (error) return <p className="lds-error">{error}</p>;
  if (!data) return null;

  return (
    <div>
      <div className="lds-card">
        <h4>{data.scope.people > 1 ? "Your team" : "You"}</h4>
        <p className="lds-copy">You and everyone below you in this group. Left to do = leads waiting in All leads + in progress.</p>
        <div className="lds-stats">
          <Stat label="All leads" value={data.pool} />
          <Stat label="In progress" value={data.scope.inProgress} />
          <Stat label="Closed" value={data.scope.closed} />
        </div>
        <div className="lds-stats" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginBottom: 0 }}>
          <Stat label="Left to do" value={data.scope.left} />
          <Stat label="People" value={data.scope.people} />
        </div>
      </div>

      {outreach.length > 0 && (
        <div className="lds-card">
          <h4>Task outreach</h4>
          <p className="lds-copy">
            Seasonal task leads. Done = contacted or claimed, out of every lead in the task. A task is complete when nothing is left to contact.
            Tap a task to see each person's share.
          </p>
          <div className="lds-legend">
            <span><i style={{ background: "var(--accent)" }} />Claimed</span>
            <span><i style={{ background: "var(--amber)" }} />Contacted</span>
            <span><i style={{ background: "var(--surface-raised)" }} />To contact</span>
          </div>
          {outreach.map((t) => {
            const pct = Math.round(((t.contacted + t.claimed) / t.total) * 100);
            return (
              <div key={t.taskId} className="lds-task-item">
                <div className="lds-row--click" onClick={() => setOpenTask(openTask === t.taskId ? null : t.taskId)}>
                  <div className="lds-task-head">
                    <div className="lds-row-name">{t.name}</div>
                    <span className="lds-task-pct">{pct}%</span>
                  </div>
                  <TaskBar claimed={t.claimed} contacted={t.contacted} pending={t.pending} />
                  <div className="lds-row-sub">{t.contacted + t.claimed} of {t.total} reached · {t.claimed} claimed · {t.pending} left</div>
                  <div className="lds-row-sub">
                    {t.handlerCount} {t.handlerCount === 1 ? "person" : "people"} on it{t.isComplete ? " · Complete" : ""}
                    {` · ${openTask === t.taskId ? "Hide people" : "Show people"}`}
                  </div>
                </div>
                {openTask === t.taskId && <TaskPeople ctx={ctx} taskId={t.taskId} onViewPerson={onViewPerson} onOpen={onOpen} />}
              </div>
            );
          })}
        </div>
      )}

      {data.byTask?.length > 0 && (
        <div className="lds-card">
          <h4>Task progress</h4>
          <p className="lds-copy">
            Done = closed leads out of all leads in the task. Leads handled by people outside your team are not counted unless you manage the group.
          </p>
          <div className="lds-legend">
            <span><i style={{ background: "var(--accent)" }} />Closed</span>
            <span><i style={{ background: "var(--teal)" }} />In progress</span>
            <span><i style={{ background: "var(--surface-raised)" }} />In All leads</span>
          </div>
          {data.byTask.map((t) => {
            const pct = t.total ? Math.round((t.closed / t.total) * 100) : 0;
            return (
              <div key={t.taskId ?? "none"} className="lds-task-item">
                <div className="lds-task-head">
                  <div className="lds-row-name">{t.taskName}</div>
                  {t.tracked ? <span className="lds-task-pct">{pct}%</span> : <span className="lds-badge lds-badge--muted">Not tracked</span>}
                </div>
                <ProgressBar closed={t.closed} inProgress={t.inProgress} pool={t.pool} />
                <div className="lds-row-sub">{t.closed} of {t.total} done · {t.converted} confirmed · {t.left} left</div>
                <div className="lds-row-sub">{t.pool} in All leads · {t.inProgress} in progress</div>
              </div>
            );
          })}
        </div>
      )}

      <div className="lds-card">
        <h4>My numbers</h4>
        <div className="lds-stats" style={{ marginBottom: 0 }}>
          <Stat label="In progress" value={data.me.inProgress} />
          <Stat label="Closed" value={data.me.closed} />
          <Stat label="Total" value={data.me.total} />
        </div>
      </div>

      <div className="lds-card">
        <h4>Direct reports</h4>
        <p className="lds-copy">Their own numbers and their whole team’s. Tap one to see their leads.</p>
        {data.directReports.length === 0 ? (
          <p className="lds-muted">Nobody in this group reports to you.</p>
        ) : (
          data.directReports.map((r) => (
            <div key={r.userId} className="lds-row lds-row--click" onClick={() => onViewPerson(r.userId)}>
              <div className="lds-row-main">
                <div className="lds-row-name">{r.name}</div>
                <div className="lds-row-sub">
                  own: {r.own.inProgress} open · {r.own.closed} closed
                </div>
                {r.peopleBelow > 0 && (
                  <div className="lds-row-sub">
                    team ({r.peopleBelow}): {r.team.inProgress} open · {r.team.closed} closed
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {data.members.length > 1 && (
        <div className="lds-card">
          <h4>Everyone in scope</h4>
          {data.members.map((m) => (
            <div key={m.userId} className="lds-row lds-row--click" onClick={() => onViewPerson(m.userId)}>
              <div className="lds-row-main">
                <div className="lds-row-name">{m.name}</div>
                <div className="lds-row-sub">
                  {m.own.inProgress} open · {m.own.closed} closed
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
