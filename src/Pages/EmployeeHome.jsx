import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, AlertCircle } from "lucide-react";

const ATTENDANCE_API_BASE = "https://punchin.runasp.net/api/Attendance";
const FINGERPRINT_KEY = "attendance_device_fingerprint";

function formatTime(iso) {
  if (!iso) return "—";

  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString([], {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

// Stable per-browser identifier.
// This is a persisted random ID, not a hardware fingerprint.
function getDeviceFingerprint() {
  let fp = localStorage.getItem(FINGERPRINT_KEY);

  if (!fp) {
    fp =
      window.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;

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
      {
        enableHighAccuracy: true,
        timeout: 10000,
      }
    );
  });
}

// Small fetch wrapper so the rest of the component reads the same way
// axios used to — GET with query params, POST with a JSON body, and a
// thrown Error with a readable .message on failure either way.
async function apiRequest(method, path, { params, body } = {}) {
  const url = new URL(`${ATTENDANCE_API_BASE}${path}`);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, value);
      }
    });
  }

  const res = await fetch(url.toString(), {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // No JSON body — fine for empty responses.
  }

  if (!res.ok) {
    throw new Error(data?.message || `Request failed (${res.status})`);
  }

  return data;
}

// A 3x3 grid of tiles that continuously cycle through the six classic
// Rubik's-cube colors on staggered delays, giving a "still shuffling /
// solving" impression. Pure CSS animation — no photo or hand ever
// appears, since nothing is fetched from anywhere.
function CubeShuffle() {
  return (
    <div className="cube-grid" aria-hidden="true">
      {Array.from({ length: 9 }).map((_, i) => (
        <span
          key={i}
          className="cube-tile"
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </div>
  );
}

export default function EmployeeHome({ user = { userId: "demo-user" } }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [punching, setPunching] = useState(false);
  const [error, setError] = useState("");

  // "in" | "out" | null
  const [pendingAction, setPendingAction] = useState(null);

  // "in" | "out" | null — which action is currently mid-flight
  // (locating/saving), so the dial knows whether to show the
  // rubik's-cube shuffle during the busy state.
  const [activeAction, setActiveAction] = useState(null);

  // "in" | "out" | null — briefly set right after a successful punch,
  // drives the success face on the dial (smiley for "in", sleepy for
  // "out") for ~1.4s before settling back to the resting state.
  const [justCompleted, setJustCompleted] = useState(null);
  const completeTimerRef = useRef(null);

  // Cycles through "working" emojis while locating/saving a punch-in.
  // Punch-out busy uses the rubik's-cube shuffle instead — see
  // dial-center JSX below.
  const BUSY_EMOJIS = ["🤔", "📍", "⏳", "📡"];
  const [busyFrame, setBusyFrame] = useState(0);

  const deviceFingerprint = useMemo(getDeviceFingerprint, []);

  const openLog = logs.find((l) => !l.logoutDateTime);
  const busy = locating || punching;

  useEffect(() => {
    fetchLogs();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.userId]);

  // Clean up the success-animation timer if we unmount mid-animation.
  useEffect(() => {
    return () => {
      if (completeTimerRef.current) {
        clearTimeout(completeTimerRef.current);
      }
    };
  }, []);

  // Cycle the "working" emoji while locating or saving.
  useEffect(() => {
    if (!busy) {
      setBusyFrame(0);
      return;
    }

    const id = setInterval(() => {
      setBusyFrame((f) => (f + 1) % BUSY_EMOJIS.length);
    }, 450);

    return () => clearInterval(id);

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const fetchLogs = async () => {
    try {
      setLoading(true);

      const data = await apiRequest("GET", "/GetAttendance", {
        params: { userId: user.userId },
      });

      setLogs(data || []);
    } catch (err) {
      setError(err.message || "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  };

  // Tapping the dial opens confirmation.
  const requestPunch = () => {
    if (busy) return;

    setError("");
    setPendingAction(openLog ? "out" : "in");
  };

  const cancelPunch = () => {
    setPendingAction(null);
  };

  const confirmPunch = async () => {
    const action = pendingAction;

    setPendingAction(null);
    setError("");
    setActiveAction(action);

    try {
      setLocating(true);

      const coords = await getPosition();

      setLocating(false);
      setPunching(true);

      const endpoint = action === "out" ? "/Logout" : "/Login";

      await apiRequest("POST", endpoint, {
        body: {
          userId: user.userId,
          latitude: coords.latitude,
          longitude: coords.longitude,
          deviceFingerprint,
        },
      });

      await fetchLogs();

      // Trigger the success animation, then let it settle back to idle.
      setJustCompleted(action);

      if (completeTimerRef.current) {
        clearTimeout(completeTimerRef.current);
      }

      completeTimerRef.current = setTimeout(() => {
        setJustCompleted(null);
      }, 1400);
    } catch (err) {
      setError(err.message || "Unable to record attendance.");
    } finally {
      setLocating(false);
      setPunching(false);
      setActiveAction(null);
    }
  };

  const buttonLabel = locating
    ? "Locating…"
    : punching
    ? "Saving…"
    : openLog
    ? "Punch out"
    : "Punch in";

  // Dial size
  const radius = 90;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="home-view">
      <style>{STYLES}</style>

      <div className="punch-card">
        <button
          className={`dial ${openLog ? "dial--active" : ""} ${
            busy ? "dial--busy" : ""
          } ${justCompleted ? "dial--success" : ""}`}
          onClick={requestPunch}
          disabled={busy}
          aria-label={buttonLabel}
        >
          <svg viewBox="0 0 200 200" className="dial-svg">
            <circle cx="100" cy="100" r={radius} className="dial-track" />

            {busy && (
              <circle
                cx="100"
                cy="100"
                r={radius}
                className="dial-progress"
                style={{
                  strokeDasharray: circumference,
                  strokeDashoffset: circumference * 0.75,
                }}
              />
            )}

            {justCompleted && (
              <circle
                cx="100"
                cy="100"
                r={radius}
                className={`dial-ripple dial-ripple--${justCompleted}`}
              />
            )}
          </svg>

          <div className="dial-center">
            {/* Order matters: success states win over busy, busy wins over idle. */}
            {justCompleted === "out" ? (
              <span key="out" className="dial-emoji dial-emoji--pop" aria-hidden="true">
                😴
              </span>
            ) : justCompleted === "in" ? (
              <span key="in" className="dial-emoji dial-emoji--pop" aria-hidden="true">
                😊
              </span>
            ) : busy && activeAction === "out" ? (
              <div className="dial-cube-wrap dial-emoji--busy" aria-hidden="true">
                <CubeShuffle />
              </div>
            ) : busy ? (
              <span className="dial-emoji dial-emoji--busy" aria-hidden="true">
                {BUSY_EMOJIS[busyFrame]}
              </span>
            ) : openLog ? (
              <div className="dial-cube-wrap" aria-hidden="true">
                <CubeShuffle />
              </div>
            ) : (
              <span className="dial-emoji dial-emoji--drowsy" aria-hidden="true">
                😴
                <span className="dial-zzz" aria-hidden="true">
                  <span>z</span>
                  <span>z</span>
                  <span>z</span>
                </span>
              </span>
            )}

            {!justCompleted && (
              <>
                {openLog ? (
                  <span className="dial-caption">punched in</span>
                ) : (
                  <>
                    <span className="dial-cta">{buttonLabel}</span>
                    <span className="dial-caption">tap to punch in</span>
                  </>
                )}
              </>
            )}
          </div>
        </button>

        <div
          className={`punch-status ${
            justCompleted ? "punch-status--flash" : ""
          }`}
        >
          {justCompleted ? (
            justCompleted === "in" ? (
              "Punched in ✓"
            ) : (
              "Punched out ✓"
            )
          ) : openLog ? (
            <>
              <MapPin size={14} className="punch-status-icon" />
              Punched in since {formatTime(openLog.loginDateTime)} at{" "}
              {openLog.officeName}
              {openLog.lateLogin && (
                <span className="history-badge history-badge--late">
                  Late
                </span>
              )}
            </>
          ) : (
            "Not punched in"
          )}
        </div>

        {error && (
          <div className="punch-error" role="alert">
            <AlertCircle size={15} />
            {error}
          </div>
        )}
      </div>

      <div className="history-card">
        <h3 className="history-heading">Recent attendance</h3>

        {loading ? (
          <div className="empty-state">Loading…</div>
        ) : logs.length === 0 ? (
          <div className="empty-state">
            No attendance recorded yet. Punch in to start.
          </div>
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
                    <span className="history-cell-time">
                      {formatTime(l.loginDateTime)}
                    </span>

                    {l.lateLogin && (
                      <span className="history-badge history-badge--late">
                        Late
                      </span>
                    )}
                  </td>

                  <td>
                    <span className="history-cell-time">
                      {formatTime(l.logoutDateTime)}
                    </span>

                    {l.earlyLogout && (
                      <span className="history-badge history-badge--early">
                        Early
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pendingAction && (
        <div className="confirm-overlay" onClick={cancelPunch}>
          <div
            className="confirm-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            {pendingAction === "out" && (
              <div className="confirm-emoji" aria-hidden="true">
                👍
              </div>
            )}

            <div className="confirm-title">
              {pendingAction === "in" ? "Punch in now?" : "Punch out now?"}
            </div>

            <div className="confirm-body">
              {pendingAction === "in"
                ? "This records your arrival time and location."
                : "This ends your current session and records your departure time and location."}
            </div>

            <div className="confirm-actions">
              <button
                className="confirm-btn confirm-btn--ghost"
                onClick={cancelPunch}
              >
                Cancel
              </button>

              <button
                className="confirm-btn confirm-btn--solid"
                onClick={confirmPunch}
              >
                {pendingAction === "in" ? "Punch in" : "Punch out"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const STYLES = `
:root {
  --ink: #f1f5f9;
  --muted: #93a0b8;
  --border: rgba(255, 255, 255, 0.08);
  --surface: #16213a;
  --surface-2: #1c2942;
  --accent-in: #22c55e;
  --accent-out: #818cf8;
  --warn-text: #fca5a5;
  --warn-bg: rgba(248, 113, 113, 0.12);
}

* { box-sizing: border-box; }

.home-view {
  min-height: 100%;
  background: transparent;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--ink);
  padding: 24px 16px 40px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}

.punch-card, .history-card {
  width: 100%;
  max-width: 420px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 18px;
  padding: 24px 20px;
  box-shadow: 0 10px 30px -18px rgba(0, 0, 0, 0.5);
}

.punch-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

/* --- Dial --- */

.dial {
  position: relative;
  width: 200px;
  height: 200px;
  border-radius: 50%;
  border: none;
  background: radial-gradient(circle at 30% 25%, var(--surface-2), #0e1729);
  box-shadow: 0 12px 24px -14px rgba(0, 0, 0, 0.6), inset 0 0 0 1px var(--border);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  transition: box-shadow 0.2s ease, transform 0.1s ease;
}

.dial:active:not(:disabled) {
  transform: scale(0.98);
}

.dial:disabled {
  cursor: default;
}

.dial--active {
  color: var(--accent-in);
  box-shadow: 0 12px 24px -14px rgba(34, 197, 94, 0.45), inset 0 0 0 2px rgba(34, 197, 94, 0.4);
}

.dial-svg {
  position: absolute;
  inset: 0;
  overflow: visible;
}

.dial-track {
  fill: none;
  stroke: currentColor;
  stroke-opacity: 0.15;
  stroke-width: 6;
}

.dial-progress {
  fill: none;
  stroke: currentColor;
  stroke-width: 6;
  stroke-linecap: round;
  transform-origin: 100px 100px;
  animation: dial-spin 1.1s linear infinite;
}

@keyframes dial-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.dial--busy {
  animation: dial-pulse 1.6s ease-in-out infinite;
}

@keyframes dial-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.03); }
}

.dial-ripple {
  fill: none;
  stroke-width: 4;
  opacity: 0.9;
  transform-origin: 100px 100px;
  animation: dial-ripple-out 0.9s ease-out;
}

.dial-ripple--in { stroke: var(--accent-in); }
.dial-ripple--out { stroke: var(--accent-out); }

@keyframes dial-ripple-out {
  0% { r: 70; opacity: 0.9; stroke-width: 8; }
  100% { r: 110; opacity: 0; stroke-width: 1; }
}

.dial--success {
  animation: dial-success-bounce 0.5s ease-out;
}

@keyframes dial-success-bounce {
  0% { transform: scale(1); }
  40% { transform: scale(1.08); }
  100% { transform: scale(1); }
}

.dial-center {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.dial-cta {
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.dial-caption {
  font-size: 12px;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

/* --- Rubik's cube shuffle (resting-while-punched-in, and processing punch-out) --- */

.dial-cube-wrap {
  width: 84px;
  height: 84px;
  border-radius: 20px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 2px;
  background: #0b1220;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.08);
}

.cube-grid {
  width: 60px;
  height: 60px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 3px;
}

.cube-tile {
  border-radius: 3px;
  animation: cube-shuffle 2.4s ease-in-out infinite;
}

/* Static fallback colors, also what's visible before/without the
   animation running (e.g. reduced-motion) — reads as a scrambled cube. */
.cube-tile:nth-child(1) { background: #ef4444; }
.cube-tile:nth-child(2) { background: #f97316; }
.cube-tile:nth-child(3) { background: #facc15; }
.cube-tile:nth-child(4) { background: #22c55e; }
.cube-tile:nth-child(5) { background: #3b82f6; }
.cube-tile:nth-child(6) { background: #f8fafc; }
.cube-tile:nth-child(7) { background: #ef4444; }
.cube-tile:nth-child(8) { background: #facc15; }
.cube-tile:nth-child(9) { background: #22c55e; }

@keyframes cube-shuffle {
  0%   { background: #ef4444; }
  16%  { background: #f97316; }
  33%  { background: #facc15; }
  50%  { background: #22c55e; }
  66%  { background: #3b82f6; }
  83%  { background: #f8fafc; }
  100% { background: #ef4444; }
}

/* --- Emoji face --- */

.dial-emoji {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 64px;
  line-height: 1;
  user-select: none;
  margin-bottom: 2px;
}

.dial-emoji--busy {
  animation: dial-emoji-cycle 0.45s ease-out;
}

@keyframes dial-emoji-cycle {
  0% { transform: scale(0.7) rotate(-8deg); opacity: 0.4; }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}

.dial-emoji--pop {
  animation: dial-emoji-pop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes dial-emoji-pop {
  0% { transform: scale(0.3); opacity: 0; }
  60% { transform: scale(1.35); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}

.dial-emoji--drowsy {
  animation: dial-emoji-drowsy 3.4s ease-in-out infinite;
}

@keyframes dial-emoji-drowsy {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  50% { transform: rotate(4deg) translateY(2px); }
}

.dial-zzz {
  position: absolute;
  top: -6px;
  right: -18px;
  display: flex;
  gap: 1px;
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
  pointer-events: none;
}

.dial-zzz span {
  opacity: 0;
  animation: dial-zzz-float 2.6s ease-in infinite;
}

.dial-zzz span:nth-child(1) { animation-delay: 0s; font-size: 0.8em; }
.dial-zzz span:nth-child(2) { animation-delay: 0.5s; font-size: 1em; }
.dial-zzz span:nth-child(3) { animation-delay: 1s; font-size: 1.2em; }

@keyframes dial-zzz-float {
  0% { opacity: 0; transform: translate(0, 4px); }
  20% { opacity: 0.9; }
  80% { opacity: 0.3; }
  100% { opacity: 0; transform: translate(6px, -14px); }
}

/* --- Status / error --- */

.punch-status {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13.5px;
  color: var(--muted);
  text-align: center;
}

.punch-status-icon {
  color: var(--accent-in);
  flex-shrink: 0;
}

.punch-status--flash {
  color: var(--accent-in);
  font-weight: 600;
  animation: status-flash-in 0.35s ease-out;
}

@keyframes status-flash-in {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: translateY(0); }
}

.punch-error {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--warn-bg);
  color: var(--warn-text);
  font-size: 12.5px;
  font-weight: 600;
}

/* --- History --- */

.history-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.history-heading {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.empty-state {
  text-align: center;
  padding: 24px 8px;
  color: var(--muted);
  font-size: 13.5px;
}

.history-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.history-table th {
  text-align: left;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  padding: 0 8px 8px 8px;
  border-bottom: 1px solid var(--border);
}

.history-table td {
  padding: 10px 8px;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}

.history-table tr:last-child td {
  border-bottom: none;
}

.history-cell-time {
  margin-right: 6px;
}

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
  color: #fbbf24;
  background: rgba(251, 191, 36, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.3);
}

.history-badge--early {
  color: #fca5a5;
  background: rgba(248, 113, 113, 0.14);
  border: 1px solid rgba(248, 113, 113, 0.3);
}

.punch-status .history-badge {
  margin-left: 2px;
}

/* --- Confirm modal --- */

.confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  z-index: 50;
}

.confirm-dialog {
  width: 100%;
  max-width: 320px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 22px 20px;
  box-shadow: 0 24px 48px -20px rgba(0, 0, 0, 0.7);
}

.confirm-emoji {
  font-size: 56px;
  line-height: 1;
  text-align: center;
  margin-bottom: 10px;
}

.confirm-title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 8px;
}

.confirm-body {
  font-size: 13.5px;
  color: var(--muted);
  line-height: 1.5;
  margin-bottom: 18px;
}

.confirm-actions {
  display: flex;
  gap: 8px;
}

.confirm-btn {
  flex: 1;
  padding: 10px 14px;
  border-radius: 10px;
  font-weight: 700;
  font-size: 13.5px;
  border: 1px solid transparent;
  cursor: pointer;
}

.confirm-btn--ghost {
  background: var(--surface-2);
  border-color: var(--border);
  color: var(--ink);
}

.confirm-btn--ghost:hover {
  background: #24314e;
}

.confirm-btn--solid {
  background: var(--accent-in);
  color: #06210f;
}

.confirm-btn--solid:hover {
  opacity: 0.9;
}

@media (prefers-reduced-motion: reduce) {
  .dial-progress,
  .dial--busy,
  .dial-ripple,
  .dial--success,
  .dial-emoji--busy,
  .dial-emoji--pop,
  .dial-emoji--drowsy,
  .dial-zzz span,
  .cube-tile,
  .punch-status--flash {
    animation: none !important;
  }
}
`;