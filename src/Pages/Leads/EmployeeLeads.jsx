import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { groupApi, errMsg } from "./leadsApi";
import { LEAD_STYLES, useReturnFromCall } from "./LeadUi";
import { PoolTab, LeadsTab, CustomersTab } from "./LeadLists";
import LeadDetail from "./LeadDetail";
import LeadMonitoring from "./LeadMonitoring";
import { GroupTab, CreateGroupForm } from "./LeadGroupManage";

const GROUP_KEY = "punchin_lead_group";

const TABS = [
  { id: "pool", label: "Pool" },
  { id: "mine", label: "My leads" },
  { id: "team", label: "Team" },
  { id: "customers", label: "Customers" },
  { id: "monitor", label: "Monitor" },
  { id: "group", label: "Group" },
];

/**
 * Leads area of the employee app. Everything lives inside a GROUP:
 * pick a group at the top, then Pool / My leads / Team / Customers / Monitor / Group.
 * Props: user = the cached login profile (needs userId + companyId).
 */
export default function EmployeeLeads({ user }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [groupId, setGroupId] = useState(() => Number(localStorage.getItem(GROUP_KEY)) || null);
  const [group, setGroup] = useState(null); // GetGroup result: members, shareAllLeads…
  const [tab, setTab] = useState("pool");
  const [creating, setCreating] = useState(false);
  const [openLeadId, setOpenLeadId] = useState(null);
  const [teamHandler, setTeamHandler] = useState(null);
  const [callLeadId, setCallLeadId] = useState(null);
  const [refresh, setRefresh] = useState(0);

  const base = useMemo(() => ({ companyId: user.companyId, userId: user.userId }), [user.companyId, user.userId]);
  const ctx = useMemo(() => ({ ...base, groupId }), [base, groupId]);

  const loadGroups = useCallback(
    async (preferId) => {
      try {
        setError("");
        const data = await groupApi.get("GetMyGroups", base);
        setGroups(data);
        setGroupId((cur) => {
          const want = preferId ?? cur;
          return data.some((g) => g.groupId === want) ? want : data[0]?.groupId ?? null;
        });
      } catch (e) {
        setError(errMsg(e, "Unable to load groups."));
      } finally {
        setLoading(false);
      }
    },
    [base]
  );

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const loadGroup = useCallback(async () => {
    if (!groupId) return setGroup(null);
    try {
      setGroup(await groupApi.get("GetGroup", { ...base, groupId }));
    } catch {
      setGroup(null);
    }
  }, [base, groupId]);

  useEffect(() => {
    if (groupId) localStorage.setItem(GROUP_KEY, String(groupId));
    loadGroup();
  }, [groupId, loadGroup]);

  const current = groups.find((g) => g.groupId === groupId);
  const isManager = !!current?.isManager;
  const members = group?.members || [];

  // Call tapped on a list row: when the user returns from the dialer, open that lead and ask how it went
  const startCall = useReturnFromCall((leadId) => {
    setCallLeadId(leadId);
    setOpenLeadId(leadId);
  });
  const onCall = (item) => {
    if (item.leadId && item.status === "InProgress") startCall(item.leadId);
  };

  const afterGroupChange = () => {
    loadGroup();
    loadGroups();
  };

  const viewPerson = (id) => {
    setTeamHandler(id);
    setTab("team");
  };

  return (
    <div className="lds-view">
      <style>{LEAD_STYLES}</style>

      {loading ? (
        <p className="lds-muted">Loading…</p>
      ) : (
        <>
          {error && <p className="lds-error">{error}</p>}

          <div className="lds-top">
            {groups.length > 0 && (
              <select
                className="lds-input"
                value={groupId ?? ""}
                onChange={(e) => {
                  setGroupId(Number(e.target.value));
                  setTab("pool");
                  setTeamHandler(null);
                }}
              >
                {groups.map((g) => (
                  <option key={g.groupId} value={g.groupId}>
                    {g.name} ({g.poolCount} in pool)
                  </option>
                ))}
              </select>
            )}
            <button className="lds-btn lds-btn--ghost" onClick={() => setCreating((v) => !v)}>
              <Plus size={14} style={{ verticalAlign: "-2px" }} /> {groups.length ? "New" : "New group"}
            </button>
          </div>

          {creating && (
            <CreateGroupForm
              user={user}
              onCancel={() => setCreating(false)}
              onDone={(id) => {
                setCreating(false);
                loadGroups(id);
              }}
            />
          )}

          {!creating && groups.length === 0 && !error && (
            <div className="lds-card">
              <h4>No groups yet</h4>
              <p className="lds-copy">
                Leads live inside groups. Ask your manager to add you to one, or create a group yourself if you manage a team.
              </p>
            </div>
          )}

          {!creating && groupId && (
            <>
              <div className="lds-tabs" role="tablist">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    className={`lds-tab ${tab === t.id ? "lds-tab--active" : ""}`}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div key={`${groupId}-${refresh}`}>
                {tab === "pool" && <PoolTab ctx={ctx} members={members} isManager={isManager} onOpen={setOpenLeadId} />}
                {tab === "mine" && <LeadsTab ctx={ctx} mode="mine" members={members} onOpen={setOpenLeadId} onCall={onCall} />}
                {tab === "team" && (
                  <LeadsTab
                    ctx={ctx}
                    mode="team"
                    members={members}
                    onOpen={setOpenLeadId}
                    onCall={onCall}
                    presetHandler={teamHandler}
                    onClearHandler={() => setTeamHandler(null)}
                  />
                )}
                {tab === "customers" && <CustomersTab ctx={ctx} />}
                {tab === "monitor" && <LeadMonitoring ctx={ctx} onViewPerson={viewPerson} />}
                {tab === "group" && group && (
                  <GroupTab ctx={ctx} user={user} group={group} isManager={isManager} onChanged={afterGroupChange} />
                )}
              </div>
            </>
          )}
        </>
      )}

      {openLeadId && (
        <LeadDetail
          ctx={ctx}
          leadId={openLeadId}
          members={members}
          askCallResult={callLeadId === openLeadId}
          onClose={() => {
            setOpenLeadId(null);
            setCallLeadId(null);
          }}
          onChanged={() => setRefresh((n) => n + 1)}
        />
      )}
    </div>
  );
}
