import React, { useState } from "react";
import axios from "axios";
import CompanyDashboard from "./CompanyDashboard";

const API_BASE = "https://punchin.runasp.net/api/Company";
const STORAGE_KEY = "punchin_company";

// Read whatever was saved from a previous session, if any
const loadStoredCompany = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export default function AuthPortal() {
  const [activeTab, setActiveTab] = useState(null); // 'create' | 'login' | null

  // Multi-step "create company" state
  const [step, setStep] = useState("phone"); // 'phone' | 'otp' | 'details'
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Login form state
  const [loginPhone, setLoginPhone] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Once logged in, we hold the company here and swap the whole view —
  // no route change, just conditional rendering below.
  // Lazily rehydrate from localStorage so a refresh keeps the user logged in.
  const [company, setCompany] = useState(loadStoredCompany);

  const resetCreateFlow = () => {
    setStep("phone");
    setPhoneNumber("");
    setOtp("");
    setCompanyName("");
    setPassword("");
  };

  const resetLoginForm = () => {
    setLoginPhone("");
    setLoginPassword("");
  };

  const closeModal = () => {
    setActiveTab(null);
    resetCreateFlow();
    resetLoginForm();
  };

  const sendOtp = async () => {
    if (!phoneNumber.trim()) {
      alert("Please enter a phone number");
      return;
    }
    try {
      setLoading(true);
      const response = await axios.post(`${API_BASE}/SendOtp`, {
        phoneNumber,
      });
      alert(response.data.message);
      setStep("otp");
    } catch (err) {
      alert(err.response?.data?.message || "Unable to send OTP.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (!otp.trim()) {
      alert("Please enter the OTP");
      return;
    }
    try {
      setLoading(true);
      const response = await axios.post(`${API_BASE}/VerifyOtp`, {
        phoneNumber,
        otpVal: Number(otp),
      });
      alert(response.data.message);
      setStep("details");
    } catch (err) {
      alert(err.response?.data?.message || "Invalid OTP.");
    } finally {
      setLoading(false);
    }
  };

  const createCompany = async () => {
    if (!companyName.trim() || !password.trim()) {
      alert("Please enter a company name and password");
      return;
    }
    try {
      setLoading(true);
      const response = await axios.post(`${API_BASE}/AddCompany`, {
        companyName,
        phoneNumber,
        otpVal: Number(otp),
        password,
      });
      alert(response.data.message);
      closeModal();
    } catch (err) {
      alert(err.response?.data?.message || "Unable to create company.");
    } finally {
      setLoading(false);
    }
  };

  const loginToCompany = async () => {
    if (!loginPhone.trim() || !loginPassword.trim()) {
      alert("Please enter your phone number and password");
      return;
    }
    try {
      setLoginLoading(true);
      // LoginToCompany is an HttpGet with plain params, so it goes on the query string
      const response = await axios.get(`${API_BASE}/LoginToCompany`, {
        params: {
          phoneNumber: loginPhone,
          password: loginPassword,
        },
      });

      const loggedInCompany = {
        id: response.data.id,
        name: response.data.name,
        phoneNumber: loginPhone,
      };

      // Swap the whole view to the dashboard — URL/route is untouched
      setCompany(loggedInCompany);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedInCompany));
      closeModal();
    } catch (err) {
      alert(err.response?.data?.message || "Invalid phone number or password.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setCompany(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  // ── Logged in: render the dashboard in place of the auth screen ──
  if (company) {
    return <CompanyDashboard company={company} onLogout={handleLogout} />;
  }

  return (
    <div className="auth-container">
      {/* ...unchanged from here down — same JSX/styles as before... */}
      <style>{`
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        .auth-container {
          min-height: 100vh;
          min-height: 100dvh; /* handles mobile browser chrome resizing */
          background-color: #0f172a;
          color: #f8fafc;
          font-family: system-ui, -apple-system, sans-serif;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          padding: 20px 16px;
        }

        .desktop-only {
          display: none;
        }

        .mobile-only {
          display: flex;
          flex-direction: column;
          gap: 14px;
          width: 100%;
          max-width: 360px;
        }

        @media (min-width: 768px) {
          .desktop-only {
            display: block;
          }
          .desktop-grid {
            display: grid !important;
            grid-template-columns: 1fr 1fr;
            gap: 24px;
            max-width: 896px;
            width: 100%;
          }
          .mobile-only {
            display: none !important;
          }
        }

        .header {
          max-width: 800px;
          width: 100%;
          text-align: center;
          margin-bottom: 48px;
        }

        .badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 4px 12px;
          border-radius: 9999px;
          background-color: rgba(79, 70, 229, 0.1);
          color: #818cf8;
          font-size: 14px;
          font-weight: 500;
          border: 1px solid rgba(79, 70, 229, 0.2);
          margin-bottom: 16px;
        }

        .title {
          font-size: 36px;
          font-weight: 700;
          color: #ffffff;
          margin-bottom: 16px;
          letter-spacing: -0.025em;
        }

        .subtitle {
          color: #94a3b8;
          font-size: 18px;
          max-width: 576px;
          margin: 0 auto;
          line-height: 1.6;
        }

        /* Mobile intro copy, shown above the two stacked buttons */
        .mobile-header {
          text-align: center;
          margin-bottom: 8px;
        }

        .mobile-header .badge {
          margin-bottom: 12px;
        }

        .mobile-header .title {
          font-size: 26px;
          margin-bottom: 8px;
        }

        .mobile-header .subtitle {
          font-size: 14px;
          line-height: 1.5;
        }

        .btn-mobile-create {
          width: 100%;
          padding: 16px 24px;
          border-radius: 12px;
          background-color: #4f46e5;
          color: #ffffff;
          font-size: 17px;
          font-weight: 600;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          box-shadow: 0 10px 15px -3px rgba(79, 70, 229, 0.3);
          transition: transform 0.1s ease, background-color 0.2s ease;
          min-height: 52px; /* comfortable tap target */
        }

        .btn-mobile-create:active {
          transform: scale(0.98);
        }

        .btn-mobile-login {
          width: 100%;
          padding: 16px 24px;
          border-radius: 12px;
          background-color: #1e293b;
          color: #f8fafc;
          font-size: 17px;
          font-weight: 600;
          border: 1px solid #334155;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          transition: transform 0.1s ease, background-color 0.2s ease;
          min-height: 52px;
        }

        .btn-mobile-login:active {
          transform: scale(0.98);
        }

        .card {
          background-color: rgba(30, 41, 59, 0.8);
          border: 1px solid #334155;
          border-radius: 16px;
          padding: 32px;
          cursor: pointer;
          transition: all 0.3s ease;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }

        .card:hover {
          transform: translateY(-4px);
          border-color: #475569;
          box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3);
        }

        .card-icon-box {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 16px;
        }

        .card-icon-indigo {
          background-color: rgba(79, 70, 229, 0.1);
          color: #818cf8;
        }

        .card-icon-emerald {
          background-color: rgba(16, 185, 129, 0.1);
          color: #34d399;
        }

        .card-title {
          font-size: 24px;
          font-weight: 700;
          color: #ffffff;
          margin-bottom: 8px;
        }

        .card-desc {
          color: #94a3b8;
          font-size: 14px;
          line-height: 1.6;
          margin-bottom: 24px;
        }

        .btn-card {
          width: 100%;
          padding: 12px 16px;
          border-radius: 12px;
          font-weight: 500;
          font-size: 15px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          border: none;
        }

        .btn-card-indigo {
          background-color: #4f46e5;
          color: #ffffff;
        }

        .btn-card-slate {
          background-color: #334155;
          color: #ffffff;
        }

        /* Modal: bottom-sheet style on small screens, centered dialog from tablet up */
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: rgba(2, 6, 23, 0.8);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding: 0;
          z-index: 50;
        }

        @media (min-width: 640px) {
          .modal-overlay {
            align-items: center;
            padding: 16px;
          }
        }

        .modal-content {
          background-color: #1e293b;
          border: 1px solid #334155;
          border-radius: 20px 20px 0 0;
          padding: 20px 20px calc(20px + env(safe-area-inset-bottom, 0px));
          max-width: 448px;
          width: 100%;
          position: relative;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
          max-height: 92vh;
          max-height: 92dvh;
          overflow-y: auto;
        }

        @media (min-width: 640px) {
          .modal-content {
            border-radius: 16px;
            padding: 24px;
            max-height: 88vh;
          }
        }

        .close-btn {
          position: absolute;
          top: 12px;
          right: 12px;
          background: none;
          border: none;
          color: #94a3b8;
          font-size: 20px;
          font-weight: bold;
          cursor: pointer;
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
        }

        .close-btn:hover, .close-btn:active {
          color: #ffffff;
          background-color: rgba(148, 163, 184, 0.1);
        }

        .modal-drag-handle {
          width: 40px;
          height: 4px;
          border-radius: 4px;
          background-color: #334155;
          margin: 0 auto 12px;
        }

        @media (min-width: 640px) {
          .modal-drag-handle {
            display: none;
          }
        }

        .form-title {
          font-size: 19px;
          font-weight: 700;
          color: #ffffff;
          margin-bottom: 4px;
          padding-right: 32px; /* keep clear of the close button */
        }

        .form-subtitle {
          font-size: 13px;
          color: #94a3b8;
          margin-bottom: 16px;
          line-height: 1.5;
        }

        .form-group {
          margin-bottom: 16px;
        }

        .form-label {
          display: block;
          font-size: 14px;
          font-weight: 500;
          color: #cbd5e1;
          margin-bottom: 6px;
        }

        .form-input {
          width: 100%;
          padding: 12px 16px;
          background-color: #0f172a;
          border: 1px solid #334155;
          border-radius: 8px;
          color: #ffffff;
          font-size: 16px; /* prevents iOS Safari auto-zoom on focus */
          outline: none;
        }

        .form-input:focus {
          border-color: #4f46e5;
        }

        .submit-btn {
          width: 100%;
          padding: 13px 16px;
          background-color: #4f46e5;
          color: #ffffff;
          font-weight: 500;
          font-size: 15px;
          border-radius: 8px;
          border: none;
          cursor: pointer;
          margin-top: 8px;
          min-height: 48px;
        }

        .submit-btn:active {
          transform: scale(0.98);
        }

        .submit-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .submit-btn-emerald {
          background-color: #10b981;
        }

        .link-btn {
          background: none;
          border: none;
          color: #818cf8;
          font-size: 13px;
          cursor: pointer;
          margin-top: 14px;
          text-align: center;
          width: 100%;
          padding: 8px; /* bigger tap target than the text alone */
        }

        .step-dots {
          display: flex;
          gap: 6px;
          margin-bottom: 20px;
        }

        .step-dot {
          height: 4px;
          flex: 1;
          border-radius: 4px;
          background-color: #334155;
        }

        .step-dot.active {
          background-color: #4f46e5;
        }
      `}</style>

      {/* ----------------- DESKTOP ONLY HEADER ----------------- */}
      <div className="desktop-only header">
        <div className="badge">
          <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
          </svg>
          PunchIn
        </div>
        <h1 className="title">Welcome to PunchIn</h1>
        <p className="subtitle">
          Get started by setting up a new organization or logging into your existing company workspace.
        </p>
      </div>

      {/* ----------------- MOBILE VIEW: STACKED BUTTONS ONLY ----------------- */}
      <div className="mobile-only">
        <div className="mobile-header">
          <div className="badge">
            <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
            </svg>
            PunchIn
          </div>
          <h1 className="title">Welcome to PunchIn</h1>
          <p className="subtitle">
            Set up a new organization or log in to your existing workspace.
          </p>
        </div>

        <button onClick={() => setActiveTab('create')} className="btn-mobile-create">
          <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5m0 0h4m-4 0V11m0 0V7a2 2 0 012-2h2a2 2 0 012 2v4m-6 0h6" />
          </svg>
          Create Company
        </button>

        <button onClick={() => setActiveTab('login')} className="btn-mobile-login">
          <svg width="24" height="24" stroke="#34d399" fill="none" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
          </svg>
          Log In
        </button>
      </div>

      {/* ----------------- DESKTOP VIEW: CARDS ----------------- */}
      <div className="desktop-only desktop-grid">
        <div onClick={() => setActiveTab('create')} className="card">
          <div>
            <div className="card-icon-box card-icon-indigo">
              <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5m0 0h4m-4 0V11m0 0V7a2 2 0 012-2h2a2 2 0 012 2v4m-6 0h6" />
              </svg>
            </div>
            <h2 className="card-title">Create Company</h2>
            <p className="card-desc">
              Set up a new organization workspace, invite your team, and configure custom domain & billing settings.
            </p>
          </div>
          <button className="btn-card btn-card-indigo">Get Started →</button>
        </div>

        <div onClick={() => setActiveTab('login')} className="card">
          <div>
            <div className="card-icon-box card-icon-emerald">
              <svg width="24" height="24" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
            </div>
            <h2 className="card-title">Sign In</h2>
            <p className="card-desc">
              Access your existing account, switch between organizations, or respond to pending invitations.
            </p>
          </div>
          <button className="btn-card btn-card-slate">Log In →</button>
        </div>
      </div>

      {/* ----------------- INTERACTIVE MODAL ----------------- */}
      {activeTab && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-drag-handle" />
            <button onClick={closeModal} className="close-btn" aria-label="Close">✕</button>

            {activeTab === 'create' ? (
              <form onSubmit={(e) => e.preventDefault()}>
                <div className="step-dots">
                  <div className={`step-dot ${step === 'phone' || step === 'otp' || step === 'details' ? 'active' : ''}`} />
                  <div className={`step-dot ${step === 'otp' || step === 'details' ? 'active' : ''}`} />
                  <div className={`step-dot ${step === 'details' ? 'active' : ''}`} />
                </div>

                {step === 'phone' && (
                  <>
                    <h3 className="form-title">Create New Organization</h3>
                    <p className="form-subtitle">Enter your phone number — we'll send you an OTP on WhatsApp.</p>
                    <div className="form-group">
                      <label className="form-label">Phone Number</label>
                      <input
                        type="tel"
                        inputMode="tel"
                        placeholder="9876543210"
                        className="form-input"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="submit-btn"
                      onClick={sendOtp}
                      disabled={loading}
                    >
                      {loading ? "Sending..." : "Send OTP"}
                    </button>
                  </>
                )}

                {step === 'otp' && (
                  <>
                    <h3 className="form-title">Verify Your Number</h3>
                    <p className="form-subtitle">Enter the 4-digit OTP sent to {phoneNumber} on WhatsApp.</p>
                    <div className="form-group">
                      <label className="form-label">OTP</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="1234"
                        className="form-input"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      />
                    </div>
                    <button
                      type="button"
                      className="submit-btn"
                      onClick={verifyOtp}
                      disabled={loading}
                    >
                      {loading ? "Verifying..." : "Verify OTP"}
                    </button>
                    <button type="button" className="link-btn" onClick={sendOtp} disabled={loading}>
                      Didn't get it? Resend OTP
                    </button>
                  </>
                )}

                {step === 'details' && (
                  <>
                    <h3 className="form-title">Set Up Your Company</h3>
                    <p className="form-subtitle">Number verified — now choose a company name and password.</p>
                    <div className="form-group">
                      <label className="form-label">Company Name</label>
                      <input
                        type="text"
                        placeholder="Acme Corp"
                        className="form-input"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Password</label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        className="form-input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="submit-btn"
                      onClick={createCompany}
                      disabled={loading}
                    >
                      {loading ? "Creating..." : "Create Workspace"}
                    </button>
                  </>
                )}
              </form>
            ) : (
              <form onSubmit={(e) => e.preventDefault()}>
                <h3 className="form-title">Welcome Back</h3>
                <p className="form-subtitle">Log in with your registered phone number and password.</p>
                <div className="form-group">
                  <label className="form-label">Phone Number</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="9876543210"
                    className="form-input"
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Password</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    className="form-input"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="submit-btn submit-btn-emerald"
                  onClick={loginToCompany}
                  disabled={loginLoading}
                >
                  {loginLoading ? "Logging in..." : "Log In"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}