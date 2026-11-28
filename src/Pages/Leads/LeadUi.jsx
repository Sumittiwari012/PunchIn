import React, { useEffect, useRef, useState } from "react";
import { errMsg } from "./leadsApi";

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const fmtDateTime = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d)
    ? "—"
    : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// fn() must return a promise. Re-runs when deps change or reload() is called.
export function useFetch(fn, deps) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  useEffect(() => {
    let off = false;
    setState((s) => ({ ...s, loading: true, error: "" }));
    fn()
      .then((data) => !off && setState({ loading: false, data, error: "" }))
      .catch((e) => !off && setState({ loading: false, data: null, error: errMsg(e) }));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export function Feedback({ f }) {
  if (!f) return null;
  return <p className={f.type === "success" ? "lds-success" : "lds-error"}>{f.text}</p>;
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="lds-pager">
      <button className="lds-btn lds-btn--ghost lds-btn--sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Prev
      </button>
      <span>
        {page} / {pages}
      </span>
      <button className="lds-btn lds-btn--ghost lds-btn--sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

export function Sheet({ title, onClose, children }) {
  return (
    <div className="lds-sheet-overlay" onClick={onClose}>
      <div className="lds-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="lds-sheet-head">
          <h4>{title}</h4>
          <button className="lds-btn lds-btn--ghost lds-btn--sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Fires onReturn(payload) when the user comes back to the app after tapping Call
// (the dialer takes over the screen, so the page goes hidden, then visible again).
export function useReturnFromCall(onReturn) {
  const pending = useRef(null);
  const cb = useRef(onReturn);
  cb.current = onReturn;
  useEffect(() => {
    const onVis = () => {
      const p = pending.current;
      if (!p) return;
      if (document.visibilityState === "hidden") {
        p.away = true;
      } else if (p.away) {
        pending.current = null;
        if (Date.now() - p.at < 60 * 60 * 1000) cb.current(p.payload);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  return (payload) => {
    pending.current = { at: Date.now(), away: false, payload };
  };
}

// Call opens the phone dialer with the number filled in; WhatsApp opens a chat.
// Numbers are stored as 10 digits, so +91 is added in front.
export function CallButtons({ phone, size = "sm", onCall }) {
  if (!phone) return null;
  const sm = size === "sm" ? " lds-btn--sm" : "";
  return (
    <div className="lds-call" onClick={(e) => e.stopPropagation()}>
      <a className={`lds-btn lds-btn--call${sm}`} href={`tel:+91${phone}`} onClick={() => onCall?.()}>
        Call
      </a>
      <a className={`lds-btn lds-btn--ghost lds-btn--link${sm}`} href={`https://wa.me/91${phone}`} target="_blank" rel="noreferrer">
        WhatsApp
      </a>
    </div>
  );
}

// One row used by pool / my leads / team leads / customers
export function LeadRow({ item, onOpen, right, check, onCall }) {
  const handler = item.handler ?? item.currentHandler;
  const status = item.status ?? item.latestLeadStatus;
  return (
    <div className={`lds-row ${onOpen ? "lds-row--click" : ""}`} onClick={onOpen}>
      {check && (
        <input
          type="checkbox"
          checked={check.checked}
          onClick={(e) => e.stopPropagation()}
          onChange={() => check.onChange()}
        />
      )}
      <div className="lds-row-main">
        <div className="lds-row-name">{item.name}</div>
        <div className="lds-row-sub">
          {item.phone} · {item.purchaseCount} purchase{item.purchaseCount === 1 ? "" : "s"}
          {item.purchaseCount > 0 ? ` · ${inr(item.totalAmount)}` : ""}
        </div>
        <div className="lds-badges">
          {item.isNew && <span className="lds-badge lds-badge--teal">New</span>}
          {item.purchaseCount >= 2 && <span className="lds-badge lds-badge--amber">Repeat</span>}
          {status && status !== "Pool" && <span className="lds-badge">{status === "InProgress" ? "In progress" : status}</span>}
          {item.outcome && <span className="lds-badge">{item.outcome}</span>}
          {handler && <span className="lds-badge lds-badge--muted">{handler}</span>}
        </div>
        {item.lastNote && <div className="lds-row-note">“{item.lastNote}”</div>}
        <CallButtons phone={item.phone} onCall={onCall ? () => onCall(item) : undefined} />
      </div>
      {right && <div onClick={(e) => e.stopPropagation()}>{right}</div>}
    </div>
  );
}

export const LEAD_STYLES = `
.lds-view {
  --surface: #1b1f27; --surface-raised: #232833; --border: rgba(255,255,255,0.08);
  --text: #edeef2; --text-muted: #8b92a3; --amber: #f0a63d; --amber-dim: rgba(240,166,61,0.18);
  --teal: #35d0b6; --teal-dim: rgba(53,208,182,0.14); --red: #f0615c; --red-dim: rgba(240,97,92,0.12);
  font-family: 'Manrope', system-ui, sans-serif; color: var(--text);
}
.lds-view *, .lds-view *::before, .lds-view *::after { box-sizing: border-box; }
.lds-top { display: flex; gap: 8px; margin-bottom: 12px; }
.lds-top select { flex: 1; }
.lds-tabs { display: flex; gap: 4px; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 4px; margin-bottom: 14px; overflow-x: auto; }
.lds-tab { flex: 1; padding: 9px 10px; border-radius: 10px; border: none; background: transparent; color: var(--text-muted); font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; }
.lds-tab--active { background: var(--amber-dim); color: var(--amber); }
.lds-card { background: var(--surface); border: 1px solid var(--border); border-radius: 18px; padding: 16px; margin-bottom: 14px; }
.lds-card h4 { font-size: 15px; margin-bottom: 4px; }
.lds-copy { font-size: 12px; color: var(--text-muted); margin-bottom: 12px; line-height: 1.5; }
.lds-label { display: block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--text-muted); margin: 10px 0 6px; }
.lds-input { width: 100%; padding: 11px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-raised); color: var(--text); font-size: 14px; font-family: inherit; }
.lds-input:focus { outline: none; border-color: var(--amber); box-shadow: 0 0 0 3px var(--amber-dim); }
textarea.lds-input { min-height: 70px; resize: vertical; }
.lds-btn { padding: 11px 14px; border-radius: 12px; border: 1px solid transparent; font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit; }
.lds-btn--primary { background: var(--amber); color: #1b1207; }
.lds-btn--primary:disabled { background: var(--surface-raised); color: var(--text-muted); border-color: var(--border); cursor: not-allowed; }
.lds-btn--ghost { background: transparent; border-color: var(--border); color: var(--text); }
.lds-btn--ghost:disabled { color: var(--text-muted); cursor: not-allowed; }
.lds-btn--danger { background: var(--red-dim); border-color: rgba(240,97,92,.3); color: var(--red); }
.lds-btn--sm { padding: 7px 11px; font-size: 12px; }
.lds-btn--full { width: 100%; margin-top: 12px; }
.lds-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.lds-row { display: flex; align-items: flex-start; gap: 10px; padding: 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-raised); margin-bottom: 8px; }
.lds-row--click { cursor: pointer; }
.lds-row--click:hover { border-color: rgba(240,166,61,.35); }
.lds-row-main { flex: 1; min-width: 0; }
.lds-row-name { font-weight: 700; font-size: 14px; }
.lds-row-sub { font-size: 12px; color: var(--text-muted); font-family: 'JetBrains Mono', monospace; margin-top: 2px; }
.lds-row-note { font-size: 12px; color: var(--text-muted); margin-top: 6px; font-style: italic; }
.lds-badges { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.lds-badge { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); color: var(--text-muted); }
.lds-badge--teal { color: var(--teal); background: var(--teal-dim); border-color: rgba(53,208,182,.3); }
.lds-badge--amber { color: var(--amber); background: var(--amber-dim); border-color: rgba(240,166,61,.35); }
.lds-badge--muted { text-transform: none; }
.lds-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.lds-chip { padding: 7px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface-raised); color: var(--text); font-size: 12px; font-weight: 600; cursor: pointer; }
.lds-chip--active { background: var(--amber); border-color: var(--amber); color: #1b1207; }
.lds-muted { color: var(--text-muted); font-size: 13px; text-align: center; padding: 16px 0; }
.lds-error { color: var(--red); background: var(--red-dim); border: 1px solid rgba(240,97,92,.3); border-radius: 10px; padding: 9px 12px; font-size: 13px; margin: 8px 0; }
.lds-success { color: var(--teal); background: var(--teal-dim); border: 1px solid rgba(53,208,182,.3); border-radius: 10px; padding: 9px 12px; font-size: 13px; margin: 8px 0; }
.lds-pager { display: flex; align-items: center; justify-content: center; gap: 14px; font-size: 12px; color: var(--text-muted); margin-top: 10px; }
.lds-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
.lds-stat { background: var(--surface-raised); border: 1px solid var(--border); border-radius: 12px; padding: 10px; text-align: center; }
.lds-stat b { display: block; font-size: 20px; font-family: 'JetBrains Mono', monospace; }
.lds-stat span { font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: var(--text-muted); }
.lds-picker { max-height: 220px; overflow-y: auto; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-raised); margin-top: 6px; }
.lds-picker label { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-top: 1px solid var(--border); font-size: 13px; cursor: pointer; }
.lds-picker label:first-child { border-top: none; }
.lds-sheet-overlay { position: fixed; inset: 0; background: rgba(6,8,11,.65); z-index: 60; display: flex; align-items: flex-end; justify-content: center; }
.lds-sheet { width: 100%; max-width: 480px; max-height: 90vh; overflow-y: auto; background: #12151a; border: 1px solid var(--border); border-radius: 20px 20px 0 0; padding: 16px; }
.lds-sheet-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.lds-timeline { border-left: 2px solid var(--border); margin: 6px 0 0 6px; padding-left: 12px; }
.lds-tl-item { margin-bottom: 12px; font-size: 13px; }
.lds-tl-meta { font-size: 11px; color: var(--text-muted); margin-bottom: 2px; }
.lds-toggle { display: flex; align-items: center; gap: 10px; font-size: 13px; margin-top: 10px; }
.lds-call { display: flex; gap: 6px; margin-top: 8px; }
.lds-btn--call { background: var(--teal-dim); border-color: rgba(53,208,182,.3); color: var(--teal); }
.lds-btn--link, .lds-btn--call { display: inline-block; text-decoration: none; }
`;
