import React, { useState } from "react";
import axios from "axios";

const SHIFT_API_BASE = "https://punchin.runasp.net/api/Shift";

const shiftId = (s) => s.id ?? s.Id;

// MShift only has ShiftName / StartTime / EndTime / CompanyId — no OfficeId —
// so shifts are scoped to the company as a whole, not to a specific office.
const toInputTime = (t) => {
  if (!t) return "";
  // EF/JSON usually sends TimeSpan as "HH:mm:ss" — <input type="time"> wants "HH:mm"
  const parts = String(t).split(":");
  return parts.length >= 2 ? `${parts[0].padStart(2, "0")}:${parts[1]}` : String(t);
};

/**
 * Shifts tab: add / edit / delete shifts against the real API.
 *
 * Props:
 * - shifts:          array of shifts, owned by the parent (so Employees can
 *                     use the same list for its dropdown)
 * - shiftsLoading:    bool, true while the parent is fetching shifts
 * - companyId:        the current company's id, used on add/update
 * - onShiftsChanged:  callback the parent gives us to refetch the list
 *                      after a successful add/update/delete
 */
export default function ShiftsSection({ shifts, shiftsLoading, companyId, onShiftsChanged }) {
  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("");
  const [shiftEnd, setShiftEnd] = useState("");
  const [addingShift, setAddingShift] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState(null); // null = "add" mode, otherwise "edit" mode
  const [deletingShiftId, setDeletingShiftId] = useState(null);

  const isEditingShift = editingShiftId !== null;

  const resetShiftForm = () => {
    setEditingShiftId(null);
    setShiftName("");
    setShiftStart("");
    setShiftEnd("");
  };

  // Clicking a shift row loads it into the form and switches to edit mode
  const startEditShift = (s) => {
    setEditingShiftId(shiftId(s));
    setShiftName(s.shiftName ?? s.ShiftName ?? "");
    setShiftStart(toInputTime(s.startTime ?? s.StartTime));
    setShiftEnd(toInputTime(s.endTime ?? s.EndTime));
  };

  const addShift = async () => {
    if (!shiftName.trim() || !shiftStart || !shiftEnd) {
      alert("Please fill in shift name, start time, and end time");
      return;
    }
    try {
      setAddingShift(true);
      const response = await axios.post(`${SHIFT_API_BASE}/AddShift`, {
        ShiftName: shiftName,
        StartTime: shiftStart,
        EndTime: shiftEnd,
        CompanyId: companyId,
      });
      alert(response.data.message);

      resetShiftForm();
      await onShiftsChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to add shift.");
    } finally {
      setAddingShift(false);
    }
  };

  const updateShift = async () => {
    if (!shiftName.trim() || !shiftStart || !shiftEnd) {
      alert("Please fill in shift name, start time, and end time");
      return;
    }
    try {
      setAddingShift(true);
      const response = await axios.put(`${SHIFT_API_BASE}/UpdateShift`, {
        Id: editingShiftId,
        ShiftName: shiftName,
        StartTime: shiftStart,
        EndTime: shiftEnd,
        CompanyId: companyId,
      });
      alert(response.data.message);

      resetShiftForm();
      await onShiftsChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to update shift.");
    } finally {
      setAddingShift(false);
    }
  };

  const deleteShift = async (s) => {
    const id = shiftId(s);
    const name = s.shiftName ?? s.ShiftName;
    if (!window.confirm(`Delete "${name}"? This can't be undone.`)) {
      return;
    }
    try {
      setDeletingShiftId(id);
      const response = await axios.delete(`${SHIFT_API_BASE}/DeleteShift`, {
        params: { id },
      });
      alert(response.data.message);

      if (editingShiftId === id) {
        resetShiftForm();
      }
      await onShiftsChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete shift.");
    } finally {
      setDeletingShiftId(null);
    }
  };

  return (
    <div className="panel">
      <div className="form-card">
        <div className="form-card-header">
          <h3>{isEditingShift ? "Edit Shift" : "Add Shift"}</h3>
          {isEditingShift && <span className="editing-pill">Editing</span>}
        </div>

        <div className="form-group">
          <label className="form-label">Shift Name</label>
          <input
            type="text"
            placeholder="Morning Shift"
            className="form-input"
            value={shiftName}
            onChange={(e) => setShiftName(e.target.value)}
          />
        </div>

        <div className="row-2">
          <div className="form-group">
            <label className="form-label">Start Time</label>
            <input
              type="time"
              className="form-input"
              value={shiftStart}
              onChange={(e) => setShiftStart(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">End Time</label>
            <input
              type="time"
              className="form-input"
              value={shiftEnd}
              onChange={(e) => setShiftEnd(e.target.value)}
            />
          </div>
        </div>

        {isEditingShift ? (
          <div className="btn-row">
            <button className="submit-btn" onClick={updateShift} disabled={addingShift}>
              {addingShift ? "Updating..." : "Update Shift"}
            </button>
            <button
              type="button"
              className="cancel-btn"
              onClick={resetShiftForm}
              disabled={addingShift}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button className="submit-btn" onClick={addShift} disabled={addingShift}>
            {addingShift ? "Adding..." : "Add Shift"}
          </button>
        )}
      </div>

      <div className="list-card">
        <h3>Shifts ({shifts.length})</h3>
        {shiftsLoading ? (
          <div className="empty-state">Loading shifts...</div>
        ) : shifts.length === 0 ? (
          <div className="empty-state">No shifts added yet.</div>
        ) : (
          shifts.map((s) => (
            <div
              className={`item-row ${editingShiftId === shiftId(s) ? "editing" : ""}`}
              key={shiftId(s)}
              onClick={() => startEditShift(s)}
            >
              <div>
                <div className="item-name">{s.shiftName ?? s.ShiftName}</div>
                <div className="item-sub">
                  {toInputTime(s.startTime ?? s.StartTime)} – {toInputTime(s.endTime ?? s.EndTime)}
                </div>
              </div>
              <div className="item-actions" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="icon-btn" onClick={() => startEditShift(s)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => deleteShift(s)}
                  disabled={deletingShiftId === shiftId(s)}
                >
                  {deletingShiftId === shiftId(s) ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}