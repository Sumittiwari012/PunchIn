import React, { useState, useRef, useEffect } from "react";

// Same origin by default — point this at your API host if the frontend
// is served from somewhere else (e.g. a separate static host / CDN).
const API_BASE_URL = "https://punchin.runasp.net";

const RESEND_COOLDOWN_SECONDS = 30;

// localStorage key the verified profile is cached under. Keep this in
// sync with anywhere else in the app that reads the cached profile back
// out (e.g. on app load, to skip straight past the login screen).
const PROFILE_STORAGE_KEY = "punchin_profile";

async function postJson(path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // no JSON body — fall through, res.ok / status still checked below
  }

  if (!res.ok) {
    const message = data?.message || `Request failed (${res.status}).`;
    throw new Error(message);
  }

  return data;
}

function isValidPhone(phone) {
  // Loosen/tighten to match whatever format SendOtp actually expects
  // (e.g. E.164 vs bare 10-digit). This just blocks obviously-empty input.
  return /^\+?[0-9]{7,15}$/.test(phone.trim());
}

/**
 * Two-step phone + WhatsApp OTP login.
 *
 * Step 1 (phase "phone"):  POST /api/Employee/SendOtp   { phoneNumber }
 * Step 2 (phase "otp"):    POST /api/Employee/VerifyOtp  { phoneNumber, otpVal }
 *
 * On success, VerifyOtp returns:
 *   { message, userId, userTypeId, userTypeName, name, isAdmin, officeId, companyId }
 *
 * Note the API sends the employee's display name back as `name` (sourced
 * from MUserDetail.userName server-side) — it's remapped to `userName`
 * below since that's the field EmployeeIndividualSection/EmployeeHome
 * etc. read from the cached profile.
 *
 * Calls onAuthenticated(profile) once verification succeeds; the parent
 * (EmployeeIndividualSection) persists that to localStorage.
 */
export default function PhoneOtpLogin({ onAuthenticated }) {
  if (typeof onAuthenticated !== "function") {
    // Surfaces the real cause instead of a bare "is not a function" crash
    // at the call site inside handleVerifyOtp.
    console.error(
      "PhoneOtpLogin: missing required onAuthenticated prop (must be a function). " +
        "Check how <PhoneOtpLogin /> is being rendered."
    );
  }

  const [phase, setPhase] = useState("phone"); // 'phone' | 'otp'
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  const otpInputRef = useRef(null);

  useEffect(() => {
    if (phase === "otp") {
      otpInputRef.current?.focus();
    }
  }, [phase]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setError("");

    if (!isValidPhone(phoneNumber)) {
      setError("Enter a valid phone number.");
      return;
    }

    setLoading(true);
    try {
      await postJson("/api/Employee/SendOtp", { phoneNumber: phoneNumber.trim() });
      setPhase("otp");
      setOtp("");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err.message || "Could not send OTP. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || loading) return;
    setError("");
    setLoading(true);
    try {
      await postJson("/api/Employee/SendOtp", { phoneNumber: phoneNumber.trim() });
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err.message || "Could not resend OTP. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    setError("");

    const otpVal = Number(otp);
    if (!otp || Number.isNaN(otpVal)) {
      setError("Enter the OTP you received.");
      return;
    }

    setLoading(true);
    try {
      const data = await postJson("/api/Employee/VerifyOtp", {
        phoneNumber: phoneNumber.trim(),
        otpVal,
      });

      const profile = {
        userId: data.userId,
        userTypeId: data.userTypeId,
        userTypeName: data.userTypeName,
        // API returns the display name as `name` — fall back to the
        // phone number only if it ever comes back empty.
        userName: data.name || phoneNumber.trim(),
        isAdmin: !!data.isAdmin,
        mobileNumber: phoneNumber.trim(),
        officeId: data.officeId,
        companyId: data.companyId,
      };

      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      } catch (storageErr) {
        // Storage can fail in private/incognito mode or when quota is
        // exceeded — sign-in should still succeed for this session even
        // if the profile can't be cached for next time.
        console.error("PhoneOtpLogin: could not save profile to localStorage.", storageErr);
      }

      if (typeof onAuthenticated === "function") {
        onAuthenticated(profile);
      } else {
        setError(
          "Verified, but the app can't complete sign-in (onAuthenticated prop missing on PhoneOtpLogin)."
        );
      }
    } catch (err) {
      setError(err.message || "Invalid or expired OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleChangeNumber = () => {
    setPhase("phone");
    setOtp("");
    setError("");
    setCooldown(0);
  };

  return (
    <div className="otp-shell">
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }

        .otp-shell {
          min-height: 100vh;
          background-color: #0f172a;
          color: #f8fafc;
          font-family: system-ui, -apple-system, sans-serif;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
        }

        .otp-card {
          width: 100%;
          max-width: 360px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .otp-brand {
          text-align: center;
          font-size: 20px;
          font-weight: 700;
          letter-spacing: 0.02em;
          margin-bottom: 4px;
        }

        .otp-heading { font-size: 16px; font-weight: 700; }
        .otp-subtext { font-size: 13px; color: #94a3b8; margin-top: 4px; line-height: 1.5; }

        .otp-field-label {
          font-size: 12px;
          font-weight: 600;
          color: #94a3b8;
          margin-bottom: 6px;
          display: block;
        }

        .otp-input {
          width: 100%;
          background-color: rgba(30, 41, 59, 0.8);
          border: 1px solid #334155;
          border-radius: 10px;
          padding: 13px 14px;
          font-size: 15px;
          color: #f8fafc;
          outline: none;
        }
        .otp-input:focus { border-color: #4f46e5; }
        .otp-input.otp-digits {
          letter-spacing: 0.35em;
          font-weight: 700;
          text-align: center;
        }

        .otp-submit {
          width: 100%;
          padding: 13px 14px;
          border-radius: 10px;
          border: none;
          cursor: pointer;
          background: linear-gradient(160deg, #4f46e5, #4338ca);
          color: #fff;
          font-size: 14px;
          font-weight: 700;
        }
        .otp-submit:disabled { opacity: 0.6; cursor: not-allowed; }

        .otp-error {
          font-size: 13px;
          color: #fca5a5;
          text-align: center;
          background-color: rgba(248, 113, 113, 0.08);
          border: 1px solid rgba(248, 113, 113, 0.2);
          border-radius: 8px;
          padding: 8px 12px;
        }

        .otp-links {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
        }
        .otp-link {
          background: none;
          border: none;
          color: #a5b4fc;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
        }
        .otp-link:disabled { color: #475569; cursor: not-allowed; }
      `}</style>

      <div className="otp-card">
        <div className="otp-brand">PunchIn</div>

        {phase === "phone" ? (
          <form onSubmit={handleSendOtp} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <div className="otp-heading">Sign in</div>
              <div className="otp-subtext">We'll send a one-time code to your WhatsApp number.</div>
            </div>

            <div>
              <label className="otp-field-label" htmlFor="phone">Phone number</label>
              <input
                id="phone"
                className="otp-input"
                type="tel"
                inputMode="tel"
                placeholder="e.g. +919876543210"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                autoFocus
              />
            </div>

            {error && <div className="otp-error">{error}</div>}

            <button className="otp-submit" type="submit" disabled={loading}>
              {loading ? "Sending…" : "Send OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <div className="otp-heading">Enter the code</div>
              <div className="otp-subtext">
                Sent via WhatsApp to <strong>{phoneNumber}</strong>
              </div>
            </div>

            <div>
              <label className="otp-field-label" htmlFor="otp">One-time code</label>
              <input
                id="otp"
                ref={otpInputRef}
                className="otp-input otp-digits"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                placeholder="••••"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>

            {error && <div className="otp-error">{error}</div>}

            <button className="otp-submit" type="submit" disabled={loading}>
              {loading ? "Verifying…" : "Verify & Continue"}
            </button>

            <div className="otp-links">
              <button type="button" className="otp-link" onClick={handleChangeNumber} disabled={loading}>
                Change number
              </button>
              <button
                type="button"
                className="otp-link"
                onClick={handleResend}
                disabled={loading || cooldown > 0}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}