// Keeps installed copies up to date. Whenever the app starts, comes back to the front or gets back online, it asks the
// server which version is live. If that is newer than this one it reloads into it, unless you are in the middle of a battle.
import { VERSION } from './version.js';
export function keepFresh(idle, worker = true) {
  let reg = null, stale = false, busy = false; if (worker && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((r) => { reg = r; }).catch(() => {});
  const go = async (v) => { if (busy) return; busy = true; let last; try { last = sessionStorage.getItem('hw:to'); sessionStorage.setItem('hw:to', v); } catch { /* private mode */ } if (last === v) return; // tried already: never loop
    const e = document.createElement('div'); e.className = 'updating'; e.textContent = 'Updating Hamza Wars…'; document.body.append(e); try { await reg?.update(); if (window.caches) for (const k of await caches.keys()) if (!k.endsWith(v)) await caches.delete(k); } catch { /* the reload still gets the new files */ } setTimeout(() => location.reload(), 500); };
  const check = async () => { if (!navigator.onLine || document.hidden || busy) return; try { const v = (await (await fetch('/version.json', { cache: 'no-store' })).json()).v; if (!v || v === VERSION) { stale = false; return; } stale = v; if (idle()) go(v); } catch { /* offline */ } };
  check(); document.addEventListener('visibilitychange', check); addEventListener('online', check); addEventListener('pageshow', (e) => { if (e.persisted) check(); }); setInterval(() => { if (stale && idle()) go(stale); }, 4000); setInterval(check, 10 * 60000); return check;
}
