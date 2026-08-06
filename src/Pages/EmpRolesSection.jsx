import React, { useEffect, useState } from "react";
import axios from "axios";

const USER_API_BASE = "https://punchin.runasp.net/api/User";
const USER_MAPPER_API_BASE = "https://punchin.runasp.net/api/UserMapper";

const emptyForm = {
  userId: "",
  officeId: "",
  userTypeId: "",
  reportingToUserId: "",
};

/**
 * Employee assignment tab, backed by UserMapperController / MUserMapping.
 * Each row links an employee to an Office, a UserType, and the employee
 * they report to — reporting-to is required, and (like the employee
 * themselves) is always picked from the employee list, never typed in.
 * Offices and User Types are passed down from CompanyDashboard since it
 * already loads them for the other tabs; employees and the mappings
 * themselves are fetched here.
 *
 * Props:
 * - companyId
 * - offices: [{ id, officeName }]
 * - userTypes: [{ id, userTypeName }]
 */
export default function EmpRolesSection({ companyId, offices = [], userTypes = [] }) {
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [mappings, setMappings] = useState([]);
  const [mappingsLoading, setMappingsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const officeId = (o) => o.id ?? o.Id;
  const officeName = (o) => o.officeName ?? o.OfficeName ?? "";
  const userTypeId = (u) => u.id ?? u.Id;
  const userTypeName = (u) => u.userTypeName ?? u.UserTypeName ?? "";
  const empId = (e) => e.id ?? e.Id;
  const empName = (e) => e.userName ?? e.UserName ?? "";

  const fetchEmployees = async () => {
    if (!companyId) return;
    try {
      setEmployeesLoading(true);
      const response = await axios.get(`${USER_API_BASE}/GetAllUsers`, {
        params: { companyId },
      });
      setEmployees(response.data || []);
    } catch (err) {
      alert(err.response?.data?.message || "Unable to load employees.");
    } finally {
      setEmployeesLoading(false);
    }
  };

  const fetchMappings = async () => {
    if (!companyId) return;
    try {
      setMappingsLoading(true);
      const response = await axios.get(`${USER_MAPPER_API_BASE}/GetAllUserMappings`, {
        params: { companyId },
      });
      setMappings(response.data || []);
    } catch (err) {
      alert(err.response?.data?.message || "Unable to load employee assignments.");
    } finally {
      setMappingsLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
    fetchMappings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const startEdit = (m) => {
    setEditingId(m.id ?? m.Id);
    setForm({
      userId: String(m.userId ?? m.UserId ?? ""),
      officeId: String(m.officeId ?? m.OfficeId ?? ""),
      userTypeId: String(m.userTypeId ?? m.UserTypeId ?? ""),
      reportingToUserId: String(m.reportingToUserId ?? m.ReportingToUserId ?? ""),
    });
  };

  const handleChange = (field) => (e) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  // Employees who don't already have an assignment — only relevant while
  // creating a new one; editing an existing row can keep its own employee.
  const assignedUserIds = new Set(
    mappings
      .filter((m) => (m.id ?? m.Id) !== editingId)
      .map((m) => String(m.userId ?? m.UserId))
  );
  const availableEmployees = editingId
    ? employees
    : employees.filter((e) => !assignedUserIds.has(String(empId(e))));

  const handleSubmit = async () => {
    if (!form.userId || !form.officeId || !form.userTypeId || !form.reportingToUserId) {
      alert("Please select an employee, office, user type, and reporting manager");
      return;
    }
    if (!companyId) {
      alert("Missing company id.");
      return;
    }

    const payload = {
      UserId: Number(form.userId),
      OfficeId: Number(form.officeId),
      UserTypeId: Number(form.userTypeId),
      ReportingToUserId: Number(form.reportingToUserId),
      CompanyId: companyId,
    };

    try {
      setSaving(true);
      if (editingId) {
        await axios.put(`${USER_MAPPER_API_BASE}/UpdateUserMapping/${editingId}`, payload);
      } else {
        await axios.post(`${USER_MAPPER_API_BASE}/AddUserMapping`, payload);
      }
      resetForm();
      await fetchMappings();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to save assignment.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Remove this assignment?")) return;
    try {
      await axios.delete(`${USER_MAPPER_API_BASE}/DeleteUserMapping/${id}`);
      if (editingId === id) resetForm();
      await fetchMappings();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete assignment.");
    }
  };

  const noPrereqs =
    !employeesLoading && (employees.length === 0 || offices.length === 0 || userTypes.length === 0);

  return (
    <div className="panel">
      <div className="form-card">
        <div className="form-card-header">
          <h3>{editingId ? "Edit Assignment" : "Assign Employee"}</h3>
          {editingId && <span className="editing-pill">Editing</span>}
        </div>

        {noPrereqs ? (
          <div className="empty-state">
            Add at least one employee, an office, and a user type first.
          </div>
        ) : (
          <>
            <div className="form-group">
              <label className="form-label">Employee</label>
              <select
                className="form-select"
                value={form.userId}
                onChange={handleChange("userId")}
              >
                <option value="">Select employee</option>
                {availableEmployees.map((e) => (
                  <option key={empId(e)} value={empId(e)}>
                    {empName(e)}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Office</label>
              <select
                className="form-select"
                value={form.officeId}
                onChange={handleChange("officeId")}
              >
                <option value="">Select office</option>
                {offices.map((o) => (
                  <option key={officeId(o)} value={officeId(o)}>
                    {officeName(o)}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">User Type</label>
              <select
                className="form-select"
                value={form.userTypeId}
                onChange={handleChange("userTypeId")}
              >
                <option value="">Select user type</option>
                {userTypes.map((u) => (
                  <option key={userTypeId(u)} value={userTypeId(u)}>
                    {userTypeName(u)}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Reports To</label>
              <select
                className="form-select"
                value={form.reportingToUserId}
                onChange={handleChange("reportingToUserId")}
              >
                <option value="">Select manager</option>
                {availableEmployees.map((e) => (
                  <option key={empId(e)} value={empId(e)}>
                    {empName(e)}
                  </option>
                ))}
              </select>
            </div>

            {editingId ? (
              <div className="btn-row">
                <button className="submit-btn" onClick={handleSubmit} disabled={saving}>
                  {saving ? "Saving..." : "Save Changes"}
                </button>
                <button className="cancel-btn" onClick={resetForm} disabled={saving}>
                  Cancel
                </button>
              </div>
            ) : (
              <button className="submit-btn" onClick={handleSubmit} disabled={saving}>
                {saving ? "Assigning..." : "Assign Employee"}
              </button>
            )}
          </>
        )}
      </div>

      <div className="list-card">
        <h3>Assignments ({mappings.length})</h3>
        {mappingsLoading ? (
          <div className="empty-state">Loading assignments...</div>
        ) : mappings.length === 0 ? (
          <div className="empty-state">No employees assigned yet.</div>
        ) : (
          mappings.map((m) => {
            const id = m.id ?? m.Id;
            return (
              <div
                className={`item-row ${editingId === id ? "editing" : ""}`}
                key={id}
                onClick={() => startEdit(m)}
              >
                <div>
                  <div className="item-name">{m.employeeName ?? m.EmployeeName}</div>
                  <div className="item-sub">
                    {m.officeName ?? m.OfficeName} · {m.userTypeName ?? m.UserTypeName}
                  </div>
                </div>
                <div className="item-actions" onClick={(e) => e.stopPropagation()}>
                  <span className="item-tag">
                    Reports to {m.reportingToUserName ?? m.ReportingToUserName}
                  </span>
                  <button className="icon-btn" onClick={() => startEdit(m)}>
                    Edit
                  </button>
                  <button className="icon-btn danger" onClick={() => handleDelete(id)}>
                    Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}