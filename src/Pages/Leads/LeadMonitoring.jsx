import React from "react";
import { leadApi } from "./leadsApi";
import { useFetch } from "./LeadUi";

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

  if (loading && !data) return <p className="lds-muted">Loading…</p>;
  if (error) return <p className="lds-error">{error}</p>;
  if (!data) return null;

  return (
    <div>
      <div className="lds-card">
        <h4>{data.scope.people > 1 ? "Your team" : "You"}</h4>
        <p className="lds-copy">You and everyone below you in this group. Left = pool + in progress.</p>
        <div className="lds-stats">
          <Stat label="In pool" value={data.pool} />
          <Stat label="In progress" value={data.scope.inProgress} />
          <Stat label="Closed" value={data.scope.closed} />
        </div>
        <div className="lds-stats" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginBottom: 0 }}>
          <Stat label="Left to do" value={data.scope.left} />
          <Stat label="People" value={data.scope.people} />
        </div>
      </div>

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
