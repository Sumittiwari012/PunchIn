import React, { useState, useEffect, useMemo } from "react";
import { Clock, CalendarOff, ClipboardList, PenLine, Users, ChevronDown } from "lucide-react";

/**
 * ── WIRED TO THE REAL API ────────────────────────────────────────────
 * - Employees: AdminController.GetOfficeEmployees (getOfficeEmployees())
 * - Shifts: ShiftController.GetAllShifts (getShifts())
 * - Assign a shift: AdminController.AssignEmployeeShift (assignEmployeeShift())
 * - Shift Assigned tab: AdminController.GetEmpShift (getEmpShift()) reads
 *   real data, and its Update button is wired to
 *   AdminController.UpdateEmpShift (updateEmployeeShift()).
 * - Weekly off tab: AdminController.GetWeeklyOff (getWeeklyOff()) reads
 *   real data, and its single Assign/Update button is wired to
 *   AdminController.AssignWeeklyOff (assignWeeklyOff()) for employees
 *   without a pattern yet, or AdminController.UpdateWeeklyOff
 *   (updateWeeklyOff()) for employees who already have one.
 * - Attendance tab: AttendanceController.GetAttendanceRange
 *   (getAttendanceRange()) — reads a single employee's log within an
 *   optional date range, including the lateLogin/earlyLogout/gpsVerified
 *   flags the backend now computes.
 *
 * Only manual attendance still goes through the small mock function in
 * the "MOCK DATA LAYER" block below — swap it out the same way once that
 * endpoint exists.
 * ──────────────────────────────────────────────────────────────────────
 */

// Base URL of the AttendanceProject API. Point this at your actual host
// (e.g. "https://localhost:5001/api/Admin" in dev), including protocol.
const API_BASE_URL = "https://punchin.runasp.net/api/Admin";

const MOCK_DELAY_MS = 500;
const delay = (ms = MOCK_DELAY_MS) => new Promise((resolve) => setTimeout(resolve, ms));

// Used only when no `user` prop is passed in, so this screen can be opened
// standalone for testing. Real usage should always pass a logged-in admin,
// including which office they administer and their own userId (used as
// reportingToUserId so we pull employees who report to them).
const DEFAULT_TEST_USER = { userId: 1, isAdmin: true, companyId: 1, officeId: 1 };

// Calls GET /api/Admin/GetOfficeEmployees?officeId=...&reportingToUserId=...
// and maps the response to { userId, userName, contactNumber, shiftId }.
// shiftId isn't returned by this endpoint yet, so it comes back null —
// the Shift Assigned tab will show these as "Unassigned" until a shift
// endpoint is wired in too.
async function getOfficeEmployees(officeId, reportingToUserId) {
  const url = `${API_BASE_URL}/GetOfficeEmployees?officeId=${encodeURIComponent(
    officeId
  )}&reportingToUserId=${encodeURIComponent(reportingToUserId)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });

  // The API returns 404 when the office doesn't exist OR when nobody
  // reports to this user in this office — treat both as "no employees"
  // rather than a hard error, so the picker just shows an empty state.
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    throw new Error(`Failed to load employees (${response.status}).`);
  }

  const data = await response.json();
  return (Array.isArray(data) ? data : []).map((e) => ({
    userId: e.id,
    userName: e.userName,
    contactNumber: e.mobileNumber,
    shiftId: e.shiftId ?? null
  }));
}

// Calls POST /api/Admin/AssignEmployeeShift with a single employee's
// assignment: { adminUserId, employeeUserId, shiftId, companyId, officeId,
// daysOfWeek }. daysOfWeek is a list of DayOfWeek's numeric values
// (Sunday=0 .. Saturday=6) — System.Text.Json serializes/deserializes
// enums as numbers by default unless the API adds a string converter.
// The endpoint itself only accepts one employee per call, so assigning
// several people loops this — see handleAssign in ShiftAssignTab.
async function assignEmployeeShift({ adminUserId, employeeUserId, shiftId, companyId, officeId, daysOfWeek }) {
  const response = await fetch(`${API_BASE_URL}/AssignEmployeeShift`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      adminUserId,
      employeeUserId,
      shiftId,
      companyId,
      officeId,
      daysOfWeek
    })
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body — fall through, response.ok is still checked below
  }

  if (!response.ok) {
    throw new Error(data?.message || `Failed to assign shift (${response.status}).`);
  }

  // The endpoint returns 200 even when the employee already has a shift
  // pattern (it declines to overwrite it) — surface that message so the
  // caller can tell "assigned" from "already assigned" apart.
  return {
    message: data?.message || "Shift assigned.",
    alreadyAssigned: /already assigned/i.test(data?.message || "")
  };
}

// Calls PUT /api/Admin/UpdateEmpShift with the same payload shape as
// AssignEmployeeShift — replaces whatever shift pattern rows the employee
// currently has with the given shift + day set. Used by the Shift Assigned
// tab's Update button, once an employee already has a pattern to update
// (UpdateEmpShift 404s if they don't — assign one first via AssignEmployeeShift).
async function updateEmployeeShift({ adminUserId, employeeUserId, shiftId, companyId, officeId, daysOfWeek }) {
  const response = await fetch(`${API_BASE_URL}/UpdateEmpShift`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      adminUserId,
      employeeUserId,
      shiftId,
      companyId,
      officeId,
      daysOfWeek
    })
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body — fall through, response.ok is still checked below
  }

  if (!response.ok) {
    throw new Error(data?.message || `Failed to update shift (${response.status}).`);
  }

  return { message: data?.message || "Shift updated." };
}

// Calls GET /api/Admin/GetEmpShift?officeId=... — returns every employee
// in the office who currently has a shift pattern, each with their
// shift(s) and the days-of-week that shift applies on. Maps
// AdminController.GetEmpShift's shape:
//   [{ userId, userName, mobileNumber, shifts: [{ shiftId, shiftName,
//      startTime, endTime, daysOfWeek: [0..6] }] }]
// into a Map<userId, { shiftId, shiftName, startTime, endTime, daysOfWeek }>
// keyed for quick lookup from the employee list. An employee only ends up
// with more than one entry in `shifts` if they somehow have rows on two
// different shifts — that's an edge case the backend allows for, but this
// UI only edits one shift + day-set per employee, so we just take the
// first one.
async function getEmpShift(officeId) {
  const url = `${API_BASE_URL}/GetEmpShift?officeId=${encodeURIComponent(officeId)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });

  // 404 means nobody in this office has a shift pattern yet — treat that
  // as "no assignments" rather than an error.
  if (response.status === 404) {
    return new Map();
  }
  if (!response.ok) {
    throw new Error(`Failed to load shift assignments (${response.status}).`);
  }

  const data = await response.json();
  const map = new Map();
  (Array.isArray(data) ? data : []).forEach((entry) => {
    const firstShift = Array.isArray(entry.shifts) ? entry.shifts[0] : null;
    if (!firstShift) return;
    map.set(entry.userId, {
      shiftId: firstShift.shiftId,
      shiftName: firstShift.shiftName,
      startTime: firstShift.startTime,
      endTime: firstShift.endTime,
      daysOfWeek: Array.isArray(firstShift.daysOfWeek) ? firstShift.daysOfWeek : []
    });
  });
  return map;
}

// Days available for the AssignEmployeeShift / UpdateEmpShift /
// AssignWeeklyOff / UpdateWeeklyOff forms, mapped to .NET's DayOfWeek
// numeric values (Sunday=0 .. Saturday=6) — shared by the shift tabs and
// the weekly off tab since both DTOs use the same convention.
const SHIFT_DAY_OPTIONS = [
  { label: "Sun", value: 0 },
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 }
];

// Base URL of the Shift controller. Same host as the Admin controller,
// different route segment.
const SHIFT_API_BASE_URL = "https://punchin.runasp.net/api/Shift";

// Calls GET /api/Shift/GetAllShifts?companyId=... and maps MShift's
// { id, shiftName, startTime, endTime, companyId } (as serialized by
// System.Text.Json's default camelCase policy) to the UI's shift shape
// { id, name, startTime, endTime }. TimeSpan serializes as "HH:mm:ss",
// trimmed here to "HH:mm" to match what the rest of the UI expects.
async function getShifts(companyId) {
  const url = `${SHIFT_API_BASE_URL}/GetAllShifts?companyId=${encodeURIComponent(companyId)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });

  if (!response.ok) {
    throw new Error(`Failed to load shifts (${response.status}).`);
  }

  const data = await response.json();
  return (Array.isArray(data) ? data : []).map((s) => ({
    id: s.id,
    name: s.shiftName,
    startTime: (s.startTime || "").slice(0, 5),
    endTime: (s.endTime || "").slice(0, 5)
  }));
}

// Calls GET /api/Admin/GetWeeklyOff?officeId=... — returns every employee
// in the office who currently has a weekly-off pattern, each with the
// days they're off. Maps AdminController.GetWeeklyOff's shape:
//   [{ userId, userName, mobileNumber, weekOffDays: [0..6] }]
// into a Map<userId, weekOffDays[]> keyed for quick lookup from the
// employee list — same lookup pattern as getEmpShift() above, just
// without the per-shift grouping since weekly off has no shift to key on.
async function getWeeklyOff(officeId) {
  const url = `${API_BASE_URL}/GetWeeklyOff?officeId=${encodeURIComponent(officeId)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });

  // 404 means nobody in this office has a weekly-off pattern yet — treat
  // that as "no assignments" rather than an error.
  if (response.status === 404) {
    return new Map();
  }
  if (!response.ok) {
    throw new Error(`Failed to load weekly off data (${response.status}).`);
  }

  const data = await response.json();
  const map = new Map();
  (Array.isArray(data) ? data : []).forEach((entry) => {
    map.set(entry.userId, Array.isArray(entry.weekOffDays) ? entry.weekOffDays : []);
  });
  return map;
}

// Calls POST /api/Admin/AssignWeeklyOff with a single employee's standing
// weekly-off pattern: { adminUserId, employeeUserId, companyId,
// weekOffDays }. weekOffDays is a list of DayOfWeek's numeric values
// (Sunday=0 .. Saturday=6) — same convention as daysOfWeek above. The
// endpoint declines to overwrite an existing pattern (returns 200 with an
// "already has a weekly off pattern" message instead) — surfaced here as
// alreadyAssigned so the caller can flip that row over to Update.
async function assignWeeklyOff({ adminUserId, employeeUserId, companyId, weekOffDays }) {
  const response = await fetch(`${API_BASE_URL}/AssignWeeklyOff`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ adminUserId, employeeUserId, companyId, weekOffDays })
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body — fall through, response.ok is still checked below
  }

  if (!response.ok) {
    throw new Error(data?.message || `Failed to set weekly off (${response.status}).`);
  }

  return {
    message: data?.message || "Weekly off set.",
    alreadyAssigned: /already has a weekly off pattern/i.test(data?.message || "")
  };
}

// Calls PUT /api/Admin/UpdateWeeklyOff with the same payload shape as
// AssignWeeklyOff — replaces whatever weekly-off rows the employee
// currently has with the given day set. UpdateWeeklyOff 404s if the
// employee has no existing pattern — assign one first via AssignWeeklyOff.
async function updateWeeklyOff({ adminUserId, employeeUserId, companyId, weekOffDays }) {
  const response = await fetch(`${API_BASE_URL}/UpdateWeeklyOff`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ adminUserId, employeeUserId, companyId, weekOffDays })
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body — fall through, response.ok is still checked below
  }

  if (!response.ok) {
    throw new Error(data?.message || `Failed to update weekly off (${response.status}).`);
  }

  return { message: data?.message || "Weekly off updated." };
}

// Base URL of the Attendance controller. Same host, different route
// segment — same convention as SHIFT_API_BASE_URL above.
const ATTENDANCE_API_BASE_URL = "https://punchin.runasp.net/api/Attendance";

// Calls GET /api/Attendance/GetAttendanceRange?userId=...&fromDate=...&toDate=...
// and returns the raw array of logs — already in the shape the table
// below expects: { id, loginDateTime, logoutDateTime, gpsVerified,
// lateLogin, earlyLogout, ... }. fromDate/toDate are optional (both
// inclusive of the whole day on the backend); omitted here whenever the
// picker's date fields are left blank, in which case the endpoint just
// returns the employee's full history.
async function getAttendanceRange({ userId, fromDate, toDate }) {
  const params = new URLSearchParams({ userId: String(userId) });
  if (fromDate) params.set("fromDate", fromDate);
  if (toDate) params.set("toDate", toDate);

  const url = `${ATTENDANCE_API_BASE_URL}/GetAttendanceRange?${params.toString()}`;

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" }
  });

  if (!response.ok) {
    throw new Error(`Failed to load attendance (${response.status}).`);
  }

  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

// ── MOCK DATA LAYER — swap this body out for a real fetch call later ──
// (Everything else — employees, shifts, weekly off, and attendance — is
// real now; see the functions above.)

async function mockManualAttendance({ userIds, date, loginTime, logoutTime, note }) {
  await delay();
  console.log("[mock] ManualAttendance", { userIds, date, loginTime, logoutTime, note });
  return { message: "Manual attendance logged (mock)." };
}

const TABS = [
  { id: "shift", label: "Shifts", icon: Clock },
  { id: "assigned", label: "Assigned", icon: Users },
  { id: "override", label: "Weekly off", icon: CalendarOff },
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

  // Employees who report to this admin, within the office they administer.
  const reloadEmployees = () => {
    setEmployeesLoading(true);
    setEmployeesError("");
    return getOfficeEmployees(effectiveUser.officeId, effectiveUser.userId)
      .then((data) => setEmployees(data))
      .catch((err) => setEmployeesError(err.message || "Could not load employees."))
      .finally(() => setEmployeesLoading(false));
  };

  useEffect(() => {
    let cancelled = false;
    setEmployeesLoading(true);
    setEmployeesError("");
    getOfficeEmployees(effectiveUser.officeId, effectiveUser.userId)
      .then((data) => {
        if (!cancelled) setEmployees(data);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveUser.officeId, effectiveUser.userId]);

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
            <ShiftAssignTab
              employees={employees}
              loading={employeesLoading}
              onAssigned={reloadEmployees}
              companyId={effectiveUser.companyId}
              officeId={effectiveUser.officeId}
              adminUserId={effectiveUser.userId}
            />
          )}
          {activeTab === "assigned" && (
            <ShiftAssignedTab
              employees={employees}
              loading={employeesLoading}
              companyId={effectiveUser.companyId}
              officeId={effectiveUser.officeId}
              adminUserId={effectiveUser.userId}
            />
          )}
          {activeTab === "override" && (
            <WeeklyOffTab
              employees={employees}
              loading={employeesLoading}
              companyId={effectiveUser.companyId}
              officeId={effectiveUser.officeId}
              adminUserId={effectiveUser.userId}
            />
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

/* ── Tab 1: Assign Shift (one or many employees → one shift + days) ── */
function ShiftAssignTab({ employees, loading, onAssigned, companyId, officeId, adminUserId }) {
  const [shifts, setShifts] = useState([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [shiftsError, setShiftsError] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [shiftId, setShiftId] = useState("");
  const [selectedDays, setSelectedDays] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setShiftsLoading(true);
    setShiftsError("");
    getShifts(companyId)
      .then((data) => {
        if (!cancelled) setShifts(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setShifts([]);
          setShiftsError(err.message || "Could not load shifts.");
        }
      })
      .finally(() => {
        if (!cancelled) setShiftsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const toggleDay = (value) => {
    setSelectedDays((prev) => (prev.includes(value) ? prev.filter((d) => d !== value) : [...prev, value]));
  };

  const canSubmit = selectedIds.length > 0 && shiftId && selectedDays.length > 0 && !submitting;

  const handleAssign = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      // The endpoint assigns one employee at a time, so fan out a call
      // per selected employee and tally the outcomes.
      const results = await Promise.allSettled(
        selectedIds.map((employeeUserId) =>
          assignEmployeeShift({
            adminUserId,
            employeeUserId,
            shiftId: Number(shiftId),
            companyId,
            officeId,
            daysOfWeek: selectedDays
          })
        )
      );

      const assignedCount = results.filter((r) => r.status === "fulfilled" && !r.value.alreadyAssigned).length;
      const alreadyAssignedCount = results.filter((r) => r.status === "fulfilled" && r.value.alreadyAssigned).length;
      const failedCount = results.filter((r) => r.status === "rejected").length;

      const parts = [];
      if (assignedCount > 0) parts.push(`Shift assigned to ${assignedCount} employee(s).`);
      if (alreadyAssignedCount > 0) parts.push(`${alreadyAssignedCount} already had a shift assigned — update it from the Assigned tab instead.`);
      if (failedCount > 0) parts.push(`${failedCount} failed.`);

      setFeedback({
        type: failedCount > 0 && assignedCount === 0 ? "error" : "success",
        text: parts.join(" ")
      });

      if (assignedCount > 0) {
        setSelectedIds([]);
        setShiftId("");
        setSelectedDays([]);
        onAssigned?.();
      }
    } catch (err) {
      setFeedback({ type: "error", text: err.message || "Could not assign shift." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Assign a shift</h4>
      <p className="admin-copy-sm">Pick one or more employees, choose a shift, and the days it applies.</p>

      <div className="admin-field">
        <label className="admin-label">Employees</label>
        <EmployeePicker employees={employees} loading={loading} selected={selectedIds} onChange={setSelectedIds} multi />
      </div>

      <div className="admin-field">
        <label className="admin-label">Shift</label>
        {shiftsLoading ? (
          <p className="admin-muted">Loading shifts…</p>
        ) : shiftsError ? (
          <p className="admin-error-text">{shiftsError}</p>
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
        <label className="admin-label">Days this shift applies</label>
        <div className="admin-chip-row">
          {SHIFT_DAY_OPTIONS.map((d) => (
            <button
              key={d.value}
              type="button"
              className={`admin-chip ${selectedDays.includes(d.value) ? "admin-chip--active" : ""}`}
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

      <button className="admin-btn admin-btn--primary" disabled={!canSubmit} onClick={handleAssign}>
        {submitting ? "Assigning…" : "Assign shift"}
      </button>
    </div>
  );
}

/* ── Tab 2: Shift Assigned — click an employee to see their full shift +
   day pattern, pulled from GetEmpShift. Editing lights up the Update
   button, which calls AdminController.UpdateEmpShift to persist the new
   shift + day set for that employee. ── */
function ShiftAssignedTab({ employees, loading, companyId, officeId, adminUserId }) {
  const [shifts, setShifts] = useState([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);
  const [shiftsError, setShiftsError] = useState("");

  // assignments: Map<userId, { shiftId, shiftName, startTime, endTime, daysOfWeek }>
  // for every employee GetEmpShift returned as currently having a pattern.
  // Employees not in this map simply have no shift assigned yet.
  const [assignments, setAssignments] = useState(new Map());
  const [assignmentsLoading, setAssignmentsLoading] = useState(true);
  const [assignmentsError, setAssignmentsError] = useState("");

  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  // original[userId] = { shiftId, daysOfWeek } as loaded from the API —
  // the baseline the dirty-check compares against.
  // draft[userId]    = { shiftId, daysOfWeek } as currently edited in the panel.
  const [original, setOriginal] = useState({});
  const [draft, setDraft] = useState({});

  // userId of the row currently mid-save, and any per-row success/error
  // message from the last update attempt for that employee.
  const [updatingId, setUpdatingId] = useState(null);
  const [rowFeedback, setRowFeedback] = useState({});

  useEffect(() => {
    let cancelled = false;
    setShiftsLoading(true);
    setShiftsError("");
    getShifts(companyId)
      .then((data) => {
        if (!cancelled) setShifts(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setShifts([]);
          setShiftsError(err.message || "Could not load shifts.");
        }
      })
      .finally(() => {
        if (!cancelled) setShiftsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  useEffect(() => {
    let cancelled = false;
    setAssignmentsLoading(true);
    setAssignmentsError("");
    getEmpShift(officeId)
      .then((map) => {
        if (cancelled) return;
        setAssignments(map);
        // Seed original/draft for every employee up front, from whatever
        // GetEmpShift returned (or "unassigned" if they weren't in it).
        const nextOriginal = {};
        employees.forEach((emp) => {
          const a = map.get(emp.userId);
          nextOriginal[emp.userId] = a
            ? { shiftId: a.shiftId, daysOfWeek: a.daysOfWeek }
            : { shiftId: null, daysOfWeek: [] };
        });
        setOriginal(nextOriginal);
        setDraft(nextOriginal);
      })
      .catch((err) => {
        if (!cancelled) setAssignmentsError(err.message || "Could not load shift assignments.");
      })
      .finally(() => {
        if (!cancelled) setAssignmentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [officeId, employees]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.userName?.toLowerCase().includes(q) || e.contactNumber?.toLowerCase().includes(q)
    );
  }, [employees, query]);

  const handleRowClick = (emp) => {
    setExpandedId((prev) => (prev === emp.userId ? null : emp.userId));
  };

  const setDraftShift = (userId, value) => {
    setDraft((prev) => ({
      ...prev,
      [userId]: { ...prev[userId], shiftId: value === "" ? null : Number(value) }
    }));
  };

  const toggleDraftDay = (userId, day) => {
    setDraft((prev) => {
      const current = prev[userId]?.daysOfWeek || [];
      const daysOfWeek = current.includes(day) ? current.filter((d) => d !== day) : [...current, day];
      return { ...prev, [userId]: { ...prev[userId], daysOfWeek } };
    });
  };

  const sameDays = (a = [], b = []) => a.length === b.length && [...a].sort().join(",") === [...b].sort().join(",");

  const isDirty = (userId) => {
    const o = original[userId];
    const d = draft[userId];
    if (!o || !d) return false;
    return o.shiftId !== d.shiftId || !sameDays(o.daysOfWeek, d.daysOfWeek);
  };

  // Calls AdminController.UpdateEmpShift with this employee's current
  // draft (shift + days), then syncs the local baseline and the collapsed
  // row's summary so the UI reflects what was just saved without needing
  // a full refetch.
  const handleUpdate = async (emp) => {
    const d = draft[emp.userId];
    if (!d) return;

    setUpdatingId(emp.userId);
    setRowFeedback((prev) => ({ ...prev, [emp.userId]: null }));

    try {
      await updateEmployeeShift({
        adminUserId,
        employeeUserId: emp.userId,
        shiftId: d.shiftId,
        companyId,
        officeId,
        daysOfWeek: d.daysOfWeek
      });

      setOriginal((prev) => ({
        ...prev,
        [emp.userId]: { shiftId: d.shiftId, daysOfWeek: d.daysOfWeek }
      }));

      setAssignments((prev) => {
        const next = new Map(prev);
        const shiftMeta = shifts.find((s) => s.id === d.shiftId);
        if (shiftMeta) {
          next.set(emp.userId, {
            shiftId: shiftMeta.id,
            shiftName: shiftMeta.name,
            startTime: shiftMeta.startTime,
            endTime: shiftMeta.endTime,
            daysOfWeek: d.daysOfWeek
          });
        }
        return next;
      });

      setRowFeedback((prev) => ({
        ...prev,
        [emp.userId]: { type: "success", text: "Shift updated." }
      }));
    } catch (err) {
      setRowFeedback((prev) => ({
        ...prev,
        [emp.userId]: { type: "error", text: err.message || "Could not update shift." }
      }));
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading || shiftsLoading || assignmentsLoading) {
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
      <p className="admin-copy-sm">Tap an employee to see their shift and duty days, and edit them here.</p>

      {(shiftsError || assignmentsError) && (
        <p className="admin-error-text">{shiftsError || assignmentsError}</p>
      )}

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
            const isOpen = expandedId === emp.userId;
            const current = assignments.get(emp.userId);
            const d = draft[emp.userId];
            const dirty = isDirty(emp.userId);
            const isSaving = updatingId === emp.userId;
            const feedback = rowFeedback[emp.userId];
            // Needs a real shift and at least one day selected before the
            // API call is worth making — UpdateEmpShift 400s otherwise.
            const canUpdate = dirty && !!d?.shiftId && (d?.daysOfWeek?.length || 0) > 0 && !isSaving;

            return (
              <div key={emp.userId} className={`admin-assigned-row ${isOpen ? "admin-assigned-row--open" : ""}`}>
                <button
                  type="button"
                  className="admin-assigned-summary"
                  aria-expanded={isOpen}
                  onClick={() => handleRowClick(emp)}
                >
                  <span className="admin-picker-avatar">{(emp.userName || "?").charAt(0)}</span>
                  <div className="admin-assigned-summary-text">
                    <div className="admin-picker-name">{emp.userName}</div>
                    <div className="admin-assigned-contact">{current ? current.shiftName : "Unassigned"}</div>
                  </div>
                  <ChevronDown size={16} strokeWidth={2.25} className="admin-assigned-chevron" />
                </button>

                {isOpen && d && (
                  <div className="admin-assigned-detail">
                    <div className="admin-field">
                      <label className="admin-label">Shift</label>
                      <select
                        className="admin-input admin-input--compact"
                        value={d.shiftId ?? ""}
                        onChange={(e) => setDraftShift(emp.userId, e.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.startTime}–{s.endTime})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="admin-field admin-field--tight">
                      <label className="admin-label">On duty</label>
                      <div className="admin-chip-row">
                        {SHIFT_DAY_OPTIONS.map((day) => (
                          <button
                            key={day.value}
                            type="button"
                            className={`admin-chip ${d.daysOfWeek?.includes(day.value) ? "admin-chip--active" : ""}`}
                            onClick={() => toggleDraftDay(emp.userId, day.value)}
                          >
                            {day.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {feedback && (
                      <p className={feedback.type === "success" ? "admin-success" : "admin-error-text"}>
                        {feedback.text}
                      </p>
                    )}

                    <button
                      className="admin-btn admin-btn--primary admin-btn--compact-full"
                      disabled={!canUpdate}
                      onClick={() => handleUpdate(emp)}
                    >
                      {isSaving ? "Updating…" : "Update"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Tab 3: Weekly off — a standing weekly pattern per employee. One
   single section handles both first-time assignment and editing an
   existing pattern: expand an employee, set the days they're off, and
   the button switches between "Assign" and "Update" — calling
   AdminController.AssignWeeklyOff or AdminController.UpdateWeeklyOff
   depending on whether GetWeeklyOff already returned a pattern for them.
   This mirrors the Assign/Update split the backend enforces (Assign
   declines to overwrite, Update 404s with nothing to update) without
   needing two separate tabs the way shifts do. ── */
function WeeklyOffTab({ employees, loading, companyId, officeId, adminUserId }) {
  // weekOffMap: Map<userId, weekOffDays[]> for every employee GetWeeklyOff
  // returned as currently having a pattern. Employees not in this map
  // simply have no weekly off set yet.
  const [weekOffMap, setWeekOffMap] = useState(new Map());
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState("");

  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  // hasExisting[userId] = whether GetWeeklyOff returned a pattern for this
  // employee (drives Assign vs Update). draft[userId] = the days currently
  // being edited in the panel.
  const [hasExisting, setHasExisting] = useState({});
  const [draft, setDraft] = useState({});

  const [savingId, setSavingId] = useState(null);
  const [rowFeedback, setRowFeedback] = useState({});

  useEffect(() => {
    let cancelled = false;
    setMapLoading(true);
    setMapError("");
    getWeeklyOff(officeId)
      .then((map) => {
        if (cancelled) return;
        setWeekOffMap(map);
        // Seed hasExisting/draft for every employee up front, from
        // whatever GetWeeklyOff returned (or "no pattern" if absent).
        const nextExisting = {};
        const nextDraft = {};
        employees.forEach((emp) => {
          nextExisting[emp.userId] = map.has(emp.userId);
          nextDraft[emp.userId] = map.get(emp.userId) || [];
        });
        setHasExisting(nextExisting);
        setDraft(nextDraft);
      })
      .catch((err) => {
        if (!cancelled) setMapError(err.message || "Could not load weekly off data.");
      })
      .finally(() => {
        if (!cancelled) setMapLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [officeId, employees]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.userName?.toLowerCase().includes(q) || e.contactNumber?.toLowerCase().includes(q)
    );
  }, [employees, query]);

  const handleRowClick = (emp) => {
    setExpandedId((prev) => (prev === emp.userId ? null : emp.userId));
  };

  const toggleDraftDay = (userId, day) => {
    setDraft((prev) => {
      const current = prev[userId] || [];
      const next = current.includes(day) ? current.filter((d) => d !== day) : [...current, day];
      return { ...prev, [userId]: next };
    });
  };

  const sameDays = (a = [], b = []) => a.length === b.length && [...a].sort().join(",") === [...b].sort().join(",");

  const isDirty = (userId) => !sameDays(weekOffMap.get(userId) || [], draft[userId] || []);

  // Calls AssignWeeklyOff for employees GetWeeklyOff never returned, or
  // UpdateWeeklyOff for employees who already have a pattern — same
  // atomic-replace behavior UpdateEmpShift uses, just for weekly off rows.
  const handleSave = async (emp) => {
    const days = draft[emp.userId] || [];
    if (!days.length) return;

    setSavingId(emp.userId);
    setRowFeedback((prev) => ({ ...prev, [emp.userId]: null }));

    try {
      let message;
      if (hasExisting[emp.userId]) {
        const result = await updateWeeklyOff({
          adminUserId,
          employeeUserId: emp.userId,
          companyId,
          weekOffDays: days
        });
        message = result.message;
      } else {
        const result = await assignWeeklyOff({
          adminUserId,
          employeeUserId: emp.userId,
          companyId,
          weekOffDays: days
        });
        message = result.message;
        // Turns out this employee already had a pattern (e.g. set in
        // another session) — flip the row over to Update instead of
        // leaving it stuck retrying Assign, but don't claim it saved.
        if (result.alreadyAssigned) {
          setHasExisting((prev) => ({ ...prev, [emp.userId]: true }));
          setRowFeedback((prev) => ({ ...prev, [emp.userId]: { type: "error", text: message } }));
          return;
        }
      }

      setWeekOffMap((prev) => {
        const next = new Map(prev);
        next.set(emp.userId, days);
        return next;
      });
      setHasExisting((prev) => ({ ...prev, [emp.userId]: true }));
      setRowFeedback((prev) => ({ ...prev, [emp.userId]: { type: "success", text: message } }));
    } catch (err) {
      setRowFeedback((prev) => ({
        ...prev,
        [emp.userId]: { type: "error", text: err.message || "Could not save weekly off." }
      }));
    } finally {
      setSavingId(null);
    }
  };

  if (loading || mapLoading) {
    return (
      <div className="admin-card">
        <h4 className="admin-section-title">Weekly off</h4>
        <p className="admin-muted">Loading…</p>
      </div>
    );
  }

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Weekly off</h4>
      <p className="admin-copy-sm">
        Tap an employee to set the days they're off every week — this repeats automatically.
      </p>

      {mapError && <p className="admin-error-text">{mapError}</p>}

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
            const isOpen = expandedId === emp.userId;
            const currentDays = weekOffMap.get(emp.userId) || [];
            const days = draft[emp.userId] || [];
            const isExisting = hasExisting[emp.userId];
            const dirty = isDirty(emp.userId);
            const isSaving = savingId === emp.userId;
            const feedback = rowFeedback[emp.userId];
            // For a brand-new pattern any non-empty selection is worth
            // submitting; for an existing one it also has to have
            // actually changed — same "don't call the API for nothing"
            // guard the shift tabs use.
            const canSave = days.length > 0 && !isSaving && (!isExisting || dirty);

            return (
              <div key={emp.userId} className={`admin-assigned-row ${isOpen ? "admin-assigned-row--open" : ""}`}>
                <button
                  type="button"
                  className="admin-assigned-summary"
                  aria-expanded={isOpen}
                  onClick={() => handleRowClick(emp)}
                >
                  <span className="admin-picker-avatar">{(emp.userName || "?").charAt(0)}</span>
                  <div className="admin-assigned-summary-text">
                    <div className="admin-picker-name">{emp.userName}</div>
                    <div className="admin-assigned-contact">
                      {currentDays.length
                        ? currentDays
                            .slice()
                            .sort((a, b) => a - b)
                            .map((d) => SHIFT_DAY_OPTIONS.find((o) => o.value === d)?.label || d)
                            .join(", ")
                        : "No weekly off set"}
                    </div>
                  </div>
                  <ChevronDown size={16} strokeWidth={2.25} className="admin-assigned-chevron" />
                </button>

                {isOpen && (
                  <div className="admin-assigned-detail">
                    <div className="admin-field admin-field--tight">
                      <label className="admin-label">Off every week on</label>
                      <div className="admin-chip-row">
                        {SHIFT_DAY_OPTIONS.map((day) => (
                          <button
                            key={day.value}
                            type="button"
                            className={`admin-chip ${days.includes(day.value) ? "admin-chip--active" : ""}`}
                            onClick={() => toggleDraftDay(emp.userId, day.value)}
                          >
                            {day.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {feedback && (
                      <p className={feedback.type === "success" ? "admin-success" : "admin-error-text"}>
                        {feedback.text}
                      </p>
                    )}

                    <button
                      className="admin-btn admin-btn--primary admin-btn--compact-full"
                      disabled={!canSave}
                      onClick={() => handleSave(emp)}
                    >
                      {isSaving ? "Saving…" : isExisting ? "Update" : "Assign"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Tab 4: Attendance tracking — pick an employee + range, see their log
   in the same date / punch-in / punch-out table shape as EmployeeHome,
   including the late-login / early-logout / GPS badges the backend now
   returns. Wired to AttendanceController.GetAttendanceRange. ── */
function AttendanceTab({ employees, loading }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [logs, setLogs] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const canFetch = selectedIds.length === 1 && !fetching;

  const handleFetch = async () => {
    setFetching(true);
    setError("");
    try {
      const data = await getAttendanceRange({ userId: selectedIds[0], fromDate, toDate });
      setLogs(data);
      setHasSearched(true);
    } catch (err) {
      setError(err.message || "Could not load attendance.");
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="admin-card">
      <h4 className="admin-section-title">Track attendance</h4>
      <p className="admin-copy-sm">Pick an employee and, optionally, a date range to see their clock-in history.</p>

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
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Punch in</th>
                <th>Punch out</th>
                <th>GPS</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDate(log.loginDateTime)}</td>
                  <td>
                    {formatTime(log.loginDateTime)}
                    {log.lateLogin && <span className="admin-table-badge admin-table-badge--late">Late</span>}
                  </td>
                  <td>
                    {log.logoutDateTime ? formatTime(log.logoutDateTime) : "Still clocked in"}
                    {log.earlyLogout && <span className="admin-table-badge admin-table-badge--early">Early</span>}
                  </td>
                  <td>
                    <span className={`admin-log-badge ${log.gpsVerified ? "admin-log-badge--ok" : "admin-log-badge--warn"}`}>
                      {log.gpsVerified ? "Verified" : "Not verified"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!fetching && hasSearched && logs.length === 0 && !error && (
        <p className="admin-muted">No attendance records for this range.</p>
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
  background: var(--surface-raised);
  overflow: hidden;
  transition: border-color 0.15s ease;
}
.admin-assigned-row--open { border-color: rgba(240, 166, 61, 0.35); }
.admin-assigned-summary {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 13px;
  border: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}
.admin-assigned-summary-text { flex: 1; min-width: 0; }
.admin-assigned-contact { font-size: 0.8em; color: var(--text-muted); font-family: var(--font-mono); margin-top: 2px; }
.admin-assigned-chevron {
  flex-shrink: 0;
  color: var(--text-muted);
  transition: transform 0.18s ease, color 0.18s ease;
}
.admin-assigned-row--open .admin-assigned-chevron { transform: rotate(180deg); color: var(--amber); }
.admin-assigned-detail {
  padding: 4px 13px 16px;
  border-top: 1px solid var(--border);
  padding-top: 14px;
}
.admin-field--tight { margin-bottom: 16px; }
.admin-btn--compact-full { padding: 11px; font-size: 0.88em; }
.admin-success--row, .admin-error-text--row { margin: 0 0 12px; padding: 7px 10px; font-size: 0.8em; }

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

.admin-table-wrap {
  margin-top: 16px;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface-raised);
}
.admin-table {
  width: 100%;
  min-width: 460px;
  border-collapse: collapse;
  font-size: 0.85em;
}
.admin-table th, .admin-table td {
  padding: 10px 13px;
  text-align: left;
  white-space: nowrap;
}
.admin-table thead th {
  font-size: 0.72em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
}
.admin-table tbody tr:not(:last-child) td { border-bottom: 1px solid var(--border); }
.admin-table tbody tr:hover { background: rgba(255,255,255,0.03); }
.admin-table-badge {
  display: inline-block;
  font-size: 0.68em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 2px 7px;
  border-radius: 999px;
  margin-left: 6px;
  vertical-align: middle;
}
.admin-table-badge--late {
  color: var(--amber);
  background: var(--amber-dim);
  border: 1px solid rgba(240, 166, 61, 0.35);
}
.admin-table-badge--early {
  color: var(--red);
  background: var(--red-dim);
  border: 1px solid rgba(240, 97, 92, 0.3);
}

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