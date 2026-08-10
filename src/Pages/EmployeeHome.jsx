import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./EmployeeHome.css";

const ATTENDANCE_API_BASE = "https://punchin.runasp.net/api/Attendance";
const FINGERPRINT_KEY = "attendance_device_fingerprint";
const RING_CYCLE_MS = 12 * 60 * 60 * 1000; // dial repeats every 12h, like a clock face

function formatTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function formatDate(iso) {
  return new Date(iso).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}
function formatElapsed(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

// Stable per-browser identifier. Not a real hardware fingerprint — a
// persisted random id, which is what the backend's "same device" and
// "one device per day" checks actually need.
function getDeviceFingerprint() {
  let fp = localStorage.getItem(FINGERPRINT_KEY);
  if (!fp) {
    fp = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(FINGERPRINT_KEY, fp);
  }
  return fp;
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location isn't available on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      () => reject(new Error("Turn on location access to punch in.")),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

// 12 tick marks around the dial, like an analog clock face.
function DialTicks({ radius = 90 }) {
  return Array.from({ length: 12 }).map((_, i) => {
    const angle = (i / 12) * 2 * Math.PI - Math.PI / 2;
    const outer = radius + 10;
    const inner = radius + (i % 3 === 0 ? 2 : 5);
    const x1 = 100 + outer * Math.cos(angle);
    const y1 = 100 + outer * Math.sin(angle);
    const x2 = 100 + inner * Math.cos(angle);
    const y2 = 100 + inner * Math.sin(angle);
    return (
      <line
        key={i}
        x1={x1} y1={y1} x2={x2} y2={y2}
        className={i % 3 === 0 ? "dial-tick dial-tick--major" : "dial-tick"}
      />
    );
  });
}

export default function EmployeeHome({ user }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [punching, setPunching] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  // "in" | "out" | null — set when the dial is tapped, cleared on confirm/cancel
  const [pendingAction, setPendingAction] = useState(null);

  const deviceFingerprint = useMemo(getDeviceFingerprint, []);
  const openLog = logs.find((l) => !l.logoutDateTime);

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.userId]);

  useEffect(() => {
    if (!openLog) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [openLog]);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${ATTENDANCE_API_BASE}/GetAttendance`, {
        params: { userId: user.userId },
      });
      setLogs(response.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  };

  // Tapping the dial only opens the confirmation — it never calls the API directly.
  const requestPunch = () => {
    if (busy) return;
    setError("");
    setPendingAction(openLog ? "out" : "in");
  };

  const cancelPunch = () => setPendingAction(null);

  const confirmPunch = async () => {
    const action = pendingAction;
    setPendingAction(null);
    setError("");
    try {
      setLocating(true);
      const coords = await getPosition();
      setLocating(false);
      setPunching(true);

      const endpoint = action === "out" ? "Logout" : "Login";
      await axios.post(`${ATTENDANCE_API_BASE}/${endpoint}`, {
        userId: user.userId,
        latitude: coords.latitude,
        longitude: coords.longitude,
        deviceFingerprint,
      });

      await fetchLogs();
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Unable to record attendance.");
    } finally {
      setLocating(false);
      setPunching(false);
    }
  };

  const elapsedMs = openLog ? now - new Date(openLog.loginDateTime).getTime() : 0;
  const elapsed = openLog ? formatElapsed(elapsedMs) : null;
  const busy = locating || punching;

  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const progress = openLog ? (elapsedMs % RING_CYCLE_MS) / RING_CYCLE_MS : 0;
  const dashOffset = circumference * (1 - progress);

  const buttonLabel = locating ? "Locating…" : punching ? "Saving…" : openLog ? "Punch out" : "Punch in";

  return (
    <div className="home-view">
      {/* Small, scoped styles for the late/early badges GetAttendance now
          returns (lateLogin / earlyLogout) — kept inline so nothing needs
          to be hand-merged into EmployeeHome.css. */}
      <style>{HISTORY_BADGE_STYLES}</style>

      <div className="punch-card">
        <button
          className={`dial ${openLog ? "dial--active" : ""} ${busy ? "dial--busy" : ""}`}
          onClick={requestPunch}
          disabled={busy}
          aria-label={buttonLabel}
        >
          <svg viewBox="0 0 200 200" className="dial-svg">
            <circle cx="100" cy="100" r={radius} className="dial-track" />
            <DialTicks radius={radius} />
            {openLog && (
              <circle
                cx="100" cy="100" r={radius}
                className="dial-progress"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            )}
          </svg>
          <div className="dial-center">
            {openLog ? (
              <>
                <span className="dial-elapsed">{elapsed}</span>
                <span className="dial-caption">punched in</span>
              </>
            ) : (
              <>
                <span className="dial-cta">{buttonLabel}</span>
                <span className="dial-caption">tap to punch in</span>
              </>
            )}
          </div>
        </button>

        <div className="punch-status">
          {openLog ? (
            <>
              Punched in since {formatTime(openLog.loginDateTime)} at {openLog.officeName}
              {openLog.lateLogin && <span className="history-badge history-badge--late">Late</span>}
            </>
          ) : (
            "Not punched in"
          )}
        </div>

        {error && <div className="punch-error" role="alert">{error}</div>}
      </div>

      <div className="history-card">
        <h3 className="history-heading">Recent attendance</h3>
        {loading ? (
          <div className="empty-state">Loading…</div>
        ) : logs.length === 0 ? (
          <div className="empty-state">No attendance recorded yet. Punch in to start.</div>
        ) : (
          <table className="history-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Punch in</th>
                <th>Punch out</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>{formatDate(l.loginDateTime)}</td>
                  <td>
                    <span className="history-cell-time">{formatTime(l.loginDateTime)}</span>
                    {l.lateLogin && <span className="history-badge history-badge--late">Late</span>}
                  </td>
                  <td>
                    <span className="history-cell-time">{formatTime(l.logoutDateTime)}</span>
                    {l.earlyLogout && <span className="history-badge history-badge--early">Early</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pendingAction && (
        <div className="confirm-overlay" onClick={cancelPunch}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">
              {pendingAction === "in" ? "Punch in now?" : "Punch out now?"}
            </div>
            <div className="confirm-body">
              {pendingAction === "in"
                ? "This records your arrival time and location."
                : "This ends your current session and records your departure time and location."}
            </div>
            <div className="confirm-actions">
              <button className="confirm-btn confirm-btn--ghost" onClick={cancelPunch}>
                Cancel
              </button>
              <button className="confirm-btn confirm-btn--solid" onClick={confirmPunch}>
                {pendingAction === "in" ? "Punch in" : "Punch out"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Scoped styles for the late-login / early-logout badges. Colors are
// generic amber/red so they read fine regardless of EmployeeHome.css's
// palette — adjust here if you want them to match a specific theme.
const HISTORY_BADGE_STYLES = `
.history-cell-time { margin-right: 6px; }
.history-badge {
  display: inline-block;
  font-size: 0.68em;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 2px 7px;
  border-radius: 999px;
  vertical-align: middle;
  white-space: nowrap;
}
.history-badge--late {
  color: #b45309;
  background: rgba(217, 119, 6, 0.14);
  border: 1px solid rgba(217, 119, 6, 0.3);
}
.history-badge--early {
  color: #b91c1c;
  background: rgba(220, 38, 38, 0.12);
  border: 1px solid rgba(220, 38, 38, 0.28);
}
.punch-status .history-badge { margin-left: 8px; }
`;