// A connection that keeps itself alive and comes back by itself.
export class Net {
  constructor(path, on) { this.path = path; this.on = on; this.wait = 400; this.dead = false; this.connect(); this.beat = setInterval(() => { if (this.ws?.readyState === 1) { if (Date.now() - this.seen > 14000) return this.ws.close(); this.ws.send('ping'); } }, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden && this.ws?.readyState > 1) { clearTimeout(this.timer); this.connect(); } }); }
  connect() {
    if (this.dead || (this.ws && this.ws.readyState < 2)) return; const ws = (this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + this.path)); ws.binaryType = 'arraybuffer'; this.seen = Date.now();
    ws.onopen = () => { this.wait = 400; this.seen = Date.now(); this.on.open?.(); };
    ws.onmessage = (e) => { this.seen = Date.now(); if (e.data === 'pong') return; if (typeof e.data !== 'string') return this.on.binary?.(e.data); let m; try { m = JSON.parse(e.data); } catch { return; } if (m.k === 'error') { this.dead = true; this.on.error?.(m.why); return; } this.on.message?.(m); };
    ws.onclose = () => { if (this.ws !== ws) return; this.on.close?.(); if (!this.dead) { this.timer = setTimeout(() => this.connect(), this.wait); this.wait = Math.min(4000, this.wait * 1.7); } };
  }
  send(m) { if (this.ws?.readyState === 1) { this.ws.send(m instanceof ArrayBuffer || typeof m === 'string' ? m : JSON.stringify(m)); return true; } return false; }
  close() { this.dead = true; clearInterval(this.beat); this.ws?.close(); }
}
export const store = { get(k, d) { try { const v = localStorage.getItem('hw:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('hw:' + k, JSON.stringify(v)); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem('hw:' + k); } catch { /* fine */ } } };
export const myId = () => { let i = store.get('id'); if (!i) { i = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31]).join(''); store.set('id', i); } return i; };
