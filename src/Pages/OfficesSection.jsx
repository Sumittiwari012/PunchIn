import React, { useState } from "react";
import axios from "axios";

const OFFICE_API_BASE = "https://punchin.runasp.net/api/Office";

// Offices come from the server, so ids are the real MOffice.Id (usually "id" in the JSON)
const officeId = (o) => o.id ?? o.Id;

/**
 * Offices tab: add / edit / delete offices against the real API.
 *
 * Props:
 * - offices:          array of offices, owned by the parent (so other tabs
 *                      like Shifts/Employees can use the same list)
 * - officesLoading:    bool, true while the parent is fetching offices
 * - companyId:         the current company's id, used on add/update
 * - onOfficesChanged:  callback the parent gives us to refetch the list
 *                       after a successful add/update/delete
 *
 * Relies on the shared CSS classes (.form-card, .list-card, .item-row, etc.)
 * defined in CompanyDashboard's <style> block — no route, this is just a
 * plain child component rendered inline when the "Offices" tab is active.
 */
export default function OfficesSection({ offices, officesLoading, companyId, onOfficesChanged }) {
  const [officeName, setOfficeName] = useState("");
  const [officeLatitude, setOfficeLatitude] = useState("");
  const [officeLongitude, setOfficeLongitude] = useState("");
  const [locating, setLocating] = useState(false);
  const [addingOffice, setAddingOffice] = useState(false);
  const [editingOfficeId, setEditingOfficeId] = useState(null); // null = "add" mode, otherwise "edit" mode
  const [deletingOfficeId, setDeletingOfficeId] = useState(null);

  const isEditingOffice = editingOfficeId !== null;

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert("Location isn't supported on this device/browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOfficeLatitude(pos.coords.latitude.toFixed(6));
        setOfficeLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        alert("Unable to fetch your location. You can enter latitude/longitude manually.");
        setLocating(false);
      }
    );
  };

  const resetOfficeForm = () => {
    setEditingOfficeId(null);
    setOfficeName("");
    setOfficeLatitude("");
    setOfficeLongitude("");
  };

  // Clicking an office row loads it into the form and switches to edit mode
  const startEditOffice = (o) => {
    setEditingOfficeId(officeId(o));
    setOfficeName(o.officeName ?? "");
    setOfficeLatitude(o.latitude != null ? String(o.latitude) : "");
    setOfficeLongitude(o.longitude != null ? String(o.longitude) : "");
  };

  const addOffice = async () => {
    if (!officeName.trim() || !officeLatitude || !officeLongitude) {
      alert("Please fill in office name, latitude, and longitude");
      return;
    }
    try {
      setAddingOffice(true);
      const response = await axios.post(`${OFFICE_API_BASE}/AddOffice`, {
        officeName,
        latitude: Number(officeLatitude),
        longitude: Number(officeLongitude),
        CompanyId: companyId,
      });
      alert(response.data.message);

      resetOfficeForm();

      // Refresh the office list from the server as soon as the add succeeds
      await onOfficesChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to add office.");
    } finally {
      setAddingOffice(false);
    }
  };

  const updateOffice = async () => {
    if (!officeName.trim() || !officeLatitude || !officeLongitude) {
      alert("Please fill in office name, latitude, and longitude");
      return;
    }
    try {
      setAddingOffice(true);
      const response = await axios.put(`${OFFICE_API_BASE}/UpdateOffice`, {
        Id: editingOfficeId,
        officeName,
        latitude: Number(officeLatitude),
        longitude: Number(officeLongitude),
        CompanyId: companyId,
      });
      alert(response.data.message);

      resetOfficeForm();

      // Refresh the office list from the server as soon as the update succeeds
      await onOfficesChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to update office.");
    } finally {
      setAddingOffice(false);
    }
  };

  const deleteOffice = async (o) => {
    const id = officeId(o);
    if (!window.confirm(`Delete "${o.officeName}"? This can't be undone.`)) {
      return;
    }
    try {
      setDeletingOfficeId(id);
      const response = await axios.delete(`${OFFICE_API_BASE}/DeleteOffice`, {
        params: { id },
      });
      alert(response.data.message);

      // If the office being edited was just deleted, drop back to "add" mode
      if (editingOfficeId === id) {
        resetOfficeForm();
      }

      await onOfficesChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete office.");
    } finally {
      setDeletingOfficeId(null);
    }
  };

  return (
    <div className="panel">
      <div className="form-card">
        <div className="form-card-header">
          <h3>{isEditingOffice ? "Edit Office" : "Add Office"}</h3>
          {isEditingOffice && <span className="editing-pill">Editing</span>}
        </div>

        <div className="form-group">
          <label className="form-label">Office Name</label>
          <input
            type="text"
            placeholder="HQ - Kolkata"
            className="form-input"
            value={officeName}
            onChange={(e) => setOfficeName(e.target.value)}
          />
        </div>

        <button
          type="button"
          className="secondary-btn"
          onClick={useCurrentLocation}
          disabled={locating}
        >
          {locating ? "Locating..." : "📍 Use my current location"}
        </button>

        <div className="row-2">
          <div className="form-group">
            <label className="form-label">Latitude</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="22.5726"
              className="form-input"
              value={officeLatitude}
              onChange={(e) => setOfficeLatitude(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Longitude</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="88.3639"
              className="form-input"
              value={officeLongitude}
              onChange={(e) => setOfficeLongitude(e.target.value)}
            />
          </div>
        </div>

        {isEditingOffice ? (
          <div className="btn-row">
            <button className="submit-btn" onClick={updateOffice} disabled={addingOffice}>
              {addingOffice ? "Updating..." : "Update Office"}
            </button>
            <button
              type="button"
              className="cancel-btn"
              onClick={resetOfficeForm}
              disabled={addingOffice}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button className="submit-btn" onClick={addOffice} disabled={addingOffice}>
            {addingOffice ? "Adding..." : "Add Office"}
          </button>
        )}
      </div>

      <div className="list-card">
        <h3>Offices ({offices.length})</h3>
        {officesLoading ? (
          <div className="empty-state">Loading offices...</div>
        ) : offices.length === 0 ? (
          <div className="empty-state">No offices added yet.</div>
        ) : (
          offices.map((o) => (
            <div
              className={`item-row ${editingOfficeId === officeId(o) ? "editing" : ""}`}
              key={officeId(o)}
              onClick={() => startEditOffice(o)}
            >
              <div>
                <div className="item-name">{o.officeName}</div>
                <div className="item-sub">
                  {o.latitude}, {o.longitude}
                </div>
              </div>
              <div className="item-actions" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="icon-btn" onClick={() => startEditOffice(o)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => deleteOffice(o)}
                  disabled={deletingOfficeId === officeId(o)}
                >
                  {deletingOfficeId === officeId(o) ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}