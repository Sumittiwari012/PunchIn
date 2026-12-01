import React from "react";
import { leadApi } from "./leadsApi";
import { ProgressBar, TaskBar, useFetch } from "./LeadUi";

function Stat({ label, value }) {
  return (
    <div className="lds-stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export default function LeadMonitoring({ ctx, onViewPerson }) {
  const { loading, data, error } = useFetch(() => leadApi.get("GetMonitoring", ctx), [ctx.groupId]);
  const tasksFetch = useFetch(() => leadApi.get("GetTasks", ctx), [ctx.groupId]);
  const outreach = (tasksFetch.data || []).filter((t) => t.total > 0);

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
                <div className="lds-task-head">
                  <div className="lds-row-name">{t.name}</div>
                  <span className="lds-task-pct">{pct}%</span>
                </div>
                <TaskBar claimed={t.claimed} contacted={t.contacted} pending={t.pending} />
                <div className="lds-row-sub">{t.contacted + t.claimed} of {t.total} reached · {t.claimed} claimed · {t.pending} left</div>
                <div className="lds-row-sub">
                  {t.handlerCount} {t.handlerCount === 1 ? "person" : "people"} on it{t.isComplete ? " · Complete" : ""}
                </div>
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
