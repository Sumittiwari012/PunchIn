import React, { useState, useEffect, useMemo } from "react";
import { Clock, CalendarOff, ClipboardList, PenLine, Users } from "lucide-react";

/**
 * ── HARD-CODED FOR TESTING ───────────────────────────────────────────
 * Every network call below goes through the small mock functions in the
 * "MOCK DATA LAYER" block instead of a real fetch. Nothing here hits a
 * server — it's all in-memory, with a small setTimeout delay so loading
 * states are visible while you test the UI.
 *
 * When you're ready to wire this to the real backend, replace the
 * bodies of the mock functions (mockGetEmployees, mockGetShifts,
 * mockAssignShift, mockSetWeeklyOff, mockOverrideShiftRange,
 * mockGetAttendance, mockManualAttendance) with real `fetch` calls —
 * every component below only calls these, so that's the only place
 * that needs to change.
 * ──────────────────────────────────────────────────────────────────────
 */

const MOCK_DELAY_MS = 500;
const delay = (ms = MOCK_DELAY_MS) => new Promise((resolve) => setTimeout(resolve, ms));

// Used only when no `user` prop is passed in, so this screen can be opened
// standalone for testing. Real usage should always pass a logged-in admin.
const DEFAULT_TEST_USER = { userId: 1, isAdmin: true, companyId: 1 };

// Employees now just carry identity + contact info. Their shift assignment
// lives in `shiftId`, which is looked up against MOCK_SHIFTS wherever a
// shift name needs to be shown (see the Shift Assigned tab below).
const MOCK_EMPLOYEES = [
  { userId: 101, userName: "Aditi Sharma", contactNumber: "+91 98200 11234", shiftId: 1 },
  { userId: 102, userName: "Rahul Verma", contactNumber: "+91 90040 55678", shiftId: 1 },
  { userId: 103, userName: "Priya Nair", contactNumber: "+91 99870 22341", shiftId: 2 },
  { userId: 104, userName: "Sandeep Roy", contactNumber: "+91 98300 76512", shiftId: 1 },
  { userId: 105, userName: "Meera Iyer", contactNumber: "+91 97654 33890", shiftId: 3 },
  { userId: 106, userName: "Karan Mehta", contactNumber: "+91 96540 12987", shiftId: 1 },
  { userId: 107, userName: "Ishita Dutta", contactNumber: "+91 91234 65490", shiftId: 2 },
  { userId: 108, userName: "Vivek Chatterjee", contactNumber: "+91 90123 44567", shiftId: 1 }
];

const MOCK_SHIFTS = [
  { id: 1, name: "General", startTime: "09:00", endTime: "18:00" },
  { id: 2, name: "Evening", startTime: "14:00", endTime: "23:00" },
  { id: 3, name: "Night", startTime: "22:00", endTime: "07:00" }
];

const WEEKDAYS = [
  { value: "Mon", label: "Mon" },
  { value: "Tue", label: "Tue" },
  { value: "Wed", label: "Wed" },
  { value: "Thu", label: "Thu" },
  { value: "Fri", label: "Fri" },
  { value: "Sat", label: "Sat" },
  { value: "Sun", label: "Sun" }
];

// A handful of sample attendance rows per employee, so the Attendance tab
// has something to show regardless of which employee you pick.
function buildMockAttendance(userId) {
  const today = new Date();
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const day = new Date(today);
    day.setDate(day.getDate() - i);
    const login = new Date(day);
    login.setHours(9, Math.floor(Math.random() * 20), 0, 0);
    const logout = new Date(day);
    logout.setHours(18, Math.floor(Math.random() * 30), 0, 0);
    const isLast = i === 0;
    rows.push({
      id: userId * 1000 + i,
      userId,
      loginDateTime: login.toISOString(),
      logoutDateTime: isLast && userId % 2 === 0 ? null : logout.toISOString(),
      gpsVerified: i !== 2 // fake one "not verified" day for variety
    });
  }
  return rows;
}

// ── MOCK DATA LAYER — swap these bodies out for real fetch calls later ──

async function mockGetEmployees() {
  await delay();
  return MOCK_EMPLOYEES;
}

async function mockGetShifts() {
  await delay(300);
  return MOCK_SHIFTS;
}

async function mockAssignShift({ userIds, shiftId, effectiveFrom }) {
  await delay();
  console.log("[mock] AssignShift", { userIds, shiftId, effectiveFrom });
  // Keep the in-memory mock list in sync so the Shift Assigned tab reflects
  // the change immediately without a full refetch.
  userIds.forEach((id) => {
    const emp = MOCK_EMPLOYEES.find((e) => e.userId === id);
    if (emp) emp.shiftId = shiftId;
  });
  return { message: "Shift assigned (mock)." };
}

// Week off is a standing weekly pattern per employee (e.g. "Sat + Sun, every week"),
// not a one-off date — this replaces whatever weekly-off days they had before.
async function mockSetWeeklyOff({ userId, weeklyOffDays }) {
  await delay();
  console.log("[mock] SetWeeklyOff", { userId, weeklyOffDays });
  return { message: "Weekly off updated (mock)." };
}

// Shift override applies across a date range (e.g. covering someone for a week),
// not a single day.
async function mockOverrideShiftRange({ userId, fromDate, toDate, shiftId }) {
  await delay();
  console.log("[mock] OverrideShiftRange", { userId, fromDate, toDate, shiftId });
  return { message: "Shift override saved (mock)." };
}

async function mockGetAttendance({ userId, fromDate, toDate }) {
  await delay();
  console.log("[mock] GetAttendance", { userId, fromDate, toDate });
  return buildMockAttendance(userId);
}

async function mockManualAttendance({ userIds, date, loginTime, logoutTime, note }) {
  await delay();
  console.log("[mock] ManualAttendance", { userIds, date, loginTime, logoutTime, note });
  return { message: "Manual attendance logged (mock)." };
}

const TABS = [
  { id: "shift", label: "Shifts", icon: Clock },
  { id: "assigned", label: "Assigned", icon: Users },
  { id: "override", label: "Overrides", icon: CalendarOff },
  { id: "attendance", label: "Attendance", icon: ClipboardList },
  { id: "manual", label: "Manual", icon: PenLine }
];

const formatDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? "—" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatTime = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? "—" : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
};

export default function EmployeeAdmin({ user }) {
  const effectiveUser = user || DEFAULT_TEST_USER;
  if (!effectiveUser.isAdmin) return null;

  const [activeTab, setActiveTab] = useState("shift");

  // ── Shared employee list, loaded once ──
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeesError, setEmployeesError] = useState("");

  const reloadEmployees = () => {
    setEmployeesLoading(true);
    setEmployeesError("");
    return mockGetEmployees()
      .then((data) => setEmployees(Array.isArray(data) ? data : []))
      .catch((err) => setEmployeesError(err.message || "Could not load employees."))
      .finally(() => setEmployeesLoading(false));
  };

  useEffect(() => {
    let cancelled = false;
    setEmployeesLoading(true);
    setEmployeesError("");
    mockGetEmployees()
      .then((data) => {
        if (!cancelled) setEmployees(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!cancelled) setEmployeesError(err.message || "Could not load employees.");
      })
      .finally(() => {
        if (!cancelled) setEmployeesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeTabMeta = TABS.find((t) => t.id === activeTab);

  return (
    <div className="admin-view">
      <style>{ADMIN_STYLES}</style>

      <div className="admin-topbar">
        <div className="admin-topbar-icon">
          <ClipboardList size={18} strokeWidth={2.25} />
        </div>
        <div>
          <span className="admin-topbar-title">Team admin</span>
          <span className="admin-topbar-sub">{activeTabMeta?.label}</span>
        </div>
      </div>

      <div className="admin-tabs" role="tablist">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`admin-tab ${activeTab === tab.id ? "admin-tab--active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} strokeWidth={2.25} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {employeesError ? (
        <div className="admin-card admin-error">
          <p>{employeesError}</p>
        </div>
      ) : (
        <div className="admin-panel">
          {activeTab === "shift" && (
            <ShiftAssignTab employees={employees} loading={employeesLoading} onAssigned={reloadEmployees} />
          )}
          {activeTab === "assigned" && (
            <ShiftAssignedTab employees={employees} loading={employeesLoading} onUpdated={reloadEmployees} />
          )}
          {activeTab === "override" && (
            <OverrideTab employees={employees} loading={employeesLoading} />
          )}
          {activeTab === "attendance" && (
            <AttendanceTab employees={employees} loading={employeesLoading} />
          )}
          {activeTab === "manual" && (
            <ManualAttendanceTab employees={employees} loading={employeesLoading} />
          )}
        </div>
      )}
    </div>
  );
}

/* ── Shared: employee picker (search + checkable list, single or multi) ── */
function EmployeePicker({ employees, loading, selected, onChange, multi = true }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.userName?.toLowerCase().includes(q) || e.contactNumber?.toLowerCase().includes(q)
    );
  }, [employees, query]);

  const isSelected = (id) => selected.includes(id);

  const toggle = (id) => {
    if (multi) {
      onChange(isSelected(id) ? selected.filter((x) => x !== id) : [...selected, id]);
    } else {
      onChange(isSelected(id) ? [] : [id]);
    }
  };

  if (loading) return <p className="admin-muted">Loading employees…</p>;
  if (!employees.length) return <p className="admin-muted">No employees found.</p>;

  return (
    <div className="admin-picker">
      <input
        className="admin-input"
        type="text"
        placeholder="Search by name or number…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="admin-picker-list">
        {filtered.map((e) => (
          <label key={e.userId} className={`admin-picker-row ${isSelected(e.userId) ? "admin-picker-row--active" : ""}`}>
            <input
              type={multi ? "checkbox" : "radio"}
              checked={isSelected(e.userId)}
              onChange={() => toggle(e.userId)}
            />
            <span className="admin-picker-avatar">{(e.userName || "?").charAt(0)}</span>
            <span className="admin-picker-name">{e.userName}</span>
            {e.contactNumber && <span className="admin-picker-meta">{e.contactNumber}</span>}
          </label>
        ))}
      </div>
      {multi && selected.length > 0 && (
        <div className="admin-selected-count">{selected.length} selected</div>
      )}
    </div>
  );
}

/* ── Tab 1: Assign Shift (one or many employees → one shift) ── */
function ShiftAssignTab({ employees, loading, onAssigned }) {
  const [shifts, setShifts] = useState([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [shiftId, setShiftId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    mockGetShifts()
      .then((data) => setShifts(Array.isArray(data) ? data : []))
      .catch(() => setShifts([]))
      .finally(() => setShiftsLoading(false));
  }, []);

  const canSubmit = selectedIds.length > 0 && shiftId && effectiveFrom && !submitting;

  const handleAssign = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await mockAssignShift({ userIds: selectedIds, shiftId: Number(shiftId), effectiveFrom });
      setFeedback({ type: "success", text: `Shift assigned to ${selectedIds.length} employee(s).` });
      setSelectedIds([]);
      onAssigned?.();
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Could not assign shift." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Assign a shift</h4>
      <p className="admin-copy-sm">Pick one or more employees, choose a shift, and set when it starts.</p>

      <div className="admin-field">
        <label className="admin-label">Employees</label>
        <EmployeePicker employees={employees} loading={loading} selected={selectedIds} onChange={setSelectedIds} multi />
      </div>

      <div className="admin-field">
        <label className="admin-label">Shift</label>
        {shiftsLoading ? (
          <p className="admin-muted">Loading shifts…</p>
        ) : (
          <select className="admin-input" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
            <option value="">Select a shift…</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.startTime}–{s.endTime})
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="admin-field">
        <label className="admin-label">Effective from</label>
        <input className="admin-input" type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
      </div>

      {feedback && (
        <p className={feedback.type === "success" ? "admin-success" : "admin-error-text"}>{feedback.text}</p>
      )}

      <button className="admin-btn admin-btn--primary" disabled={!canSubmit} onClick={handleAssign}>
        {submitting ? "Assigning…" : "Assign shift"}
      </button>
    </div>
  );
}

/* ── Tab 2: Shift Assigned — see who's on what shift, update inline ── */
function ShiftAssignedTab({ employees, loading, onUpdated }) {
  const [shifts, setShifts] = useState([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState({}); // userId -> pending shiftId while editing
  const [savingId, setSavingId] = useState(null);
  const [feedback, setFeedback] = useState(null); // { userId, type, text }

  useEffect(() => {
    mockGetShifts()
      .then((data) => setShifts(Array.isArray(data) ? data : []))
      .catch(() => setShifts([]))
      .finally(() => setShiftsLoading(false));
  }, []);

  const shiftById = useMemo(() => {
    const map = {};
    shifts.forEach((s) => (map[s.id] = s));
    return map;
  }, [shifts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.userName?.toLowerCase().includes(q) || e.contactNumber?.toLowerCase().includes(q)
    );
  }, [employees, query]);

  const draftFor = (emp) => (emp.userId in drafts ? drafts[emp.userId] : emp.shiftId ?? "");

  const handleChange = (userId, value) => {
    setDrafts((prev) => ({ ...prev, [userId]: value === "" ? "" : Number(value) }));
    setFeedback(null);
  };

  const handleSave = async (emp) => {
    const newShiftId = draftFor(emp);
    if (!newShiftId || newShiftId === emp.shiftId) return;
    setSavingId(emp.userId);
    setFeedback(null);
    try {
      await mockAssignShift({
        userIds: [emp.userId],
        shiftId: newShiftId,
        effectiveFrom: new Date().toISOString().slice(0, 10)
      });
      setFeedback({ userId: emp.userId, type: "success", text: "Updated." });
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[emp.userId];
        return next;
      });
      onUpdated?.();
    } catch (err) {
      setFeedback({ userId: emp.userId, type: "error", text: err.message || "Could not update." });
    } finally {
      setSavingId(null);
    }
  };

  if (loading || shiftsLoading) {
    return (
      <div className="admin-card">
        <h4 className="admin-section-title">Shift assigned</h4>
        <p className="admin-muted">Loading…</p>
      </div>
    );
  }

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Shift assigned</h4>
      <p className="admin-copy-sm">See which shift each employee is currently on, and change it here.</p>

      <div className="admin-field">
        <input
          className="admin-input"
          type="text"
          placeholder="Search by name or number…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {!filtered.length ? (
        <p className="admin-muted">No employees found.</p>
      ) : (
        <div className="admin-assigned-list">
          {filtered.map((emp) => {
            const draftValue = draftFor(emp);
            const isDirty = draftValue !== "" && draftValue !== emp.shiftId;
            const isSaving = savingId === emp.userId;
            const rowFeedback = feedback && feedback.userId === emp.userId ? feedback : null;
            return (
              <div key={emp.userId} className="admin-assigned-row">
                <div className="admin-assigned-info">
                  <span className="admin-picker-avatar">{(emp.userName || "?").charAt(0)}</span>
                  <div>
                    <div className="admin-picker-name">{emp.userName}</div>
                    <div className="admin-assigned-contact">{emp.contactNumber || "—"}</div>
                  </div>
                </div>
                <div className="admin-assigned-controls">
                  <select
                    className="admin-input admin-input--compact"
                    value={draftValue}
                    onChange={(e) => handleChange(emp.userId, e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.startTime}–{s.endTime})
                      </option>
                    ))}
                  </select>
                  <button
                    className="admin-btn admin-btn--secondary admin-btn--compact"
                    disabled={!isDirty || isSaving}
                    onClick={() => handleSave(emp)}
                  >
                    {isSaving ? "Saving…" : "Update"}
                  </button>
                </div>
                {rowFeedback && (
                  <p className={rowFeedback.type === "success" ? "admin-success admin-success--row" : "admin-error-text admin-error-text--row"}>
                    {rowFeedback.text}
                  </p>
                )}
                {!rowFeedback && emp.shiftId && shiftById[emp.shiftId] && (
                  <p className="admin-assigned-current">
                    Currently: {shiftById[emp.shiftId].name} ({shiftById[emp.shiftId].startTime}–{shiftById[emp.shiftId].endTime})
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Tab 3: Overrides — weekly off (standing pattern) or a shift override across a date range ── */
function OverrideTab({ employees, loading }) {
  const [mode, setMode] = useState("weekOff"); // "weekOff" | "shiftRange"

  return (
    <div className="admin-card">
      <div className="admin-segmented">
        <button
          className={`admin-segment ${mode === "weekOff" ? "admin-segment--active" : ""}`}
          onClick={() => setMode("weekOff")}
        >
          Weekly off
        </button>
        <button
          className={`admin-segment ${mode === "shiftRange" ? "admin-segment--active" : ""}`}
          onClick={() => setMode("shiftRange")}
        >
          Shift override
        </button>
      </div>

      {mode === "weekOff" ? (
        <WeeklyOffForm employees={employees} loading={loading} />
      ) : (
        <ShiftRangeOverrideForm employees={employees} loading={loading} />
      )}
    </div>
  );
}

function WeeklyOffForm({ employees, loading }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [weeklyOffDays, setWeeklyOffDays] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const toggleDay = (day) => {
    setWeeklyOffDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const canSubmit = selectedIds.length === 1 && weeklyOffDays.length > 0 && !submitting;

  const handleSubmit = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await mockSetWeeklyOff({ userId: selectedIds[0], weeklyOffDays });
      setFeedback({ type: "success", text: "Weekly off updated." });
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Could not update weekly off." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <p className="admin-copy-sm">Set the days this employee is off every week — this repeats automatically.</p>

      <div className="admin-field">
        <label className="admin-label">Employee</label>
        <EmployeePicker employees={employees} loading={loading} selected={selectedIds} onChange={setSelectedIds} multi={false} />
      </div>

      <div className="admin-field">
        <label className="admin-label">Off every week on</label>
        <div className="admin-chip-row">
          {WEEKDAYS.map((d) => (
            <button
              key={d.value}
              type="button"
              className={`admin-chip ${weeklyOffDays.includes(d.value) ? "admin-chip--active" : ""}`}
              onClick={() => toggleDay(d.value)}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <p className={feedback.type === "success" ? "admin-success" : "admin-error-text"}>{feedback.text}</p>
      )}

      <button className="admin-btn admin-btn--primary" disabled={!canSubmit} onClick={handleSubmit}>
        {submitting ? "Saving…" : "Save weekly off"}
      </button>
    </>
  );
}

function ShiftRangeOverrideForm({ employees, loading }) {
  const [shifts, setShifts] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    mockGetShifts()
      .then((data) => setShifts(Array.isArray(data) ? data : []))
      .catch(() => setShifts([]));
  }, []);

  const canSubmit = selectedIds.length === 1 && fromDate && toDate && shiftId && !submitting;

  const handleSubmit = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await mockOverrideShiftRange({ userId: selectedIds[0], fromDate, toDate, shiftId: Number(shiftId) });
      setFeedback({ type: "success", text: "Shift override saved." });
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Could not save override." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <p className="admin-copy-sm">Put this employee on a different shift for a stretch of dates.</p>

      <div className="admin-field">
        <label className="admin-label">Employee</label>
        <EmployeePicker employees={employees} loading={loading} selected={selectedIds} onChange={setSelectedIds} multi={false} />
      </div>

      <div className="admin-field admin-field-row">
        <div>
          <label className="admin-label">From</label>
          <input className="admin-input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div>
          <label className="admin-label">To</label>
          <input className="admin-input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      <div className="admin-field">
        <label className="admin-label">Shift for this range</label>
        <select className="admin-input" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
          <option value="">Select a shift…</option>
          {shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.startTime}–{s.endTime})
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <p className={feedback.type === "success" ? "admin-success" : "admin-error-text"}>{feedback.text}</p>
      )}

      <button className="admin-btn admin-btn--primary" disabled={!canSubmit} onClick={handleSubmit}>
        {submitting ? "Saving…" : "Save override"}
      </button>
    </>
  );
}

/* ── Tab 4: Attendance tracking — pick an employee + range, see their log ── */
function AttendanceTab({ employees, loading }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [logs, setLogs] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  const canFetch = selectedIds.length === 1 && !fetching;

  const handleFetch = async () => {
    setFetching(true);
    setError("");
    try {
      const data = await mockGetAttendance({ userId: selectedIds[0], fromDate, toDate });
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load attendance.");
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Track attendance</h4>
      <p className="admin-copy-sm">Pick an employee and a date range to see their clock-in history.</p>

      <div className="admin-field">
        <label className="admin-label">Employee</label>
        <EmployeePicker employees={employees} loading={loading} selected={selectedIds} onChange={setSelectedIds} multi={false} />
      </div>

      <div className="admin-field admin-field-row">
        <div>
          <label className="admin-label">From</label>
          <input className="admin-input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div>
          <label className="admin-label">To</label>
          <input className="admin-input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      <button className="admin-btn admin-btn--primary" disabled={!canFetch} onClick={handleFetch}>
        {fetching ? "Loading…" : "View attendance"}
      </button>

      {error && <p className="admin-error-text">{error}</p>}

      {logs.length > 0 && (
        <div className="admin-log-list">
          {logs.map((log) => (
            <div key={log.id} className="admin-log-row">
              <div className="admin-log-date">{formatDate(log.loginDateTime)}</div>
              <div className="admin-log-times">
                <span>In: {formatTime(log.loginDateTime)}</span>
                <span>Out: {log.logoutDateTime ? formatTime(log.logoutDateTime) : "Still clocked in"}</span>
              </div>
              <div className={`admin-log-badge ${log.gpsVerified ? "admin-log-badge--ok" : "admin-log-badge--warn"}`}>
                {log.gpsVerified ? "GPS verified" : "Not verified"}
              </div>
            </div>
          ))}
        </div>
      )}

      {!fetching && logs.length === 0 && selectedIds.length === 1 && !error && (
        <p className="admin-muted">No attendance records for this range yet.</p>
      )}
    </div>
  );
}

/* ── Tab 5: Manual attendance — one entry can apply to multiple employees at once ── */
function ManualAttendanceTab({ employees, loading }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [date, setDate] = useState("");
  const [loginTime, setLoginTime] = useState("");
  const [logoutTime, setLogoutTime] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const canSubmit = selectedIds.length > 0 && date && loginTime && !submitting;

  const handleSubmit = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await mockManualAttendance({
        userIds: selectedIds,
        date,
        loginTime,
        logoutTime: logoutTime || null,
        note: note || null
      });
      setFeedback({ type: "success", text: `Manual attendance logged for ${selectedIds.length} employee(s).` });
      setSelectedIds([]);
      setLoginTime("");
      setLogoutTime("");
      setNote("");
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Could not save manual attendance." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Log manual attendance</h4>
      <p className="admin-copy-sm">
        For when someone couldn't clock in themselves — apply the same entry to one employee or several.
      </p>

      <div className="admin-field">
        <label className="admin-label">Employees</label>
        <EmployeePicker employees={employees} loading={loading} selected={selectedIds} onChange={setSelectedIds} multi />
      </div>

      <div className="admin-field">
        <label className="admin-label">Date</label>
        <input className="admin-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      <div className="admin-field admin-field-row">
        <div>
          <label className="admin-label">Login time</label>
          <input className="admin-input" type="time" value={loginTime} onChange={(e) => setLoginTime(e.target.value)} />
        </div>
        <div>
          <label className="admin-label">Logout time (optional)</label>
          <input className="admin-input" type="time" value={logoutTime} onChange={(e) => setLogoutTime(e.target.value)} />
        </div>
      </div>

      <div className="admin-field">
        <label className="admin-label">Note (optional)</label>
        <textarea
          className="admin-input admin-textarea"
          placeholder="e.g. Field visit, phone lost signal, forgot to clock in…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {feedback && (
        <p className={feedback.type === "success" ? "admin-success" : "admin-error-text"}>{feedback.text}</p>
      )}

      <button className="admin-btn admin-btn--primary" disabled={!canSubmit} onClick={handleSubmit}>
        {submitting ? "Saving…" : "Log attendance"}
      </button>
    </div>
  );
}

/* ── Styles: matches the punch-card screen's dark surface + amber accent palette ── */
const ADMIN_STYLES = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap');

.admin-view {
  --bg: #12151a;
  --surface: #1b1f27;
  --surface-raised: #232833;
  --border: rgba(255, 255, 255, 0.08);
  --text: #edeef2;
  --text-muted: #8b92a3;
  --amber: #f0a63d;
  --amber-dim: rgba(240, 166, 61, 0.18);
  --teal: #35d0b6;
  --teal-dim: rgba(53, 208, 182, 0.14);
  --red: #f0615c;
  --red-dim: rgba(240, 97, 92, 0.12);
  --font-body: 'Manrope', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', 'SFMono-Regular', monospace;

  padding: 18px 16px 40px;
  max-width: 460px;
  margin: 0 auto;
  background: var(--bg);
  font-family: var(--font-body);
  color: var(--text);
  min-height: 100%;
  box-sizing: border-box;
}
.admin-view *, .admin-view *::before, .admin-view *::after { box-sizing: border-box; }

.admin-topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 4px 20px;
}
.admin-topbar-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #1b1207;
  background: var(--amber);
  box-shadow: 0 0 14px var(--amber-dim);
  flex-shrink: 0;
}
.admin-topbar-title {
  display: block;
  font-size: 1.15em;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text);
}
.admin-topbar-sub {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.72em;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--amber);
  margin-top: 3px;
}

.admin-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 22px;
  margin-bottom: 16px;
}
.admin-section-title {
  margin: 0 0 4px;
  font-size: 1.05em;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text);
}
.admin-copy-sm { margin: 0 0 20px; font-size: 0.87em; color: var(--text-muted); line-height: 1.55; }

.admin-tabs {
  display: flex;
  gap: 4px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 4px;
  margin-bottom: 16px;
  overflow-x: auto;
}
.admin-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 10px 6px;
  border-radius: 12px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 0.78em;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.admin-tab:hover { color: var(--text); }
.admin-tab--active {
  background: var(--amber-dim);
  color: var(--amber);
}

.admin-segmented {
  display: flex;
  gap: 4px;
  background: var(--surface-raised);
  border: 1px solid var(--border);
  border-radius: 13px;
  padding: 4px;
  margin-bottom: 20px;
}
.admin-segment {
  flex: 1;
  padding: 10px 10px;
  border-radius: 10px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  font-size: 0.85em;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.admin-segment--active {
  background: var(--amber-dim);
  color: var(--amber);
}

.admin-field { margin-bottom: 20px; }
.admin-field-row { display: flex; gap: 12px; }
.admin-field-row > div { flex: 1; }
.admin-label {
  display: block;
  font-size: 0.75em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 8px;
}
.admin-input {
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  font-size: 0.95em;
  font-family: inherit;
  background: var(--surface-raised);
  color: var(--text);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.admin-input::placeholder { color: var(--text-muted); }
.admin-input:focus {
  outline: none;
  border-color: var(--amber);
  box-shadow: 0 0 0 3px var(--amber-dim);
}
.admin-input--compact { padding: 9px 11px; font-size: 0.85em; }
.admin-textarea { min-height: 76px; resize: vertical; font-family: inherit; }

.admin-picker { border: 1px solid var(--border); border-radius: 14px; overflow: hidden; background: var(--surface-raised); }
.admin-picker-list { max-height: 240px; overflow-y: auto; }
.admin-picker-row {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 13px;
  border-top: 1px solid var(--border);
  cursor: pointer;
  font-size: 0.9em;
  transition: background 0.12s ease;
}
.admin-picker-row:hover { background: rgba(255,255,255,0.03); }
.admin-picker-row--active { background: var(--amber-dim); }
.admin-picker-avatar {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.78em;
  font-weight: 700;
  font-family: var(--font-mono);
  color: var(--amber);
  background: var(--amber-dim);
}
.admin-picker-name { font-weight: 600; color: var(--text); }
.admin-picker-meta { margin-left: auto; color: var(--text-muted); font-size: 0.8em; font-family: var(--font-mono); }
.admin-selected-count {
  padding: 9px 13px;
  font-size: 0.78em;
  font-weight: 700;
  font-family: var(--font-mono);
  color: var(--amber);
  background: var(--amber-dim);
  border-top: 1px solid var(--border);
}

.admin-assigned-list { display: flex; flex-direction: column; gap: 10px; }
.admin-assigned-row {
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 13px;
  background: var(--surface-raised);
}
.admin-assigned-info { display: flex; align-items: center; gap: 11px; margin-bottom: 12px; }
.admin-assigned-contact { font-size: 0.8em; color: var(--text-muted); font-family: var(--font-mono); margin-top: 2px; }
.admin-assigned-controls { display: flex; gap: 8px; align-items: center; }
.admin-assigned-controls .admin-input--compact { flex: 1; }
.admin-assigned-current { margin: 8px 0 0; font-size: 0.78em; color: var(--text-muted); }
.admin-success--row, .admin-error-text--row { margin: 8px 0 0; padding: 7px 10px; font-size: 0.8em; }

.admin-chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-chip {
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-size: 0.85em;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.admin-chip:hover { border-color: var(--amber); }
.admin-chip--active {
  background: var(--amber);
  border-color: var(--amber);
  color: #1b1207;
}

.admin-btn {
  width: 100%;
  padding: 14px;
  border-radius: 13px;
  border: 1px solid transparent;
  font-size: 0.95em;
  font-weight: 700;
  cursor: pointer;
  font-family: inherit;
  transition: filter 0.15s ease, transform 0.05s ease;
}
.admin-btn--primary {
  background: var(--amber);
  color: #1b1207;
  box-shadow: 0 0 20px var(--amber-dim);
}
.admin-btn--primary:hover:not(:disabled) { filter: brightness(1.08); }
.admin-btn--primary:active:not(:disabled) { transform: translateY(1px); }
.admin-btn--primary:disabled {
  background: var(--surface-raised);
  border-color: var(--border);
  color: var(--text-muted);
  box-shadow: none;
  cursor: not-allowed;
}
.admin-btn--secondary {
  width: auto;
  background: transparent;
  border-color: var(--amber);
  color: var(--amber);
}
.admin-btn--secondary:hover:not(:disabled) { background: var(--amber-dim); }
.admin-btn--secondary:disabled {
  border-color: var(--border);
  color: var(--text-muted);
  cursor: not-allowed;
}
.admin-btn--compact { padding: 9px 14px; font-size: 0.82em; white-space: nowrap; }

.admin-muted { color: var(--text-muted); font-size: 0.88em; }
.admin-success {
  color: var(--teal);
  font-size: 0.88em;
  margin: 4px 0 12px;
  font-weight: 600;
  background: var(--teal-dim);
  border: 1px solid rgba(53, 208, 182, 0.3);
  padding: 9px 12px;
  border-radius: 10px;
}
.admin-error-text {
  color: var(--red);
  font-size: 0.88em;
  margin: 4px 0 12px;
  font-weight: 600;
  background: var(--red-dim);
  border: 1px solid rgba(240, 97, 92, 0.3);
  padding: 9px 12px;
  border-radius: 10px;
}
.admin-error p { color: var(--red); margin: 0; }

.admin-log-list { margin-top: 16px; display: flex; flex-direction: column; gap: 9px; }
.admin-log-row {
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--surface-raised);
}
.admin-log-date { font-weight: 700; font-size: 0.88em; color: var(--text); }
.admin-log-times { display: flex; gap: 16px; font-size: 0.83em; color: var(--text-muted); font-family: var(--font-mono); }
.admin-log-badge {
  align-self: flex-start;
  font-size: 0.72em;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
}
.admin-log-badge--ok { background: var(--teal-dim); color: var(--teal); }
.admin-log-badge--warn { background: var(--red-dim); color: var(--red); }

@media (max-width: 420px) {
  .admin-field-row { flex-direction: column; gap: 18px; }
  .admin-tab { font-size: 0.72em; padding: 9px 4px; }
  .admin-assigned-controls { flex-direction: column; align-items: stretch; }
  .admin-btn--secondary.admin-btn--compact { width: 100%; }
}
`;