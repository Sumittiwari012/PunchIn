import React, { useEffect, useState } from "react";
import axios from "axios";

const EMPLOYEE_API_BASE = "https://punchin.runasp.net/api/Employee";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
const DAY_LABEL = {
  0: "Sun", 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat",
};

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

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Profile view backed by GET /api/Employee/GetUserFullDetail?userId=...
 * Fetches on mount using user.userId (from the VerifyOtp session).
 */
export default function EmployeeProfile({ user }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchDetail() {
      try {
        setLoading(true);
        setError("");
        const response = await axios.get(`${EMPLOYEE_API_BASE}/GetUserFullDetail`, {
          params: { userId: user.userId },
        });
        if (!cancelled) setDetail(response.data);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || "Unable to load profile.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (user?.userId) fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [user?.userId]);

  const shiftByDay = new Map(
    (detail?.defaultShiftPattern || []).map((p) => [p.dayOfWeek, p])
  );

  return (
    <div className="ep-view">
      <style>{`
        .ep-view {
          max-width: 460px;
          margin: 0 auto;
          padding: 24px 16px 48px;
          font-family: 'Manrope', system-ui, sans-serif;
          color: #edeef2;
        }
        .ep-hero {
          position: relative;
          background: linear-gradient(160deg, #1b1f27 0%, #232833 100%);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 24px;
          padding: 32px 24px 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          overflow: hidden;
        }
        .ep-hero::before {
          content: "";
          position: absolute;
          top: -60px;
          right: -60px;
          width: 180px;
          height: 180px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(240,166,61,0.25), transparent 70%);
        }
        .ep-avatar {
          width: 76px;
          height: 76px;
          border-radius: 50%;
          background: linear-gradient(135deg, #f0a63d, #35d0b6);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 26px;
          font-weight: 700;
          color: #12151a;
          margin-bottom: 14px;
          box-shadow: 0 8px 24px rgba(240,166,61,0.25);
        }
        .ep-name {
          font-size: 20px;
          font-weight: 700;
        }
        .ep-badge {
          margin-top: 8px;
          display: inline-block;
          padding: 4px 12px;
          border-radius: 999px;
          background: rgba(240,166,61,0.15);
          color: #f0a63d;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }
        .ep-section {
          margin-top: 20px;
          background: #1b1f27;
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 18px;
          padding: 18px 20px;
        }
        .ep-section-title {
          font-size: 12px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #8b92a3;
          margin-bottom: 12px;
        }
        .ep-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 0;
          border-top: 1px solid rgba(255,255,255,0.06);
          font-size: 14px;
        }
        .ep-row:first-of-type { border-top: none; }
        .ep-row-label { color: #8b92a3; }
        .ep-row-value { font-weight: 600; text-align: right; }

        .ep-week-grid {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 6px;
        }
        .ep-day {
          border-radius: 12px;
          padding: 8px 4px;
          text-align: center;
          background: #232833;
          border: 1px solid rgba(255,255,255,0.06);
        }
        .ep-day-label {
          font-size: 10px;
          color: #8b92a3;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .ep-day-shift {
          margin-top: 4px;
          font-size: 11px;
          font-weight: 700;
          color: #edeef2;
        }
        .ep-day--off {
          background: rgba(240,97,92,0.1);
          border-color: rgba(240,97,92,0.25);
        }
        .ep-day--off .ep-day-shift { color: #f0615c; }

        .ep-override {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 12px;
          border-radius: 12px;
          background: #232833;
          font-size: 13px;
          margin-bottom: 8px;
        }
        .ep-override:last-child { margin-bottom: 0; }
        .ep-override-dates { color: #8b92a3; }
        .ep-override-shift { font-weight: 700; }
        .ep-override-shift--off { color: #f0615c; }

        .ep-empty {
          font-size: 13px;
          color: #8b92a3;
          text-align: center;
          padding: 12px 0;
        }
        .ep-skeleton {
          height: 16px;
          border-radius: 8px;
          background: linear-gradient(90deg, #1b1f27 25%, #232833 50%, #1b1f27 75%);
          background-size: 200% 100%;
          animation: ep-shimmer 1.4s infinite;
          margin: 6px 0;
        }
        @keyframes ep-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .ep-error {
          background: rgba(240,97,92,0.12);
          border: 1px solid rgba(240,97,92,0.3);
          color: #f0615c;
          border-radius: 12px;
          padding: 12px 14px;
          font-size: 13px;
          text-align: center;
        }
      `}</style>

      {loading ? (
        <div className="ep-hero">
          <div className="ep-skeleton" style={{ width: 76, height: 76, borderRadius: "50%" }} />
          <div className="ep-skeleton" style={{ width: 140, marginTop: 14 }} />
          <div className="ep-skeleton" style={{ width: 90 }} />
        </div>
      ) : error ? (
        <div className="ep-error">{error}</div>
      ) : (
        <>
          <div className="ep-hero">
            <div className="ep-avatar">{initials(detail?.userName)}</div>
            <div className="ep-name">{detail?.userName || "—"}</div>
            {detail?.userTypeName && <span className="ep-badge">{detail.userTypeName}</span>}
          </div>

          <div className="ep-section">
            <div className="ep-section-title">Contact & role</div>
            <div className="ep-row">
              <span className="ep-row-label">Mobile number</span>
              <span className="ep-row-value">{detail?.mobileNumber ? `+91 ${detail.mobileNumber}` : "—"}</span>
            </div>
            <div className="ep-row">
              <span className="ep-row-label">Office</span>
              <span className="ep-row-value">{detail?.officeName || "—"}</span>
            </div>
            <div className="ep-row">
              <span className="ep-row-label">Company</span>
              <span className="ep-row-value">{detail?.companyName || "—"}</span>
            </div>
            <div className="ep-row">
              <span className="ep-row-label">Reports to</span>
              <span className="ep-row-value">{detail?.reportingToUserName || "—"}</span>
            </div>
          </div>

          <div className="ep-section">
            <div className="ep-section-title">Weekly shift pattern</div>
            <div className="ep-week-grid">
              {DAY_ORDER.map((d) => {
                const shift = shiftByDay.get(d);
                return (
                  <div key={d} className={`ep-day ${!shift ? "ep-day--off" : ""}`}>
                    <div className="ep-day-label">{DAY_LABEL[d]}</div>
                    <div className="ep-day-shift">{shift ? shift.shiftName || "Shift" : "Off"}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ep-section">
            <div className="ep-section-title">Shift overrides</div>
            {detail?.shiftOverrides?.length ? (
              detail.shiftOverrides.map((o, i) => (
                <div className="ep-override" key={i}>
                  <span className="ep-override-dates">
                    {formatDate(o.dateFrom)} – {formatDate(o.dateTo)}
                  </span>
                  <span className={`ep-override-shift ${o.isDayOff ? "ep-override-shift--off" : ""}`}>
                    {o.isDayOff ? "Day off" : o.shiftName || "Shift"}
                  </span>
                </div>
              ))
            ) : (
              <div className="ep-empty">No overrides scheduled.</div>
            )}
          </div>

          <div className="ep-section">
            <div className="ep-section-title">Week offs</div>
            {detail?.weekOffs?.length ? (
              <div className="ep-week-grid">
                {detail.weekOffs.map((w, i) => (
                  <div key={i} className="ep-day ep-day--off">
                    <div className="ep-day-label">{DAY_LABEL[w.weekOffDay]}</div>
                    <div className="ep-day-shift">Off</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ep-empty">No fixed week off configured.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}