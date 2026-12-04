// Everything lives in this device's local storage. Nothing is sent anywhere.
import { S } from "../engine/calc";
const KEY = "bp83-state-v1";
let t: any = 0;
export const extra: { history: any[]; entries: string[][] } = { history: [], entries: [] };

export function saveState(_app?: any) {
  clearTimeout(t);
  t = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ S, extra })); } catch { /* storage full or blocked */ }
  }, 250);
}
export function loadState(): boolean {
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return false;
    const d = JSON.parse(raw);
    for (const k of Object.keys(S) as (keyof typeof S)[]) if (d.S && k in d.S) {
      const v = d.S[k];
      if (v && typeof v === "object" && !Array.isArray(v) && S[k] && typeof S[k] === "object" && !Array.isArray(S[k])) Object.assign(S[k] as any, v);
      else (S as any)[k] = v;
    }
    if (d.extra) Object.assign(extra, d.extra);
    return true;
  } catch { return false; }
}
export function resetState() { try { localStorage.removeItem(KEY); } catch {} location.reload(); }
