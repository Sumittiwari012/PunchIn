import React from "react";

/**
 * Extra hamburger entry visible only when user.isAdmin is true. Scope of
 * what belongs here wasn't specified — this is a placeholder that names
 * what the existing admin tooling (CompanyDashboard) already covers.
 * Swap the copy/links out for whatever admin actions you want reachable
 * from the mobile flow specifically.
 */
export default function EmployeeAdmin({ user }) {
  return (
    <div className="admin-view">
      <div className="admin-card">
        <div className="admin-eyebrow">Admin</div>
        <h3>Manage your company</h3>
        <p className="admin-copy">
          Office, shift, user-type, and employee-assignment tools live in the company dashboard.
          Open it to add offices, review assignments, or manage employees.
        </p>
      </div>
    </div>
  );
}