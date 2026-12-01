import React, { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { errMsg, leadApi } from "./leadsApi";

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const fmtDateTime = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d)
    ? "—"
    : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};

// chat-list style time: today -> 14:05, yesterday -> Yesterday, older -> 12 Nov
export const fmtShort = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d)) return "";
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days === 0) return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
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

// Lists that grow downward. Loads PAGE items at a time and appends the next page below.
// fetchPage(page) -> { items, total, ... }.  deps = the filters: when one changes the list starts again from page 1.
export function useInfinite(fetchPage, deps) {
  const key = JSON.stringify(deps);
  const [pg, setPg] = useState({ key, page: 1 });
  const page = pg.key === key ? pg.page : 1;
  const [tick, setTick] = useState(0);
  const [st, setSt] = useState({ items: [], total: 0, data: null, loading: true, error: "" });

  useEffect(() => {
    let off = false;
    setSt((s) => ({ ...s, loading: true, error: "" }));
    fetchPage(page)
      .then((d) => {
        if (off) return;
        const got = d?.items || [];
        setSt((s) => ({ items: page === 1 ? got : [...s.items, ...got], total: d?.total || 0, data: d, loading: false, error: "" }));
      })
      .catch((e) => !off && setSt((s) => ({ ...s, loading: false, error: errMsg(e) })));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, tick]);

  const hasMore = st.items.length < st.total;
  const loadMore = () => {
    if (!st.loading && hasMore) setPg({ key, page: page + 1 });
  };
  // back to page 1 and fetch again (after claim, assign, requeue…)
  const reload = () => {
    setPg({ key, page: 1 });
    setTick((t) => t + 1);
  };
  return { ...st, page, hasMore, loadMore, reload, loadingMore: st.loading && page > 1 };
}

// Sits under a list. Loads the next page when it scrolls into view; the button is a fallback.
export function LoadMore({ hasMore, loading, onMore }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!hasMore || loading || !ref.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onMore(), { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
  });
  if (!hasMore && !loading) return null;
  return (
    <div ref={ref} className="lds-pager">
      {loading ? (
        <span>Loading…</span>
      ) : (
        <button className="lds-btn lds-btn--ghost lds-btn--sm" onClick={onMore}>Load more</button>
      )}
    </div>
  );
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

// Rounded search bar, like the one at the top of a WhatsApp chat list
export function SearchBox({ value, onChange, placeholder = "Search name or number…" }) {
  return (
    <div className="lds-search">
      <Search size={16} />
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

// Tasks the group can track leads under (a lead may also have no task)
// reloadKey: change it to fetch the list again (e.g. after creating a task)
export function useTasks(ctx, reloadKey = 0) {
  const { data } = useFetch(() => leadApi.get("GetTasks", ctx), [ctx.groupId, reloadKey]);
  return data || [];
}

// value: "" = no task. Renders nothing when there are no tasks at all.
export function TaskSelect({ tasks, value, onChange, noneLabel = "No task (not tracked)" }) {
  if (!tasks.length) return null;
  return (
    <>
      <label className="lds-label">Task</label>
      <select className="lds-input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{noneLabel}</option>
        {tasks.map((t) => (
          <option key={t.taskId} value={t.taskId}>{t.name}</option>
        ))}
      </select>
    </>
  );
}

// value: "" = every task, "any" = only leads that have a task, "none" = leads without a task, otherwise a task id
export function TaskFilter({ tasks, value, onChange, allowAny = false, allowNone = true }) {
  if (!tasks.length) return null;
  return (
    <select className="lds-input" style={{ marginBottom: 10 }} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All tasks</option>
      {allowAny && <option value="any">Only task leads</option>}
      {allowNone && <option value="none">No task (not tracked)</option>}
      {tasks.map((t) => (
        <option key={t.taskId} value={t.taskId}>{t.name}</option>
      ))}
    </select>
  );
}
export const taskParams = (v) => ({
  taskId: v && v !== "none" && v !== "any" ? Number(v) : undefined,
  untracked: v === "none" ? true : undefined,
  hasTask: v === "any" ? true : undefined,
});

// closed = done (green), inProgress = being worked (blue), the rest of the bar = still waiting in All leads
export function ProgressBar({ closed = 0, inProgress = 0, pool = 0 }) {
  const total = closed + inProgress + pool;
  const pct = (n) => (total ? (n / total) * 100 : 0);
  return (
    <div className="lds-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct(closed))}>
      <span className="lds-progress-done" style={{ width: `${pct(closed)}%` }} />
      <span className="lds-progress-work" style={{ width: `${pct(inProgress)}%` }} />
    </div>
  );
}

// Task progress: claimed (green) + contacted (amber); the empty rest of the bar = still to contact
export function TaskBar({ claimed = 0, contacted = 0, pending = 0 }) {
  const total = claimed + contacted + pending;
  const pct = (n) => (total ? (n / total) * 100 : 0);
  return (
    <div className="lds-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct(claimed + contacted))}>
      <span className="lds-progress-done" style={{ width: `${pct(claimed)}%` }} />
      <span className="lds-progress-contacted" style={{ width: `${pct(contacted)}%` }} />
    </div>
  );
}

const AVATAR_COLORS = ["#00a884", "#53bdeb", "#a37cf0", "#e8a33d", "#e5624d", "#4fb0ae", "#d96c9a", "#7d8bf0"];

export function Avatar({ name = "", size = 46 }) {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  const text = (parts.length ? parts.slice(0, 2).map((p) => p[0]).join("") : "?").toUpperCase();
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <div
      className="lds-avatar"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36), background: AVATAR_COLORS[h % AVATAR_COLORS.length] }}
    >
      {text}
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

// One chat-list style row used by all leads / my leads / team leads / customers
export function LeadRow({ item, onOpen, right, check, onCall }) {
  const handler = item.handler ?? item.currentHandler;
  const status = item.status ?? item.latestLeadStatus;
  const when = fmtShort(item.closedAt || item.claimedAt || item.addedOn);
  return (
    <div className={`lds-row ${onOpen ? "lds-row--click" : ""}`} onClick={onOpen}>
      {check && (
        <input
          type="checkbox"
          style={{ marginTop: 15 }}
          checked={check.checked}
          onClick={(e) => e.stopPropagation()}
          onChange={() => check.onChange()}
        />
      )}
      <Avatar name={item.name} />
      <div className="lds-row-main">
        <div className="lds-row-top">
          <div className="lds-row-name">{item.name}</div>
          {when && <span className="lds-row-time">{when}</span>}
        </div>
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
          {item.taskName && <span className="lds-badge lds-badge--task">{item.taskName}</span>}
        </div>
        {item.lastNote && <div className="lds-row-note">“{item.lastNote}”</div>}
        <CallButtons phone={item.phone} onCall={onCall ? () => onCall(item) : undefined} />
      </div>
      {right && (
        <div style={{ alignSelf: "center" }} onClick={(e) => e.stopPropagation()}>
          {right}
        </div>
      )}
    </div>
  );
}

export const LEAD_STYLES = `
.lds-view {
  --bg: #111b21; --surface: #1f2c34; --surface-raised: #2a3942; --border: rgba(134,150,160,0.15);
  --text: #e9edef; --text-muted: #8696a0;
  --accent: #00a884; --accent-dim: rgba(0,168,132,0.2); --accent-text: #25d366;
  --amber: #f0a63d; --amber-dim: rgba(240,166,61,0.18);
  --teal: #53bdeb; --teal-dim: rgba(83,189,235,0.14);
  --red: #f15c6d; --red-dim: rgba(241,92,109,0.12);
  position: fixed; top: 64px; left: 0; right: 0; bottom: 0; z-index: 10;
  background: var(--bg); color: var(--text);
  font-family: 'Manrope', system-ui, -apple-system, sans-serif;
}
.lds-view *, .lds-view *::before, .lds-view *::after { box-sizing: border-box; }
.lds-view input[type="checkbox"] { accent-color: var(--accent); }

/* layout: header / scrolling content / bottom bar, all inside one phone-width column */
.lds-frame { position: relative; max-width: 480px; height: 100%; margin: 0 auto; display: flex; flex-direction: column; background: var(--bg); }
@media (min-width: 481px) { .lds-frame { border-left: 1px solid var(--border); border-right: 1px solid var(--border); } }
.lds-header { position: relative; flex: none; display: flex; align-items: center; gap: 6px; padding: 8px 6px 8px 16px; background: var(--surface); }
.lds-header--back { padding-left: 6px; }
.lds-header-title { flex: 1; min-width: 0; }
.lds-header-title b { display: block; font-size: 18px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lds-header-title span { display: block; font-size: 12px; color: var(--text-muted); }
.lds-icon-btn { width: 40px; height: 40px; border-radius: 50%; border: none; background: none; color: var(--text); display: flex; align-items: center; justify-content: center; cursor: pointer; flex: none; }
.lds-icon-btn:hover { background: rgba(255,255,255,0.07); }
.lds-scroll { flex: 1; overflow-y: auto; padding: 12px 16px 100px; }

/* three-dots menu */
.lds-menu-backdrop { position: fixed; inset: 0; z-index: 40; }
.lds-menu { position: absolute; top: 50px; right: 8px; z-index: 41; min-width: 230px; max-height: 70vh; overflow-y: auto; background: var(--surface-raised); border-radius: 12px; padding: 6px 0; box-shadow: 0 8px 28px rgba(0,0,0,0.55); }
.lds-menu-item { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 12px 18px; border: none; background: none; color: var(--text); font-size: 14px; font-family: inherit; cursor: pointer; }
.lds-menu-item:hover { background: rgba(255,255,255,0.06); }
.lds-menu-item--active { color: var(--accent-text); font-weight: 700; }
.lds-menu-label { padding: 8px 18px 4px; font-size: 12px; color: var(--text-muted); }
.lds-menu-sep { border-top: 1px solid var(--border); margin: 6px 0; }

/* bottom navigation */
.lds-nav { flex: none; display: flex; background: var(--surface); border-top: 1px solid var(--border); padding: 8px 0 10px; }
.lds-nav-item { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; border: none; background: none; color: var(--text-muted); font-size: 12px; font-weight: 600; font-family: inherit; cursor: pointer; }
.lds-nav-icon { width: 58px; height: 30px; border-radius: 16px; display: flex; align-items: center; justify-content: center; }
.lds-nav-item--active { color: var(--text); }
.lds-nav-item--active .lds-nav-icon { background: var(--accent-dim); color: var(--accent-text); }

/* floating + button and toast */
.lds-fab { position: absolute; right: 16px; bottom: 84px; z-index: 5; width: 56px; height: 56px; border-radius: 16px; border: none; background: var(--accent); color: #0b141a; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(0,0,0,0.5); cursor: pointer; }
.lds-fab:active { transform: scale(0.96); }
.lds-toast { position: absolute; left: 16px; right: 84px; bottom: 90px; z-index: 6; padding: 11px 14px; border-radius: 12px; font-size: 13px; background: var(--surface-raised); color: var(--text); box-shadow: 0 4px 14px rgba(0,0,0,0.5); }
.lds-toast--error { color: var(--red); }

/* search + chips */
.lds-search { display: flex; align-items: center; gap: 10px; background: var(--surface); border-radius: 22px; padding: 0 14px; color: var(--text-muted); margin-bottom: 10px; }
.lds-search input { flex: 1; min-width: 0; background: transparent; border: none; outline: none; color: var(--text); padding: 11px 0; font-size: 14px; font-family: inherit; }
.lds-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.lds-chip { padding: 7px 14px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--text-muted); font-size: 13px; font-weight: 600; font-family: inherit; cursor: pointer; }
.lds-chip--active { background: var(--accent-dim); border-color: transparent; color: var(--accent-text); }

/* chat-list rows */
.lds-avatar { flex: none; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #0b141a; }
.lds-row { display: flex; align-items: flex-start; gap: 12px; padding: 11px 0; border-bottom: 1px solid var(--border); }
.lds-row--click { cursor: pointer; }
.lds-row--click:hover { background: rgba(255,255,255,0.03); }
.lds-row-main { flex: 1; min-width: 0; }
.lds-row-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.lds-row-name { font-weight: 700; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lds-row-time { flex: none; font-size: 11px; color: var(--text-muted); }
.lds-row-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.lds-row-note { font-size: 12.5px; color: var(--text-muted); margin-top: 6px; font-style: italic; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.lds-badges { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.lds-badge { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); color: var(--text-muted); }
.lds-badge--teal { color: var(--teal); background: var(--teal-dim); border-color: rgba(83,189,235,.3); }
.lds-badge--amber { color: var(--amber); background: var(--amber-dim); border-color: rgba(240,166,61,.35); }
.lds-badge--muted { text-transform: none; }

/* cards, forms, buttons */
.lds-top { display: flex; gap: 8px; margin-bottom: 12px; }
.lds-top select { flex: 1; }
.lds-card { background: var(--surface); border-radius: 14px; padding: 16px; margin-bottom: 14px; }
.lds-card h4 { font-size: 15px; margin-bottom: 4px; }
.lds-copy { font-size: 12.5px; color: var(--text-muted); margin-bottom: 12px; line-height: 1.5; }
.lds-label { display: block; font-size: 12px; font-weight: 700; color: var(--text-muted); margin: 10px 0 6px; }
.lds-input { width: 100%; padding: 11px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-raised); color: var(--text); font-size: 14px; font-family: inherit; }
.lds-input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-dim); }
textarea.lds-input { min-height: 70px; resize: vertical; }
.lds-btn { padding: 11px 14px; border-radius: 999px; border: 1px solid transparent; font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit; }
.lds-btn--primary { background: var(--accent); color: #0b141a; }
.lds-btn--primary:disabled { background: var(--surface-raised); color: var(--text-muted); border-color: var(--border); cursor: not-allowed; }
.lds-btn--ghost { background: transparent; border-color: var(--border); color: var(--text); }
.lds-btn--ghost:disabled { color: var(--text-muted); cursor: not-allowed; }
.lds-btn--danger { background: var(--red-dim); border-color: rgba(241,92,109,.3); color: var(--red); }
.lds-btn--sm { padding: 7px 12px; font-size: 12px; }
.lds-btn--full { width: 100%; margin-top: 12px; }
.lds-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.lds-muted { color: var(--text-muted); font-size: 13px; text-align: center; padding: 16px 0; }
.lds-error { color: var(--red); background: var(--red-dim); border: 1px solid rgba(241,92,109,.3); border-radius: 10px; padding: 9px 12px; font-size: 13px; margin: 8px 0; }
.lds-success { color: var(--accent-text); background: var(--accent-dim); border: 1px solid rgba(0,168,132,.35); border-radius: 10px; padding: 9px 12px; font-size: 13px; margin: 8px 0; }
.lds-pager { display: flex; align-items: center; justify-content: center; gap: 14px; font-size: 12px; color: var(--text-muted); margin-top: 10px; }
.lds-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
.lds-stat { background: var(--surface-raised); border-radius: 12px; padding: 10px; text-align: center; }
.lds-stat b { display: block; font-size: 20px; }
.lds-stat span { font-size: 11px; color: var(--text-muted); }
.lds-picker { max-height: 220px; overflow-y: auto; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-raised); margin-top: 6px; }
.lds-picker label { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-top: 1px solid var(--border); font-size: 13px; cursor: pointer; }
.lds-picker label:first-child { border-top: none; }
.lds-sheet-overlay { position: fixed; inset: 0; background: rgba(6,8,11,.65); z-index: 60; display: flex; align-items: flex-end; justify-content: center; }
.lds-sheet { width: 100%; max-width: 480px; max-height: 90vh; overflow-y: auto; background: var(--bg); border: 1px solid var(--border); border-radius: 20px 20px 0 0; padding: 16px; }
.lds-sheet-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.lds-timeline { border-left: 2px solid var(--border); margin: 6px 0 0 6px; padding-left: 12px; }
.lds-tl-item { margin-bottom: 12px; font-size: 13px; }
.lds-tl-meta { font-size: 11px; color: var(--text-muted); margin-bottom: 2px; }
.lds-toggle { display: flex; align-items: center; gap: 10px; font-size: 13px; margin-top: 10px; }
.lds-call { display: flex; gap: 6px; margin-top: 8px; }
.lds-btn--call { background: var(--accent-dim); border-color: rgba(0,168,132,.35); color: var(--accent-text); }
.lds-btn--link, .lds-btn--call { display: inline-block; text-decoration: none; }

/* tasks */
.lds-badge--task { color: var(--accent-text); background: var(--accent-dim); border-color: rgba(0,168,132,.35); text-transform: none; }
.lds-progress { display: flex; height: 8px; border-radius: 999px; background: var(--surface-raised); overflow: hidden; margin: 8px 0 6px; }
.lds-progress-done { background: var(--accent); }
.lds-progress-work { background: var(--teal); }
.lds-progress-contacted { background: var(--amber); }
.lds-task-item { padding: 12px 0; border-bottom: 1px solid var(--border); }
.lds-task-item:last-child { border-bottom: none; padding-bottom: 0; }
.lds-task-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.lds-task-pct { font-size: 16px; font-weight: 700; color: var(--accent-text); }
.lds-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11px; color: var(--text-muted); margin-bottom: 8px; }
.lds-legend i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; }
`;