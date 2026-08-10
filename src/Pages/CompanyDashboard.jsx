import React, { useState, useEffect } from "react";
import axios from "axios";
import OfficesSection from "./OfficesSection";
import ShiftsSection from "./ShiftsSection";
import UserTypesSection from "./UserTypesSection";
import EmpRolesSection from "./EmpRolesSection";
import EmployeesSection from "./EmployeesSection";
import AttendanceSection from "./AttendanceSection";

const OFFICE_API_BASE = "https://punchin.runasp.net/api/Office";
const SHIFT_API_BASE = "https://punchin.runasp.net/api/Shift";
const USER_TYPE_API_BASE = "https://punchin.runasp.net/api/UserType";

export default function CompanyDashboard({ company, onLogout }) {
  const [activeSection, setActiveSection] = useState("offices"); // 'offices' | 'shifts' | 'userTypes' | 'employees' | 'empRoles' | 'attendance'

  // ── Offices (backed by the real API) ──
  // The list itself lives here because Shifts also needs it for its office
  // dropdown, and Attendance needs it for its office picker too. Add/edit/
  // delete UI + logic lives in OfficesSection.jsx; it calls back into
  // fetchOffices() to refresh.
  const [offices, setOffices] = useState([]);
  const [officesLoading, setOfficesLoading] = useState(true);

  // ── Shifts (backed by the real API) ──
  // MShift only has ShiftName/StartTime/EndTime/CompanyId — no OfficeId —
  // so shifts are company-wide, not tied to a specific office. Add/edit/
  // delete UI + logic lives in ShiftsSection.jsx.
  const [shifts, setShifts] = useState([]);
  const [shiftsLoading, setShiftsLoading] = useState(true);

  // ── User Types (backed by the real API) ──
  // Add/edit/delete UI + logic lives in UserTypesSection.jsx.
  const [userTypes, setUserTypes] = useState([]);
  const [userTypesLoading, setUserTypesLoading] = useState(true);

  // ── Employees ──
  // Now backed by the real API (UserController / MUserDetail). All state,
  // form handling, and CRUD calls live in EmployeesSection.jsx. Note that
  // MUserDetail has no OfficeId/ShiftId/UserTypeId columns, so those
  // assignments are handled separately in EmpRolesSection, not here.

  // ── Attendance ──
  // Office -> employee -> date range lookup lives in AttendanceSection.jsx.
  // It reuses the `offices` list already fetched here, calls AdminController's
  // GetOfficeEmployees (officeId only, so it returns everyone mapped to that
  // office) to populate the employee dropdown, then AttendanceController's
  // GetAttendanceRange for the actual records.

  // Fetch offices from the server (used on mount and after add/update/delete)
  const fetchOffices = async () => {
    if (!company?.id) return;
    try {
      setOfficesLoading(true);
      const response = await axios.get(`${OFFICE_API_BASE}/GetAllOffices`, {
        params: { companyId: company.id },
      });
      setOffices(response.data || []);
    } catch (err) {
      alert(err.response?.data?.message || "Unable to load offices.");
    } finally {
      setOfficesLoading(false);
    }
  };

  // Fetch shifts from the server (used on mount and after add/update/delete)
  const fetchShifts = async () => {
    if (!company?.id) return;
    try {
      setShiftsLoading(true);
      const response = await axios.get(`${SHIFT_API_BASE}/GetAllShifts`, {
        params: { companyId: company.id },
      });
      setShifts(response.data || []);
    } catch (err) {
      alert(err.response?.data?.message || "Unable to load shifts.");
    } finally {
      setShiftsLoading(false);
    }
  };

  // Fetch user types from the server (used on mount and after add/update/delete)
  const fetchUserTypes = async () => {
    if (!company?.id) return;
    try {
      setUserTypesLoading(true);
      const response = await axios.get(`${USER_TYPE_API_BASE}/GetAllUserTypes`, {
        params: { companyId: company.id },
      });
      setUserTypes(response.data || []);
    } catch (err) {
      //alert(err.response?.data?.message || "Unable to load user types.");
    } finally {
      setUserTypesLoading(false);
    }
  };

  useEffect(() => {
    fetchOffices();
    fetchShifts();
    fetchUserTypes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company?.id]);

  return (
    <div className="dashboard-container">
      <style>{`
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        .dashboard-container {
          min-height: 100vh;
          background-color: #0f172a;
          color: #f8fafc;
          font-family: system-ui, -apple-system, sans-serif;
        }

        .dash-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 20px;
          border-bottom: 1px solid #334155;
          gap: 12px;
          flex-wrap: wrap;
        }

        .dash-header-left {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          min-width: 0;
        }

        .dash-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 4px 12px;
          border-radius: 9999px;
          background-color: rgba(79, 70, 229, 0.1);
          color: #818cf8;
          font-size: 13px;
          font-weight: 500;
          border: 1px solid rgba(79, 70, 229, 0.2);
          white-space: nowrap;
        }

        .dash-phone {
          color: #94a3b8;
          font-size: 13px;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .logout-btn {
          padding: 8px 14px;
          background-color: #1e293b;
          color: #f8fafc;
          border: 1px solid #334155;
          border-radius: 8px;
          cursor: pointer;
          font-size: 13px;
          white-space: nowrap;
        }

        .logout-btn:hover {
          border-color: #475569;
        }

        .dash-body {
          max-width: 1000px;
          margin: 0 auto;
          padding: 16px;
        }

        @media (min-width: 640px) {
          .dash-header {
            padding: 20px 32px;
          }
          .dash-body {
            padding: 32px;
          }
          .dash-phone {
            font-size: 14px;
          }
        }

        .tabs {
          display: flex;
          gap: 4px;
          margin-bottom: 20px;
          border-bottom: 1px solid #334155;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }

        .tabs::-webkit-scrollbar {
          display: none;
        }

        .tab-btn {
          padding: 10px 16px;
          background: none;
          border: none;
          color: #94a3b8;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          border-bottom: 2px solid transparent;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .tab-btn.active {
          color: #ffffff;
          border-bottom-color: #4f46e5;
        }

        .panel {
          display: grid;
          grid-template-columns: 1fr;
          gap: 16px;
        }

        @media (min-width: 768px) {
          .panel {
            grid-template-columns: 360px 1fr;
            gap: 24px;
          }
        }

        .form-card {
          background-color: rgba(30, 41, 59, 0.8);
          border: 1px solid #334155;
          border-radius: 16px;
          padding: 20px;
          height: fit-content;
        }

        .form-card-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 14px;
        }

        .form-card h3 {
          font-size: 15px;
          font-weight: 700;
          color: #ffffff;
        }

        .editing-pill {
          font-size: 11px;
          font-weight: 600;
          color: #a5b4fc;
          background-color: rgba(79, 70, 229, 0.15);
          border: 1px solid rgba(79, 70, 229, 0.3);
          padding: 3px 9px;
          border-radius: 9999px;
          white-space: nowrap;
        }

        .form-group {
          margin-bottom: 14px;
        }

        .form-label {
          display: block;
          font-size: 13px;
          font-weight: 500;
          color: #cbd5e1;
          margin-bottom: 6px;
        }

        .form-input, .form-select {
          width: 100%;
          padding: 10px 12px;
          background-color: #0f172a;
          border: 1px solid #334155;
          border-radius: 8px;
          color: #ffffff;
          font-size: 16px;
          outline: none;
        }

        .form-input:focus, .form-select:focus {
          border-color: #4f46e5;
        }

        .row-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }

        @media (max-width: 380px) {
          .row-2 {
            grid-template-columns: 1fr;
          }
        }

        .submit-btn {
          width: 100%;
          padding: 12px 16px;
          background-color: #4f46e5;
          color: #ffffff;
          font-weight: 500;
          font-size: 15px;
          border-radius: 8px;
          border: none;
          cursor: pointer;
          margin-top: 4px;
        }

        .submit-btn:active {
          transform: scale(0.98);
        }

        .submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .btn-row {
          display: flex;
          gap: 8px;
          margin-top: 4px;
        }

        .btn-row .submit-btn {
          margin-top: 0;
        }

        .cancel-btn {
          flex-shrink: 0;
          padding: 12px 16px;
          background-color: #1e293b;
          color: #cbd5e1;
          font-weight: 500;
          font-size: 15px;
          border-radius: 8px;
          border: 1px solid #334155;
          cursor: pointer;
        }

        .secondary-btn {
          width: 100%;
          padding: 10px 16px;
          background-color: #1e293b;
          color: #cbd5e1;
          font-weight: 500;
          font-size: 14px;
          border-radius: 8px;
          border: 1px solid #334155;
          cursor: pointer;
          margin-bottom: 12px;
        }

        .secondary-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .list-card {
          background-color: rgba(30, 41, 59, 0.8);
          border: 1px solid #334155;
          border-radius: 16px;
          padding: 20px;
        }

        .list-card h3 {
          font-size: 15px;
          font-weight: 700;
          color: #ffffff;
          margin-bottom: 14px;
        }

        .empty-state {
          color: #64748b;
          font-size: 14px;
          padding: 24px 0;
          text-align: center;
        }

        .item-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 8px;
          padding: 12px 0;
          border-bottom: 1px solid #1e293b;
          flex-wrap: wrap;
          cursor: pointer;
          border-radius: 8px;
          transition: background-color 0.15s ease;
        }

        .item-row:hover {
          background-color: rgba(79, 70, 229, 0.06);
        }

        .item-row.editing {
          background-color: rgba(79, 70, 229, 0.1);
        }

        .item-row:last-child {
          border-bottom: none;
        }

        .item-name {
          font-weight: 600;
          color: #ffffff;
          font-size: 14px;
        }

        .item-sub {
          color: #94a3b8;
          font-size: 13px;
        }

        .item-tag {
          color: #94a3b8;
          font-size: 12px;
          text-align: right;
          flex-shrink: 0;
        }

        .item-actions {
          display: flex;
          gap: 6px;
          flex-shrink: 0;
          align-items: center;
        }

        .icon-btn {
          padding: 6px 10px;
          background-color: #0f172a;
          border: 1px solid #334155;
          border-radius: 6px;
          color: #cbd5e1;
          font-size: 12px;
          cursor: pointer;
        }

        .icon-btn:hover {
          border-color: #475569;
        }

        .icon-btn.danger {
          color: #fca5a5;
        }

        .icon-btn.danger:hover {
          border-color: #f87171;
        }

        .icon-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>

      <div className="dash-header">
        <div className="dash-header-left">
          <div className="dash-badge">PunchIn</div>
          <span className="dash-phone">{company?.name}</span>
        </div>
        <button className="logout-btn" onClick={onLogout}>
          Log Out
        </button>
      </div>

      <div className="dash-body">
        <div className="tabs">
          <button
            className={`tab-btn ${activeSection === "offices" ? "active" : ""}`}
            onClick={() => setActiveSection("offices")}
          >
            Offices
          </button>
          <button
            className={`tab-btn ${activeSection === "shifts" ? "active" : ""}`}
            onClick={() => setActiveSection("shifts")}
          >
            Shifts
          </button>
          <button
            className={`tab-btn ${activeSection === "userTypes" ? "active" : ""}`}
            onClick={() => setActiveSection("userTypes")}
          >
            User Types
          </button>
          <button
            className={`tab-btn ${activeSection === "employees" ? "active" : ""}`}
            onClick={() => setActiveSection("employees")}
          >
            Employees
          </button>
          <button
            className={`tab-btn ${activeSection === "empRoles" ? "active" : ""}`}
            onClick={() => setActiveSection("empRoles")}
          >
            Emp Roles
          </button>
          <button
            className={`tab-btn ${activeSection === "attendance" ? "active" : ""}`}
            onClick={() => setActiveSection("attendance")}
          >
            Attendance
          </button>
        </div>

        {/* ----------------- OFFICES ----------------- */}
        {activeSection === "offices" && (
          <OfficesSection
            offices={offices}
            officesLoading={officesLoading}
            companyId={company?.id}
            onOfficesChanged={fetchOffices}
          />
        )}

        {/* ----------------- SHIFTS ----------------- */}
        {activeSection === "shifts" && (
          <ShiftsSection
            shifts={shifts}
            shiftsLoading={shiftsLoading}
            companyId={company?.id}
            onShiftsChanged={fetchShifts}
          />
        )}

        {/* ----------------- USER TYPES ----------------- */}
        {activeSection === "userTypes" && (
          <UserTypesSection
            userTypes={userTypes}
            userTypesLoading={userTypesLoading}
            companyId={company?.id}
            onUserTypesChanged={fetchUserTypes}
          />
        )}

        {/* ----------------- EMPLOYEES ----------------- */}
        {/* Own file (EmployeesSection.jsx), backed by the real UserController
            API (MUserDetail). Office/Shift/UserType assignment is handled in
            the Emp Roles tab since MUserDetail has no columns for them. */}
        {activeSection === "employees" && (
          <EmployeesSection companyId={company?.id} />
        )}

        {/* ----------------- EMP ROLES ----------------- */}
        {activeSection === "empRoles" && (
          <EmpRolesSection companyId={company?.id} offices={offices} userTypes={userTypes} />
        )}

        {/* ----------------- ATTENDANCE ----------------- */}
        {/* Office -> employee -> date range lookup. Reuses the offices list
            fetched above; employee list and attendance records are fetched
            inside AttendanceSection.jsx itself once an office is picked. */}
        {activeSection === "attendance" && (
          <AttendanceSection companyId={company?.id} offices={offices} />
        )}
      </div>
    </div>
  );
}