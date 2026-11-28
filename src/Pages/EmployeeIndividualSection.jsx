import React, { useState } from "react";
import PhoneOtpLogin from "./PhoneOtpLogin";
import EmployeeHome from "./EmployeeHome";
import EmployeeProfile from "./EmployeeProfile";
import EmployeeAdmin from "./EmployeeAdmin";
import EmployeeLeads from "./Leads/EmployeeLeads";

const STORAGE_KEY = "punchin_employee_session";

function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function initials(name = "") {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase())
      .join("") || "?"
  );
}

/**
 * Employee-facing mobile shell. Flow:
 *   1. PhoneOtpLogin — mobile number, then a WhatsApp OTP — until VerifyOtp
 *      returns the employee's full profile (name, office, user type, isAdmin).
 *      IMPORTANT: onAuthenticated={handleAuthenticated} below is what
 *      PhoneOtpLogin calls once VerifyOtp succeeds. If you ever see
 *      "onAuthenticated is not a function", this line — and only this
 *      line — is the place to check first.
 *   2. Once authenticated: a hamburger drawer with Home (punch in/out +
 *      history), Profile, and — only for admins — an extra Admin entry.
 *
 * Session is cached in localStorage so a refresh doesn't force re-auth.
 */
export default function EmployeeIndividualSection() {
  const [user, setUser] = useState(loadSession);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState("home"); // 'home' | 'profile' | 'leads' | 'admin'

  const handleAuthenticated = (profile) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    setUser(profile);
    setView("home");
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
    setMenuOpen(false);
    setView("home");
  };

  const goTo = (v) => {
    setView(v);
    setMenuOpen(false);
  };

  if (!user) {
    return <PhoneOtpLogin onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="emp-shell">
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }

        .emp-shell {
          min-height: 100vh;
          background-color: #0f172a;
          color: #f8fafc;
          font-family: system-ui, -apple-system, sans-serif;
        }

        .emp-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 16px;
          border-bottom: 1px solid #1e293b;
          position: sticky;
          top: 0;
          background-color: #0f172a;
          z-index: 20;
        }

        .hamburger-btn {
          width: 36px;
          height: 36px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          gap: 4px;
          background: none;
          border: none;
          cursor: pointer;
        }
        .hamburger-btn span {
          width: 18px;
          height: 2px;
          background-color: #cbd5e1;
          border-radius: 2px;
        }

        .emp-brand {
          font-size: 15px;
          font-weight: 700;
          letter-spacing: 0.02em;
        }

        .emp-avatar {
          width: 32px;
          height: 32px;
          border-radius: 9999px;
          background: linear-gradient(135deg, #4f46e5, #818cf8);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 700;
          color: #fff;
        }

        .drawer-overlay {
          position: fixed;
          inset: 0;
          background: rgba(2, 6, 23, 0.6);
          z-index: 30;
        }

        .drawer {
          position: fixed;
          top: 0;
          left: 0;
          bottom: 0;
          width: 78%;
          max-width: 300px;
          background-color: #111c34;
          border-right: 1px solid #1e293b;
          padding: 20px 16px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          animation: slideIn 0.18s ease-out;
        }
        @keyframes slideIn {
          from { transform: translateX(-12px); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }

        .drawer-user {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 8px 18px;
          border-bottom: 1px solid #1e293b;
          margin-bottom: 12px;
        }
        .drawer-avatar {
          width: 44px;
          height: 44px;
          border-radius: 9999px;
          background: linear-gradient(135deg, #4f46e5, #818cf8);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 15px;
          font-weight: 700;
          color: #fff;
          flex-shrink: 0;
        }
        .drawer-name { font-size: 14px; font-weight: 700; }
        .drawer-sub { font-size: 12px; color: #94a3b8; margin-top: 2px; }

        .drawer-link {
          text-align: left;
          padding: 12px 10px;
          background: none;
          border: none;
          border-radius: 8px;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
        }
        .drawer-link:hover { background-color: rgba(79, 70, 229, 0.08); }
        .drawer-link.active {
          background-color: rgba(79, 70, 229, 0.15);
          color: #a5b4fc;
        }
        .drawer-link.admin { color: #fca5a5; }
        .drawer-link.admin.active { background-color: rgba(248, 113, 113, 0.12); color: #fca5a5; }
        .drawer-link.logout {
          margin-top: auto;
          color: #94a3b8;
          border-top: 1px solid #1e293b;
          border-radius: 0;
          padding-top: 16px;
        }

        .emp-body {
          max-width: 480px;
          margin: 0 auto;
          padding: 16px;
        }

        .empty-state {
          color: #64748b;
          font-size: 14px;
          padding: 24px 0;
          text-align: center;
        }

        @media (min-width: 480px) {
          .emp-body { padding: 24px; }
        }
      `}</style>

      <header className="emp-topbar">
        <button className="hamburger-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <span /><span /><span />
        </button>
        <div className="emp-brand">PunchIn</div>
        <div className="emp-avatar">{initials(user.userName)}</div>
      </header>

      {menuOpen && (
        <div className="drawer-overlay" onClick={() => setMenuOpen(false)}>
          <nav className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-user">
              <div className="drawer-avatar">{initials(user.userName)}</div>
              <div>
                <div className="drawer-name">{user.userName}</div>
                <div className="drawer-sub">{user.userTypeName}</div>
              </div>
            </div>

            <button
              className={`drawer-link ${view === "home" ? "active" : ""}`}
              onClick={() => goTo("home")}
            >
              Home
            </button>
            <button
              className={`drawer-link ${view === "profile" ? "active" : ""}`}
              onClick={() => goTo("profile")}
            >
              Profile
            </button>
            <button
              className={`drawer-link ${view === "leads" ? "active" : ""}`}
              onClick={() => goTo("leads")}
            >
              Leads
            </button>
            {user.isAdmin && (
              <button
                className={`drawer-link admin ${view === "admin" ? "active" : ""}`}
                onClick={() => goTo("admin")}
              >
                Admin
              </button>
            )}
            <button className="drawer-link logout" onClick={handleLogout}>
              Log Out
            </button>
          </nav>
        </div>
      )}

      <main className="emp-body">
        {view === "home" && <EmployeeHome user={user} />}
        {view === "profile" && <EmployeeProfile user={user} />}
        {view === "leads" && <EmployeeLeads user={user} />}
        {view === "admin" && user.isAdmin && <EmployeeAdmin user={user} />}
      </main>
    </div>
  );
}