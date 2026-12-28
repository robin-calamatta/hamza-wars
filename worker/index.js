// A post office. The TV runs the whole battle; this only carries messages between it and the phones.
import { DurableObject } from 'cloudflare:workers';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', MAX_PHONES = 40;
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    // The Worker's own address forwards to the public one, so links and installs all end up in one place.
    if (env.HOME && url.hostname.endsWith('.workers.dev') && req.method === 'GET' && ['/', '/play', '/tv'].includes(path)) return Response.redirect(env.HOME + path + url.search, 302);
    if (path === '/api/rooms' && req.method === 'POST') {
      await req.arrayBuffer();
      for (let i = 0; i < 8; i++) { const code = newCode(), key = crypto.randomUUID(); if (await env.ROOM.get(env.ROOM.idFromName(code)).open(code, key)) return json({ code, key }); }
      return json({ error: 'busy' }, 503);
    }
    if (path === '/api/daily') return daily(req, env, url);
    const room = path.match(/^\/api\/room\/([A-Z]{4})$/); if (room) return json(await env.ROOM.get(env.ROOM.idFromName(room[1])).info());
    const ws = path.match(/^\/ws\/([A-Z]{4})$/); if (ws) return env.ROOM.get(env.ROOM.idFromName(ws[1])).fetch(req);
    return env.ASSETS.fetch(req);
  },
};

// The daily challenge: one leaderboard a day, kept for a week. The day changes at midnight in Toronto.
const today = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(t);
async function daily(req, env, url) {
  const day = today(), board = env.ROOM.get(env.ROOM.idFromName('daily:' + day)), id = (req.headers.get('x-id') || '').slice(0, 40);
  if (req.method === 'GET') return json({ day, ...(await board.board(id)) }); if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const txt = await req.text(); let m; try { m = txt.length < 600 && JSON.parse(txt); } catch { /* not ours */ } const n = (v, top) => Number.isFinite(v) && v >= 0 && v <= top;
  if (!m || !/^[a-z0-9]{8,40}$/.test(id) || !n(m.kills, 4000) || !n(m.t, 2000) || !n(m.score, m.kills * 10 + 2500 + 500 + (m.win ? 15400 : 0))) return json({ error: 'bad' }, 400);
  if (m.day !== day) return json({ error: 'over', day }, 409); // it was started yesterday
  return json({ day, ...(await board.score(id, String(m.name || '').replace(/[<>\n\r]/g, '').trim().slice(0, 12) || 'Player', Math.round(m.score), Math.round(m.t), m.win ? 1 : 0, Math.round(m.kills))) });
}

export class Room extends DurableObject {
  async open(code, key) {
    const old = await this.ctx.storage.get('meta'); if (old && Date.now() - old.at < 12 * 3600e3) return false;
    await this.ctx.storage.put('meta', { code, key, at: Date.now() }); await this.ctx.storage.setAlarm(Date.now() + 24 * 3600e3); return true;
  }
  async info() { return (await this.ctx.storage.get('meta')) ? { ok: true, tv: this.ctx.getWebSockets('tv').length > 0, phones: this.ctx.getWebSockets('phone').length } : { ok: false }; }
  table() { this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS scores (id TEXT PRIMARY KEY, name TEXT, score INTEGER, t INTEGER, win INTEGER, kills INTEGER, at INTEGER)'); return this.ctx.storage.sql; }
  async board(id) { // ids never leave the server, each phone only learns which line is its own
    const q = this.table(), top = q.exec('SELECT id, name, score, t, win, kills FROM scores ORDER BY score DESC, at LIMIT 50').toArray().map(({ id: i, ...r }) => (i === id ? { ...r, me: 1 } : r)), all = q.exec('SELECT COUNT(*) AS n FROM scores').one().n, mine = q.exec('SELECT score, at FROM scores WHERE id = ?', id).toArray()[0];
    return { top, all, best: mine?.score ?? null, rank: mine ? q.exec('SELECT COUNT(*) AS n FROM scores WHERE score > ? OR (score = ? AND at < ?)', mine.score, mine.score, mine.at).one().n + 1 : null };
  }
  async score(id, name, score, t, win, kills) {
    const q = this.table(), old = q.exec('SELECT score FROM scores WHERE id = ?', id).toArray()[0]; if (!old && q.exec('SELECT COUNT(*) AS n FROM scores').one().n >= 5000) return this.board(id);
    if (!old || score > old.score) q.exec('INSERT OR REPLACE INTO scores VALUES (?, ?, ?, ?, ?, ?, ?)', id, name, score, t, win, kills, Date.now()); if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 8 * 86400e3); return this.board(id);
  }
  async alarm() { if (this.ctx.getWebSockets().length) return this.ctx.storage.setAlarm(Date.now() + 6 * 3600e3); await this.ctx.storage.deleteAll(); }

  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426);
    const url = new URL(req.url), [client, server] = Object.values(new WebSocketPair()), meta = await this.ctx.storage.get('meta'), tv = url.searchParams.get('role') === 'tv', id = (url.searchParams.get('id') || '').slice(0, 40);
    const refuse = (why) => { server.accept(); server.send(JSON.stringify({ k: 'error', why })); server.close(4000, why); return new Response(null, { status: 101, webSocket: client }); };
    if (!meta || (tv && url.searchParams.get('key') !== meta.key)) return refuse('noroom');
    if (!tv && !/^[a-z0-9]{8,40}$/.test(id)) return refuse('badid');
    if (!tv && this.ctx.getWebSockets('phone').length >= MAX_PHONES) return refuse('full');
    for (const old of this.ctx.getWebSockets(tv ? 'tv' : 'id:' + id)) { try { old.send('{"k":"error","why":"elsewhere"}'); old.close(4001, 'elsewhere'); } catch { /* gone */ } }
    this.ctx.acceptWebSocket(server, tv ? ['tv'] : ['phone', 'id:' + id]); server.serializeAttachment({ tv, id });
    if (tv) { server.send(JSON.stringify({ k: 'here', ids: this.ctx.getWebSockets('phone').map((w) => w.deserializeAttachment()?.id).filter(Boolean) })); this.all('{"k":"tv","on":1}'); }
    else { this.tv(JSON.stringify({ from: id, m: { c: 'in' } })); if (!this.ctx.getWebSockets('tv').length) server.send('{"k":"tv","on":0}'); }
    return new Response(null, { status: 101, webSocket: client });
  }
  all(m) { for (const w of this.ctx.getWebSockets('phone')) try { w.send(m); } catch { /* its close event tidies up */ } }
  tv(m) { for (const w of this.ctx.getWebSockets('tv')) try { w.send(m); } catch { /* gone */ } }
  webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment(); if (!me) return;
    if (data === 'ping') return ws.send('pong');
    if (me.tv) { // {to:[ids], d:"..."} goes to those phones; anything else goes to everyone
      if (typeof data === 'string' && data.startsWith('{"to"')) { const { to, d } = JSON.parse(data); for (const id of to) for (const w of this.ctx.getWebSockets('id:' + id)) try { w.send(d); } catch { /* gone */ } } else this.all(data);
    } else if (typeof data === 'string' && data.length < 6000) this.tv(`{"from":"${me.id}","m":${data}}`);
  }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) { const me = ws.deserializeAttachment(); if (!me) return; if (me.tv) { if (this.ctx.getWebSockets('tv').filter((w) => w !== ws).length === 0) this.all('{"k":"tv","on":0}'); } else if (!this.ctx.getWebSockets('id:' + me.id).some((w) => w !== ws)) this.tv(JSON.stringify({ from: me.id, m: { c: 'gone' } })); }
}
