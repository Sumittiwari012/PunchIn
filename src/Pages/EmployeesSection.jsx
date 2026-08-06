import React, { useEffect, useState } from "react";
import axios from "axios";

const USER_API_BASE = "https://punchin.runasp.net/api/User";

const emptyForm = {
  userName: "",
  MobileNumber: "",
  Address: "",
  pincode: "",
  EmergencyContactNumber: "",
  Salary: "",
};

export default function EmployeesSection({ companyId }) {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const fetchEmployees = async () => {
    if (!companyId) return;
    try {
      setLoading(true);
      const response = await axios.get(`${USER_API_BASE}/GetAllUsers`, {
        params: { companyId },
      });
      setEmployees(response.data || []);
    } catch (err) {
      //alert(err.response?.data?.message || "Unable to load employees.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const startEdit = (emp) => {
    setEditingId(emp.id ?? emp.Id);
    setForm({
      userName: emp.userName ?? emp.UserName ?? "",
      MobileNumber: emp.mobileNumber ?? emp.MobileNumber ?? "",
      Address: emp.address ?? emp.Address ?? "",
      pincode: emp.pincode ?? emp.Pincode ?? "",
      EmergencyContactNumber:
        emp.emergencyContactNumber ?? emp.EmergencyContactNumber ?? "",
      Salary: emp.salary ?? emp.Salary ?? "",
    });
  };

  const handleChange = (field) => (e) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async () => {
    if (!form.userName.trim() || !form.MobileNumber.trim()) {
      alert("Please fill in employee name and mobile number");
      return;
    }
    if (!companyId) {
      alert("Missing company id.");
      return;
    }

    const payload = {
      userName: form.userName.trim(),
      MobileNumber: form.MobileNumber.trim(),
      Address: form.Address.trim() || null,
      pincode: form.pincode.trim() || null,
      EmergencyContactNumber: form.EmergencyContactNumber.trim() || null,
      Salary: form.Salary === "" ? 0 : Number(form.Salary),
      CompanyId: companyId,
    };

    try {
      setSaving(true);
      if (editingId) {
        await axios.put(`${USER_API_BASE}/UpdateUser/${editingId}`, payload);
      } else {
        await axios.post(`${USER_API_BASE}/AddUser`, payload);
      }
      resetForm();
      await fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to save employee.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this employee?")) return;
    try {
      await axios.delete(`${USER_API_BASE}/DeleteUser/${id}`);
      if (editingId === id) resetForm();
      await fetchEmployees();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete employee.");
    }
  };

  return (
    <div className="panel">
      <div className="form-card">
        <div className="form-card-header">
          <h3>{editingId ? "Edit Employee" : "Add Employee"}</h3>
          {editingId && <span className="editing-pill">Editing</span>}
        </div>

        <div className="form-group">
          <label className="form-label">Employee Name</label>
          <input
            type="text"
            placeholder="Jane Doe"
            className="form-input"
            value={form.userName}
            onChange={handleChange("userName")}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Mobile Number</label>
          <input
            type="tel"
            placeholder="9876543210"
            className="form-input"
            value={form.MobileNumber}
            onChange={handleChange("MobileNumber")}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Address</label>
          <input
            type="text"
            placeholder="Optional"
            className="form-input"
            value={form.Address}
            onChange={handleChange("Address")}
          />
        </div>

        <div className="row-2">
          <div className="form-group">
            <label className="form-label">Pincode</label>
            <input
              type="text"
              placeholder="Optional"
              className="form-input"
              value={form.pincode}
              onChange={handleChange("pincode")}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Emergency Contact</label>
            <input
              type="tel"
              placeholder="Optional"
              className="form-input"
              value={form.EmergencyContactNumber}
              onChange={handleChange("EmergencyContactNumber")}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Salary</label>
          <input
            type="number"
            placeholder="0"
            className="form-input"
            value={form.Salary}
            onChange={handleChange("Salary")}
          />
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
            {saving ? "Adding..." : "Add Employee"}
          </button>
        )}
      </div>

      <div className="list-card">
        <h3>Employees ({employees.length})</h3>
        {loading ? (
          <div className="empty-state">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="empty-state">No employees added yet.</div>
        ) : (
          employees.map((emp) => {
            const id = emp.id ?? emp.Id;
            const name = emp.userName ?? emp.UserName;
            const mobile = emp.mobileNumber ?? emp.MobileNumber;
            const salary = emp.salary ?? emp.Salary;
            return (
              <div
                className={`item-row ${editingId === id ? "editing" : ""}`}
                key={id}
                onClick={() => startEdit(emp)}
              >
                <div>
                  <div className="item-name">{name}</div>
                  <div className="item-sub">{mobile}</div>
                </div>
                <div className="item-actions" onClick={(e) => e.stopPropagation()}>
                  <span className="item-tag">
                    {salary ? `₹${salary}` : "—"}
                  </span>
                  <button className="icon-btn" onClick={() => startEdit(emp)}>
                    Edit
                  </button>
                  <button
                    className="icon-btn danger"
                    onClick={() => handleDelete(id)}
                  >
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