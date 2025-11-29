/* ========= SARA Frontend — API helper ========= */

const API_BASE = "http://127.0.0.1:5000";

export const API_PATHS = {
  login: "/login",
  me: "/me",
  logout: "/logout",

  // Data intake
  warehouseUpload: "/warehouse/upload",     // body: { warehouses: [...] }
  reliefUpload: "/relief/upload",           // body: { areas: [...] }

  // Government actions
  allocate: "/admin/allocate",             // body: { run: true } -> { allocations, summary }
  publish: "/gov/publish",                  // body: { allocations, summary }
  published: "/public/allocations"          // GET -> latest published list
};

// Generic fetch wrappers
export const api = {
  async get(path, silent = false) {
    try {
      const r = await fetch(API_BASE + path, { credentials: "include" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `GET ${path} failed`);
      return j;
    } catch (e) {
      if (!silent) alert(e.message);
      return { error: e.message };
    }
  },

  async post(path, body = {}, silent = false) {
    try {
      const r = await fetch(API_BASE + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body)
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `POST ${path} failed`);
      return j;
    } catch (e) {
      if (!silent) alert(e.message);
      return { error: e.message };
    }
  }
};

// Tiny DOM helpers
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Parse helpers
export function parsePairs(str, pairSep = ",", kvSep = ":") {
  // "Food:300, Water:200" or "Food:120; Water:60"
  return (str || "")
    .split(pairSep)
    .map(s => s.trim())
    .filter(Boolean)
    .map(p => {
      const [k, v] = p.split(kvSep).map(x => (x || "").trim());
      const qty = parseInt(v || "", 10);
      return k && Number.isFinite(qty) && qty >= 0 ? { resource: k, quantity: qty } : null;
    })
    .filter(Boolean);
}

// Simple toast (uses alert fallback)
export function toast(msg, ok = true) {
  if (!("setTimeout" in window)) return alert(msg);
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.cssText =
    `position:fixed;left:50%;top:16px;transform:translateX(-50%);padding:10px 14px;
     border-radius:12px;font-weight:800;color:${ok ? "#075985" : "#7f1d1d"};
     background:${ok ? "#e0f2fe" : "#fee2e2"};border:1px solid ${ok ? "#bae6fd" : "#fecaca"};
     z-index:9999;box-shadow:0 10px 24px rgba(0,0,0,.12)`;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1700);
}
