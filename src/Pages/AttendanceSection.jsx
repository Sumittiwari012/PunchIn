import React, { useState, useEffect } from "react";
import axios from "axios";

const ADMIN_API_BASE = "https://punchin.runasp.net/api/Admin";
const ATTENDANCE_API_BASE = "https://punchin.runasp.net/api/Attendance";

// Employee attendance lookup:
//   1. Admin picks an office (offices come from the same list CompanyDashboard
//      already fetched — passed in as a prop, no extra call needed).
//   2. Employees for that office are fetched via AdminController's new
//      dedicated GetEmployeesByOffice?officeId=X endpoint (returns every
//      employee mapped to the office, regardless of who they report to).
//   3. Admin picks an employee + optional date range, and attendance is
//      fetched via AttendanceController's GetAttendanceRange (or
//      GetAttendance when no dates are chosen, which is the same endpoint's
//      "return full history" behavior with fromDate/toDate omitted).
export default function AttendanceSection({ companyId, offices }) {
  const [selectedOfficeId, setSelectedOfficeId] = useState("");
  const [officeEmployees, setOfficeEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeesError, setEmployeesError] = useState("");

  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [attendance, setAttendance] = useState([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  // ── Offices come from the parent (already fetched once for the whole
  // dashboard) — no local fetch needed here, `offices` is used directly below.

  useEffect(() => {
    // Reset downstream state whenever the office changes
    setSelectedEmployeeId("");
    setOfficeEmployees([]);
    setAttendance([]);
    setHasSearched(false);
    setAttendanceError("");

    if (!selectedOfficeId) return;

    const fetchOfficeEmployees = async () => {
      try {
        setEmployeesLoading(true);
        setEmployeesError("");
        const response = await axios.get(`${ADMIN_API_BASE}/GetEmployeesByOffice`, {
          params: { officeId: selectedOfficeId },
        });
        setOfficeEmployees(response.data || []);
      } catch (err) {
        setOfficeEmployees([]);
        setEmployeesError(
          err.response?.data?.message || "Unable to load employees for this office."
        );
      } finally {
        setEmployeesLoading(false);
      }
    };

    fetchOfficeEmployees();
  }, [selectedOfficeId]);

  const handleFetchAttendance = async (e) => {
    e.preventDefault();
    if (!selectedEmployeeId) return;

    if (fromDate && toDate && fromDate > toDate) {
      setAttendanceError("From date must be on or before to date.");
      return;
    }

    try {
      setAttendanceLoading(true);
      setAttendanceError("");
      setHasSearched(true);

      // GetAttendanceRange with both dates omitted behaves the same as
      // GetAttendance (full history), so this one call covers both cases.
      const response = await axios.get(`${ATTENDANCE_API_BASE}/GetAttendanceRange`, {
        params: {
          userId: selectedEmployeeId,
          ...(fromDate ? { fromDate } : {}),
          ...(toDate ? { toDate } : {}),
        },
      });
      setAttendance(response.data || []);
    } catch (err) {
      setAttendance([]);
      setAttendanceError(
        err.response?.data?.message || "Unable to load attendance for this employee."
      );
    } finally {
      setAttendanceLoading(false);
    }
  };

  const formatDateTime = (value) => {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="panel">
      <div className="form-card">
        <div className="form-card-header">
          <h3>Employee Attendance</h3>
        </div>

        <form onSubmit={handleFetchAttendance}>
          <div className="form-group">
            <label className="form-label">Office</label>
            <select
              className="form-select"
              value={selectedOfficeId}
              onChange={(e) => setSelectedOfficeId(e.target.value)}
            >
              <option value="">Select an office</option>
              {offices.map((office) => (
                <option key={office.id} value={office.id}>
                  {office.officeName}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Employee</label>
            <select
              className="form-select"
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              disabled={!selectedOfficeId || employeesLoading || officeEmployees.length === 0}
            >
              <option value="">
                {!selectedOfficeId
                  ? "Select an office first"
                  : employeesLoading
                  ? "Loading employees..."
                  : officeEmployees.length === 0
                  ? "No employees found"
                  : "Select an employee"}
              </option>
              {officeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.userName} {emp.mobileNumber ? `(${emp.mobileNumber})` : ""}
                </option>
              ))}
            </select>
            {employeesError && (
              <div style={{ color: "#fca5a5", fontSize: 13, marginTop: 6 }}>
                {employeesError}
              </div>
            )}
          </div>

          <div className="row-2">
            <div className="form-group">
              <label className="form-label">From date</label>
              <input
                type="date"
                className="form-input"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">To date</label>
              <input
                type="date"
                className="form-input"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="submit-btn"
            disabled={!selectedEmployeeId || attendanceLoading}
          >
            {attendanceLoading ? "Loading..." : "Get Attendance"}
          </button>
        </form>
      </div>

      <div className="list-card">
        <style>{`
          .attendance-table-wrap {
            overflow-x: auto;
          }
          .attendance-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 13px;
          }
          .attendance-table th {
            text-align: left;
            color: #94a3b8;
            font-weight: 600;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.03em;
            padding: 8px 12px;
            border-bottom: 1px solid #334155;
            white-space: nowrap;
          }
          .attendance-table td {
            padding: 12px;
            border-bottom: 1px solid #1e293b;
            color: #f8fafc;
            vertical-align: top;
            white-space: nowrap;
          }
          .attendance-table tr:last-child td {
            border-bottom: none;
          }
          .attendance-table tr:hover td {
            background-color: rgba(79, 70, 229, 0.06);
          }
          .attendance-status {
            display: inline-block;
            padding: 3px 9px;
            border-radius: 9999px;
            font-size: 11px;
            font-weight: 600;
          }
          .attendance-status.on-time {
            color: #86efac;
            background-color: rgba(34, 197, 94, 0.1);
            border: 1px solid rgba(34, 197, 94, 0.2);
          }
          .attendance-status.late {
            color: #fbbf24;
            background-color: rgba(251, 191, 36, 0.1);
            border: 1px solid rgba(251, 191, 36, 0.2);
          }
          .attendance-status.early {
            color: #fca5a5;
            background-color: rgba(248, 113, 113, 0.1);
            border: 1px solid rgba(248, 113, 113, 0.2);
          }
          .attendance-status + .attendance-status {
            margin-left: 6px;
          }
        `}</style>

        <h3>
          {selectedEmployeeId
            ? `Attendance${
                officeEmployees.find((e) => String(e.id) === String(selectedEmployeeId))
                  ? " — " +
                    officeEmployees.find((e) => String(e.id) === String(selectedEmployeeId)).userName
                  : ""
              }`
            : "Attendance"}
        </h3>

        {attendanceError && (
          <div style={{ color: "#fca5a5", fontSize: 13, marginBottom: 12 }}>
            {attendanceError}
          </div>
        )}

        {!hasSearched && !attendanceError && (
          <div className="empty-state">
            Select an office, then an employee, and get attendance.
          </div>
        )}

        {hasSearched && !attendanceLoading && attendance.length === 0 && !attendanceError && (
          <div className="empty-state">No attendance records found for this selection.</div>
        )}

        {attendance.length > 0 && (
          <div className="attendance-table-wrap">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Login</th>
                  <th>Logout</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {attendance.map((record) => (
                  <tr key={record.id}>
                    <td>{formatDateTime(record.loginDateTime)}</td>
                    <td>
                      {record.logoutDateTime
                        ? formatDateTime(record.logoutDateTime)
                        : "Still clocked in"}
                    </td>
                    <td>
                      {record.lateLogin && (
                        <span className="attendance-status late">Late login</span>
                      )}
                      {record.earlyLogout && (
                        <span className="attendance-status early">Early logout</span>
                      )}
                      {!record.lateLogin && !record.earlyLogout && (
                        <span className="attendance-status on-time">On time</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}