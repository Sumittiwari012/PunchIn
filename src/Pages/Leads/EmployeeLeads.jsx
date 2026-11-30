import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Inbox, ListChecks, MoreVertical, Plus, UserCheck, Users } from "lucide-react";
import { groupApi, errMsg } from "./leadsApi";
import { LEAD_STYLES, Sheet, useReturnFromCall } from "./LeadUi";
import { PoolTab, LeadsTab, CustomersTab, AddLeadForm } from "./LeadLists";
import LeadDetail from "./LeadDetail";
import LeadMonitoring from "./LeadMonitoring";
import { GroupTab, CreateGroupForm, BulkUploadForm, CreateTaskForm } from "./LeadGroupManage";

const GROUP_KEY = "punchin_lead_group";

// Bottom bar: the three things used all day
const NAV = [
  { id: "all", label: "All leads", Icon: Inbox },
  { id: "mine", label: "My leads", Icon: UserCheck },
  { id: "task", label: "Task leads", Icon: ListChecks },
  { id: "team", label: "Team", Icon: Users },
];

// Everything else lives in the three-dots menu
const MENU_PAGES = [
  { id: "customers", label: "Customers" },
  { id: "monitor", label: "Monitor" },
  { id: "group", label: "Group" },
];

const TITLES = { all: "All leads", mine: "My leads", task: "Task leads", team: "Team", customers: "Customers", monitor: "Monitor", group: "Group" };

/**
 * Leads area of the employee app, laid out like WhatsApp:
 *   - top bar: group name + three-dots menu (Customers, Monitor, Group, switch group, new group)
 *   - bottom bar: All leads / My leads (regular) / Task leads (unclaimed leads that carry a task) / Team
 *   - floating + button: add a lead
 * Everything lives inside a GROUP.
 * Props: user = the cached login profile (needs userId + companyId).
 */
export default function EmployeeLeads({ user }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [groupId, setGroupId] = useState(() => Number(localStorage.getItem(GROUP_KEY)) || null);
  const [group, setGroup] = useState(null); // GetGroup result: members, shareAllLeads…
  const [tab, setTab] = useState("all");
  const [creating, setCreating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [taskDlg, setTaskDlg] = useState(null); // null | "create" | "upload" (Task leads tab)
  const [newTaskName, setNewTaskName] = useState(null); // task just created, pre-selected in the upload sheet
  const [toast, setToast] = useState(null);
  const [openLeadId, setOpenLeadId] = useState(null);
  const [teamHandler, setTeamHandler] = useState(null);
  const [callLeadId, setCallLeadId] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const toastTimer = useRef(null);

  const base = useMemo(() => ({ companyId: user.companyId, userId: user.userId }), [user.companyId, user.userId]);
  const ctx = useMemo(() => ({ ...base, groupId }), [base, groupId]);

  const showToast = (text, type = "success") => {
    setToast({ text, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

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

  const goNav = (id) => {
    setCreating(false);
    setTab(id);
  };
  const openPage = (id) => {
    setMenuOpen(false);
    setCreating(false);
    setTab(id);
  };
  const switchGroup = (id) => {
    setMenuOpen(false);
    setCreating(false);
    setGroupId(id);
    setTab("all");
    setTeamHandler(null);
  };
  const newGroup = () => {
    setMenuOpen(false);
    setCreating(true);
  };

  const onMenuPage = MENU_PAGES.some((p) => p.id === tab);
  const showBack = creating || onMenuPage;
  const goBack = () => (creating ? setCreating(false) : setTab("all"));
  const showFab = !loading && !!groupId && !creating && tab !== "monitor" && tab !== "group";

  return (
    <div className="lds-view">
      <style>{LEAD_STYLES}</style>

      <div className="lds-frame">
        {/* ── top bar ── */}
        <div className={`lds-header ${showBack ? "lds-header--back" : ""}`}>
          {showBack && (
            <button className="lds-icon-btn" onClick={goBack} aria-label="Back">
              <ArrowLeft size={22} />
            </button>
          )}
          <div className="lds-header-title">
            <b>{current?.name || "Leads"}</b>
            <span>{creating ? "New group" : TITLES[tab]}</span>
          </div>
          <button className="lds-icon-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="More options">
            <MoreVertical size={22} />
          </button>

          {menuOpen && (
            <>
              <div className="lds-menu-backdrop" onClick={() => setMenuOpen(false)} />
              <div className="lds-menu">
                {groupId &&
                  MENU_PAGES.map((p) => (
                    <button key={p.id} className="lds-menu-item" onClick={() => openPage(p.id)}>
                      {p.label}
                    </button>
                  ))}
                {groups.length > 0 && (
                  <>
                    <div className="lds-menu-sep" />
                    <div className="lds-menu-label">Switch group</div>
                    {groups.map((g) => (
                      <button
                        key={g.groupId}
                        className={`lds-menu-item ${g.groupId === groupId ? "lds-menu-item--active" : ""}`}
                        onClick={() => switchGroup(g.groupId)}
                      >
                        <span>{g.name}</span>
                        <span className="lds-row-time">{g.poolCount}</span>
                      </button>
                    ))}
                  </>
                )}
                <div className="lds-menu-sep" />
                <button className="lds-menu-item" onClick={newGroup}>
                  New group
                </button>
              </div>
            </>
          )}
        </div>

        {/* ── content ── */}
        <div className="lds-scroll">
          {loading ? (
            <p className="lds-muted">Loading…</p>
          ) : (
            <>
              {error && <p className="lds-error">{error}</p>}

              {creating && (
                <CreateGroupForm
                  user={user}
                  onCancel={() => setCreating(false)}
                  onDone={(id) => {
                    setCreating(false);
                    setTab("all");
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
                  <button className="lds-btn lds-btn--primary" onClick={() => setCreating(true)}>
                    Create a group
                  </button>
                </div>
              )}

              {!creating && groupId && (
                <div key={`${groupId}-${refresh}`}>
                  {tab === "all" && <PoolTab ctx={ctx} members={members} isManager={isManager} onOpen={setOpenLeadId} />}
                  {tab === "mine" && <LeadsTab ctx={ctx} mode="mine" members={members} onOpen={setOpenLeadId} onCall={onCall} />}
                  {tab === "task" && (
                    <>
                      {isManager && (
                        <button
                          className="lds-btn lds-btn--ghost lds-btn--full"
                          style={{ marginBottom: 10 }}
                          onClick={() => setTaskDlg("create")}
                        >
                          Create task
                        </button>
                      )}
                      <PoolTab ctx={ctx} members={members} isManager={isManager} onOpen={setOpenLeadId} onlyTasks />
                    </>
                  )}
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
                    <GroupTab
                      ctx={ctx}
                      user={user}
                      group={group}
                      isManager={isManager}
                      onChanged={afterGroupChange}
                      onDeleted={() => {
                        localStorage.removeItem(GROUP_KEY);
                        setGroup(null);
                        setGroupId(null);
                        setTeamHandler(null);
                        setTab("all");
                        showToast("Group deleted.");
                        loadGroups();
                      }}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ── floating + : add a lead ── */}
        {showFab && (
          <button
            className="lds-fab"
            onClick={() => {
              if (tab === "task") {
                setNewTaskName(null);
                setTaskDlg("upload");
              } else setAdding(true);
            }}
            aria-label={tab === "task" ? "Upload task leads" : "Add a lead"}
          >
            <Plus size={26} />
          </button>
        )}

        {toast && <div className={`lds-toast ${toast.type === "error" ? "lds-toast--error" : ""}`}>{toast.text}</div>}

        {/* ── bottom bar ── */}
        {groupId && (
          <nav className="lds-nav">
            {NAV.map(({ id, label, Icon }) => (
              <button
                key={id}
                className={`lds-nav-item ${!creating && tab === id ? "lds-nav-item--active" : ""}`}
                onClick={() => goNav(id)}
              >
                <span className="lds-nav-icon">
                  <Icon size={20} />
                </span>
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>

      {adding && (
        <Sheet title="New lead" onClose={() => setAdding(false)}>
          <AddLeadForm
            ctx={ctx}
            onCancel={() => setAdding(false)}
            onDone={(message) => {
              setAdding(false);
              showToast(message);
              setTab("all");
              setRefresh((n) => n + 1);
              loadGroups();
            }}
          />
        </Sheet>
      )}

      {taskDlg === "create" && (
        <Sheet title="Create task" onClose={() => setTaskDlg(null)}>
          <CreateTaskForm
            ctx={ctx}
            isManager={isManager}
            onCancel={() => setTaskDlg(null)}
            onDone={(name) => {
              // task created -> go straight to the upload sheet for it
              setNewTaskName(name);
              setTaskDlg("upload");
              showToast("Task created. Now upload its leads.");
            }}
          />
        </Sheet>
      )}

      {taskDlg === "upload" && (
        <Sheet title="Upload task leads" onClose={() => setTaskDlg(null)}>
          <BulkUploadForm
            ctx={ctx}
            isManager={isManager}
            initialTaskName={newTaskName}
            onCancel={() => setTaskDlg(null)}
            onDone={(message) => {
              setTaskDlg(null);
              showToast(message);
              setRefresh((n) => n + 1);
              loadGroups();
            }}
          />
        </Sheet>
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