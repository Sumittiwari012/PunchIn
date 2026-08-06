import React, { useState } from "react";
import axios from "axios";

const USER_TYPE_API_BASE = "https://punchin.runasp.net/api/UserType";

const userTypeId = (u) => u.id ?? u.Id;
const userTypeName = (u) => u.userTypeName ?? u.UserTypeName ?? "";

/**
 * User Types tab: add / edit / delete user types against the real API.
 *
 * MUserType only has UserTypeName + CompanyId — no description field — so
 * unlike Offices/Shifts there's just the one input here.
 *
 * Props:
 * - userTypes:          array of user types, owned by the parent (so
 *                        Employees can use the same list for its dropdown)
 * - userTypesLoading:    bool, true while the parent is fetching user types
 * - companyId:           the current company's id, used on add/update
 * - onUserTypesChanged:  callback the parent gives us to refetch the list
 *                         after a successful add/update/delete
 */
export default function UserTypesSection({ userTypes, userTypesLoading, companyId, onUserTypesChanged }) {
  const [typeName, setTypeName] = useState("");
  const [addingUserType, setAddingUserType] = useState(false);
  const [editingUserTypeId, setEditingUserTypeId] = useState(null); // null = "add" mode, otherwise "edit" mode
  const [deletingUserTypeId, setDeletingUserTypeId] = useState(null);

  const isEditingUserType = editingUserTypeId !== null;

  const resetUserTypeForm = () => {
    setEditingUserTypeId(null);
    setTypeName("");
  };

  // Clicking a user type row loads it into the form and switches to edit mode
  const startEditUserType = (u) => {
    setEditingUserTypeId(userTypeId(u));
    setTypeName(userTypeName(u));
  };

  const addUserType = async () => {
    if (!typeName.trim()) {
      alert("Please enter a user type name");
      return;
    }
    try {
      setAddingUserType(true);
      const response = await axios.post(`${USER_TYPE_API_BASE}/AddUserType`, {
        UserTypeName: typeName,
        CompanyId: companyId,
      });
      alert(response.data.message);

      resetUserTypeForm();
      await onUserTypesChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to add user type.");
    } finally {
      setAddingUserType(false);
    }
  };

  const updateUserType = async () => {
    if (!typeName.trim()) {
      alert("Please enter a user type name");
      return;
    }
    try {
      setAddingUserType(true);
      const response = await axios.put(`${USER_TYPE_API_BASE}/UpdateUserType`, {
        Id: editingUserTypeId,
        UserTypeName: typeName,
        CompanyId: companyId,
      });
      alert(response.data.message);

      resetUserTypeForm();
      await onUserTypesChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to update user type.");
    } finally {
      setAddingUserType(false);
    }
  };

  const deleteUserType = async (u) => {
    const id = userTypeId(u);
    if (!window.confirm(`Delete "${userTypeName(u)}"? This can't be undone.`)) {
      return;
    }
    try {
      setDeletingUserTypeId(id);
      const response = await axios.delete(`${USER_TYPE_API_BASE}/DeleteUserType`, {
        params: { id },
      });
      alert(response.data.message);

      if (editingUserTypeId === id) {
        resetUserTypeForm();
      }
      await onUserTypesChanged?.();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to delete user type.");
    } finally {
      setDeletingUserTypeId(null);
    }
  };

  return (
    <div className="panel">
      <div className="form-card">
        <div className="form-card-header">
          <h3>{isEditingUserType ? "Edit User Type" : "Add User Type"}</h3>
          {isEditingUserType && <span className="editing-pill">Editing</span>}
        </div>

        <div className="form-group">
          <label className="form-label">Type Name</label>
          <input
            type="text"
            placeholder="Manager, Staff, Supervisor..."
            className="form-input"
            value={typeName}
            onChange={(e) => setTypeName(e.target.value)}
          />
        </div>

        {isEditingUserType ? (
          <div className="btn-row">
            <button className="submit-btn" onClick={updateUserType} disabled={addingUserType}>
              {addingUserType ? "Updating..." : "Update User Type"}
            </button>
            <button
              type="button"
              className="cancel-btn"
              onClick={resetUserTypeForm}
              disabled={addingUserType}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button className="submit-btn" onClick={addUserType} disabled={addingUserType}>
            {addingUserType ? "Adding..." : "Add User Type"}
          </button>
        )}
      </div>

      <div className="list-card">
        <h3>User Types ({userTypes.length})</h3>
        {userTypesLoading ? (
          <div className="empty-state">Loading user types...</div>
        ) : userTypes.length === 0 ? (
          <div className="empty-state">No user types added yet.</div>
        ) : (
          userTypes.map((u) => (
            <div
              className={`item-row ${editingUserTypeId === userTypeId(u) ? "editing" : ""}`}
              key={userTypeId(u)}
              onClick={() => startEditUserType(u)}
            >
              <div>
                <div className="item-name">{userTypeName(u)}</div>
              </div>
              <div className="item-actions" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="icon-btn" onClick={() => startEditUserType(u)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => deleteUserType(u)}
                  disabled={deletingUserTypeId === userTypeId(u)}
                >
                  {deletingUserTypeId === userTypeId(u) ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}