// Runs the lobby and the match. The TV uses it for a party; a phone or computer uses it for solo play.
import { Sim } from './sim.js';
import { RACES, COLORS } from './races.js';
import { MAPS, mapFor } from './maps.js';
import { VERSION } from './version.js';
import { giveAwards, cleanStyle } from './extras.js';

const BOTS = ['Zero', 'Nyx', 'Bolt', 'Vex', 'Rook', 'Juno', 'Moth', 'Kilo', 'Echo', 'Sable', 'Pixel', 'Onyx', 'Dash', 'Fuse', 'Lynx', 'Orbit', 'Tusk', 'Wisp', 'Gage', 'Cinder'];
// Match formats. 2x2 means two teams of two. Empty places are filled by computer players.
export const FORMATS = [['ffa', 'Free for all'], ['coop', 'Us against the computer'], ...['2x1', '2x2', '2x3', '2x4', '2x5', '2x6', '2x8', '2x10', '3x2', '3x3', '3x4', '3x6', '4x2', '4x3', '4x4', '4x5', '5x2', '5x3', '5x4'].map((f) => { const [t, n] = f.split('x').map(Number); return [f, Array(t).fill(n).join('v')]; })];
export const places = (f) => { const m = /^(\d+)x(\d+)$/.exec(f); return m ? { t: +m[1], n: +m[2], all: m[1] * m[2] } : null; };
const pick = (l) => l[(Math.random() * l.length) | 0];
export const MODES = { last: ['Last bunker standing', 'Knock out every other bunker'], core: ['King of the core', 'Hold the middle for 90 seconds in total'] };
export const WORLDS = { classic: ['Classic', 'The maps you know. Straight into battle'], wild: ['Expedition', 'Huge maps, fog of war, and creeps to hunt for experience'] };
export const SKILL = { easy: ['Easy', 0.72], normal: ['Normal', 1], hard: ['Hard', 1.3] };

const hv = (v) => (v === 1 || v === 2 ? v : 0); // which of the race's three heroes
export class Host {
  constructor(send, saved) { // send(ids | null for everyone, message)
    this.send = send; this.players = []; this.set = { map: 'auto', mode: 'last', fmt: 'ffa', world: 'classic', teams: 0, bots: 3, skill: 'normal' }; this.phase = 'lobby'; this.sim = null; this.acc = 0; this.n = 0; this.on = {}; this.watchers = new Set(); this.crowns = []; this.grudge = {}; this.rivals = {}; this.tv = true; this.daily = null; // grudge: who knocked whom out last match. rivals: computer players who come back for it
    if (saved) { // a battle saved by another version can't be carried on, so that goes back to the lobby with the same players
      const same = saved.v === VERSION; Object.assign(this, { crowns: saved.crowns || [], grudge: saved.grudge || {}, rivals: saved.rivals || {}, players: saved.players.map((p) => ({ ...p, team: p.team || 0, conn: false, off: Date.now() })), set: { ...this.set, ...saved.set }, phase: same ? saved.phase : 'lobby', results: same ? saved.results : undefined }); if (!FORMATS.some(([k]) => k === this.set.fmt)) this.set.fmt = 'ffa'; this.set.teams = places(this.set.fmt)?.t || 0; if (same && saved.sim) { this.sim = Sim.load(saved.sim); this.setup = this.sim.setup(); } if (this.phase === 'count') this.phase = 'lobby'; }
  }
  save() { return { v: VERSION, players: this.players, set: this.set, phase: this.phase, results: this.results, sim: this.sim && this.phase === 'battle' ? this.sim.save() : null, crowns: this.crowns, grudge: this.grudge, rivals: this.rivals }; }
  // ---------- lobby ----------
  vip() { return this.players.find((p) => p.conn) || null; }
  freeCol() { return COLORS.map((_, i) => i).filter((i) => !this.players.some((p) => p.col === i)); }
  size() { const f = places(this.set.fmt); return f ? f.all : Math.max(2, Math.min(20, this.players.length + this.set.bots)); }
  mapId() { const n = this.size(), ok = mapFor(n); if (this.set.map !== 'auto') { const m = MAPS.find((q) => q.id === this.set.map); if (m && m.max >= n) return m.id; } return null; }
  lobby() { const v = this.vip(); return { k: 'lobby', v: VERSION, tv: this.tv, daily: this.daily, phase: this.phase, vip: v?.id, set: { ...this.set, map: this.set.map !== 'auto' && !this.mapId() ? 'auto' : this.set.map }, size: this.size(), players: this.players.map((p) => ({ id: p.id, name: p.name, race: p.race, col: p.col, team: p.team, ready: p.ready, conn: p.conn, look: p.look, hv: p.hv, crown: this.crowns.includes(p.id) })) }; }
  changed() { this.send(null, this.lobby()); this.on.change?.(); }
  join(id, m) {
    let p = this.players.find((q) => q.id === id); const name = String(m.name || '').replace(/[<>\n\r]/g, '').trim().slice(0, 12) || 'Player';
    if (!p) {
      if (this.phase === 'battle' || this.phase === 'end') { // Late? Take over a computer player.
        const b = this.phase === 'battle' && this.sim.b.filter((q) => q.bot && q.alive && !this.players.some((r) => r.id === q.pid)).sort((x, y) => y.hp - x.hp)[0];
        if (b) { b.pid = id; b.name = name; b.bot = false; b.stream = -1; p = { id, name, race: b.race, col: b.col, team: b.team, ready: true, conn: true }; this.players.push(p); this.setup = this.sim.setup(); this.send(null, { k: 'start', setup: this.setup, now: 1 }); this.on.setup?.(); this.note(`${name} took over a computer army`); this.changed(); return; }
        if (this.players.length >= 20) { this.watchers.add(id); this.send([id], { k: 'watch' }); return; }
      }
      if (this.players.length >= 20) { this.send([id], { k: 'full' }); return; }
      const free = this.freeCol(), used = new Set(this.players.map((q) => q.race)), races = RACES.map((_, i) => i).filter((i) => !used.has(i));
      p = { id, name, race: Number.isInteger(m.race) && RACES[m.race] ? m.race : pick(races.length ? races : [0]), col: free.includes(m.col) ? m.col : pick(free), team: 0, ready: false, look: cleanStyle(m.look), hv: hv(m.hv) }; if (places(this.set.fmt)) p.team = this.smallTeam(); this.players.push(p); this.fit(); if (this.players.length + this.set.bots > 20) this.set.bots = 20 - this.players.length; this.on.joined?.(p);
    } else { p.name = name; if (m.hv !== undefined) p.hv = hv(m.hv); if (m.look) p.look = cleanStyle(m.look); }
    p.conn = true; p.off = 0; const b = this.sim?.b.find((q) => q.pid === id); if (b) { b.bot = false; } 
    this.changed(); if (this.phase === 'battle') this.send([id], { k: 'start', setup: this.setup, now: 1 }); if (this.phase === 'end') this.send([id], { k: 'end', results: this.results }); if (m.fresh && this.talk?.length) this.send([id], { k: 'talk', l: this.talk }); // someone who just arrived sees what was said to everyone
  }
  fit() { // more people than places? Move to the next format with the same number of teams that has room
    const f = places(this.set.fmt); if (!f || f.all >= this.players.length) return; const up = FORMATS.map(([k]) => k).find((k) => { const q = places(k); return q && q.t === f.t && q.all >= this.players.length; }); if (up) this.set.fmt = up; else { this.set.fmt = 'ffa'; this.set.teams = 0; } }
  smallTeam() { const n = Array(this.set.teams).fill(0); this.players.forEach((p) => { if (p.team < n.length) n[p.team]++; }); return n.indexOf(Math.min(...n)); }
  gone(id) { const p = this.players.find((q) => q.id === id); this.watchers.delete(id); if (p) { p.conn = false; p.off = Date.now(); this.changed(); } }
  here(ids) { for (const p of this.players) { const on = ids.includes(p.id); if (p.conn && !on) { p.conn = false; p.off = Date.now(); } } this.send(null, { k: 'hello' }); this.changed(); }
  message(id, m) {
    if (!m || typeof m !== 'object') return; if (m.c === 'in') return this.send([id], { k: 'hello' }); if (m.c === 'gone') return this.gone(id); if (m.c === 'join') { if (m.v !== VERSION) this.on.other?.(); return this.join(id, m); }
    const p = this.players.find((q) => q.id === id); if (!p) return; if (m.c === 'chat') return this.chat(p, m); const boss = this.vip()?.id === id;
    if (this.phase === 'lobby') {
      if (m.c === 'pick') { if (m.hv !== undefined) p.hv = hv(m.hv); if (m.look) p.look = cleanStyle(m.look); if (Number.isInteger(m.race) && RACES[m.race]) p.race = m.race; if (Number.isInteger(m.col) && this.freeCol().includes(m.col)) p.col = m.col; if (Number.isInteger(m.team) && m.team >= 0 && m.team < this.set.teams && this.players.filter((q) => q !== p && q.team === m.team).length < (places(this.set.fmt)?.n ?? 0)) p.team = m.team; }
      else if (m.c === 'ready') { p.ready = !!m.v; if (p.ready) this.on.ready?.(p); } else if (m.c === 'set' && boss) this.change(m); else if (m.c === 'start' && boss) { const w = this.waiting(); if (w.length && !m.force) return this.send([id], { k: 'wait', names: w.map((q) => q.name) }); return this.count(); } else if (m.c === 'kick' && boss && m.id !== id) { this.players = this.players.filter((q) => q.id !== m.id); this.send([m.id], { k: 'kicked' }); } else if (m.c === 'leave') { this.players = this.players.filter((q) => q !== p); }
      return this.changed();
    }
    if (this.phase === 'end') { if (m.c === 'again' && boss) { this.toLobby(); if (m.now) { this.players.forEach((q) => { q.ready = q.conn; }); this.count(); } } return; }
    if (this.phase !== 'battle') return; if (m.c === 'stop' && boss) return this.toLobby();
    this.command(this.sim.b.findIndex((b) => b.pid === id), m, id);
  }
  // ---------- chat ----------
  teamOf(p) { const b = this.phase !== 'lobby' && this.sim?.b.find((q) => q.pid === p.id); if (b) return this.setup.teams || this.sim.b.some((q) => q !== b && q.team === b.team) ? b.team : null; const f = this.set.fmt; return this.daily ? null : f === 'coop' ? 0 : places(f) ? p.team : null; }
  chat(p, m) { // team messages only ever go to that team's phones, never to the TV
    const t = String(m.t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120), now = Date.now(); if (!t) return;
    p.said = (p.said || []).filter((q) => now - q < 8000); if (p.said.length >= 5) return this.send([p.id], { k: 'no', why: 'Slow down a little, then try again' }); p.said.push(now);
    const team = this.teamOf(p), only = m.team === 1 && team !== null, msg = { k: 'chat', id: p.id, name: p.name, col: p.col, t, team: only ? 1 : 0 };
    if (only) return this.send(this.players.filter((q) => q.conn && this.teamOf(q) === team).map((q) => q.id), msg); this.talk = [...(this.talk || []), msg].slice(-20); this.send(null, msg); this.on.chat?.(msg);
  }
  command(o, m, id) {
    if (o < 0) return; const s = this.sim, ok = Number.isFinite, ids = Array.isArray(m.u) ? m.u.slice(0, 120) : null, live = s.b[o].alive;
    if (m.c === 'haz' && ok(m.x) && ok(m.y)) { if (!s.hazard(o, m.x, m.y, m.h === 1) && m.h === 1 && s.b[o].haz <= 0) this.send([id], { k: 'no', why: 'Nobody there to bless' }); return; } if (m.c === 'bet' && Number.isInteger(m.i)) return s.bet(o, m.i); if (!live && !(m.c === 'move' || m.c === 'hero')) return; if (m.c === 'help') return s.help(o); if (m.c === 'card' && Number.isInteger(m.i)) return s.card(o, m.i);
    if (m.c === 'move' && ids && ok(m.x) && ok(m.y)) { const b = Number.isInteger(m.b) && s.b[m.b] && s.b[m.b].alive && !s.ally(o, m.b) ? m.b : -1; s.order(o, ids, m.x, m.y, b, m.r === 1); }
    else if (m.c === 'mass' && Number.isInteger(m.b)) s.mass(o, m.b, m.s !== 0); else if (m.c === 'massat' && ok(m.x) && ok(m.y)) s.massAt(o, Math.max(1, Math.min(s.map.w - 1, m.x)), Math.max(1, Math.min(s.map.h - 1, m.y)), m.s !== 0); else if (m.c === 'core') { s.b[o].stream = -1; s.order(o, null, s.map.w / 2, s.map.h / 2); } else if (m.c === 'home') { s.b[o].stream = -1; s.order(o, null, ...s.rally(s.b[o]), -1, true); }
    else if (m.c === 'power') { if (!s.power(o, ok(m.x) ? m.x : undefined, ok(m.y) ? m.y : undefined) && s.b[o].power >= 1) this.send([id], { k: 'no', why: RACES[s.b[o].race].power[0] === 'cannon' ? 'No units near your bunker to launch' : 'You can\'t go there' }); } else if (m.c === 'hero') { if (!s.heroPower(o) && s.b[o].hab >= 1 && s.b[o].hero) this.send([id], { k: 'no', why: 'No enemies close enough to your hero' }); } else if (m.c === 'load') s.load(o); else if (m.c === 'unload') s.unload(o);
  }
  change(m) { if (this.daily) return; const s = this.set; if (m.map === 'auto' || MAPS.some((q) => q.id === m.map)) s.map = m.map; if (MODES[m.mode]) s.mode = m.mode; if (WORLDS[m.world]) s.world = m.world; if (SKILL[m.skill]) s.skill = m.skill; if (FORMATS.some(([k]) => k === m.fmt) && m.fmt !== s.fmt) { const f = places(m.fmt); if (!f || f.all >= this.players.length) { s.fmt = m.fmt; s.teams = f ? f.t : 0; this.players.forEach((p, i) => { p.team = f ? i % f.t : 0; }); if (m.fmt === 'coop' && !s.bots) s.bots = Math.max(1, Math.min(this.players.length, 20 - this.players.length)); } } if (Number.isInteger(m.bots)) s.bots = Math.max(this.players.length < 2 || s.fmt === 'coop' ? 1 : 0, Math.min(20 - this.players.length, m.bots)); this.changed(); }
  waiting() { const v = this.vip(); return this.players.filter((p) => p.conn && p !== v && !p.ready); } // everyone the host still has to wait for
  count() { if (this.phase !== 'lobby' || !this.players.length) return; this.phase = 'count'; this.build(); this.changed(); this.send(null, { k: 'start', setup: this.setup, in: 6 }); this.on.count?.(); this.timer = setTimeout(() => { if (this.phase !== 'count') return; this.phase = 'battle'; this.changed(); this.on.battle?.(); }, 6000); }
  build() {
    if (this.practice) { // the tutorial: one quiet opponent who never attacks, and a small army to try things with
      const p = this.players[0], s = (this.sim = new Sim({ map: 'alley', seed: 5, minutes: 60, players: [{ id: p.id, name: p.name, race: p.race, col: p.col, hv: p.hv, look: p.look }, { id: 'bot1', name: 'Dummy', race: p.race === 9 ? 5 : 9, col: p.col === 0 ? 1 : 0, bot: true }] })), b = s.b[1]; b.think = b.spawn = b.hcd = b.off = 1e9; b.inside = []; b.offer = []; b.owed = 0; s.boss.t = 1e9; for (const u of s.mine(1)) s.units.delete(u.i); this.setup = s.setup(); this.acc = 0; return; }
    if (this.daily) { const D = this.daily, p = this.players[0], names = ['Zero', 'Nyx', 'Rook', 'Juno', 'Moth']; const cols = COLORS.map((_, i) => i).filter((i) => i !== p.col); this.sim = new Sim({ map: D.map, seed: D.seed, minutes: 14, skill: 1, players: D.races.map((race, i) => i ? { id: 'bot' + i, name: names[i - 1] || BOTS[i + 8], race, col: cols[i - 1], bot: true } : { id: p.id, name: p.name, race, col: p.col, look: p.look, hv: p.hv, crown: this.crowns.includes(p.id) }) }); this.setup = this.sim.setup(); this.acc = 0; return; }
    const F = places(this.set.fmt), co = this.set.fmt === 'coop', n = this.size(), count = (t) => list.filter((q) => q.team === t).length, list = [], hum = this.players.map((p) => ({ id: p.id, name: p.name, race: p.race, col: p.col, look: p.look, hv: p.hv, crown: this.crowns.includes(p.id), team: F ? p.team : co ? 0 : undefined, bot: !p.conn })), names = BOTS.slice().sort((a, b) => (a in this.rivals) - (b in this.rivals) || Math.random() - 0.5);
    for (const p of hum) { if (F && count(p.team) >= F.n) p.team = Array.from({ length: F.t }, (_, i) => i).sort((a, b) => count(a) - count(b))[0]; list.push(p); }
    while (list.length < n) { const used = new Set(list.map((p) => p.race)), races = RACES.map((_, i) => i).filter((i) => !used.has(i)), cols = COLORS.map((_, i) => i).filter((i) => !list.some((p) => p.col === i)); const team = F ? Array.from({ length: F.t }, (_, i) => i).sort((a, b) => count(a) - count(b))[0] : co ? 1 : undefined; const name = names.pop(), old = this.rivals[name]; list.push({ id: 'bot' + list.length, name, race: races.includes(old) ? old : pick(races), col: cols[0], team, bot: true, hv: pick([0, 1, 2]), crown: this.crowns.includes('b:' + name) }); }
    // Team mates sit next to each other; everyone else is shuffled round the edge.
    list.sort(() => Math.random() - 0.5); if (F || co) list.sort((a, b) => a.team - b.team);
    const key = (p) => (p.bot && p.id.startsWith('bot') ? 'b:' + p.name : p.id); list.forEach((p) => { const g = this.grudge[key(p)]; p.gr = g ? list.findIndex((q) => key(q) === g) : -1; if (p.gr >= 0 && list[p.gr].team !== undefined && list[p.gr].team === p.team) p.gr = -1; });
    const map = this.mapId() || pick(mapFor(n).filter((m) => m.min <= n + 1 || n < 3) .filter((m) => m.id !== this.lastMap).map((m) => m.id)) || 'grid'; this.lastMap = map;
    this.sim = new Sim({ map, players: list, mode: this.set.mode, seed: 1 + ((Math.random() * 9999) | 0), minutes: this.set.world === 'wild' ? 18 : 14, wild: this.set.world === 'wild' ? 1 : 0, skill: SKILL[this.set.skill][1] }); this.setup = this.sim.setup(); if (F || co) this.setup.teams = 1; this.acc = 0;
  }
  toLobby() { clearTimeout(this.timer); this.practice = false; this.phase = 'lobby'; this.sim = null; const old = Date.now() - 60000; this.players = this.players.filter((p) => p.conn || p.off > old); this.players.forEach((p) => { p.ready = false; }); this.changed(); }
  note(t) { this.send(null, { k: 'note', t }); this.on.note?.(t); }
  // ---------- the match ----------
  tick(ms) {
    const now = Date.now(); if (this.phase === 'lobby') { const n = this.players.length; this.players = this.players.filter((p) => p.conn || now - p.off < 45000); if (n !== this.players.length) this.changed(); return; }
    if (this.phase !== 'battle') return; const s = this.sim;
    for (const p of this.players) if (!p.conn && now - p.off > 12000) { const b = s.b.find((q) => q.pid === p.id); if (b && !b.bot) { b.bot = true; b.think = 0; } }
    this.acc += Math.min(ms, 1500) / 1000; while (this.acc >= 0.05) { this.acc -= 0.05; s.tick(0.05); if (++this.n % (s.units.size > 450 ? 3 : 2) === 0) { const b = s.snapshot(); this.send(null, b); this.on.snap?.(b); const e = s.drain(); if (e.length) { this.send(null, { k: 'ev', l: e }); this.on.events?.(e); } } if (this.n % 6 === 0 || s.over) { const i = { k: 'info', i: s.info() }; this.send(null, i); this.on.info?.(i.i); } if (s.over) return this.finish(); }
  }
  finish() { if (this.practice) return this.toLobby(); const s = this.sim, more = s.results(), key = (q) => (q.pid.startsWith('bot') ? 'b:' + q.name : q.pid); this.grudge = {}; this.rivals = {}; this.crowns = []; for (const q of s.b) { if (q.by >= 0) { const k = s.b[q.by]; this.grudge[key(q)] = key(k); if (!q.pid.startsWith('bot') && k.pid.startsWith('bot')) this.rivals[k.name] = k.race; } if (q.team === s.over.team) this.crowns.push(key(q)); }
    const b = s.b.map((q, i) => ({ i, name: q.name, id: q.pid, race: q.race, col: q.col, team: q.team, kills: Math.floor(q.kills), tier: q.tier, out: q.score, alive: q.alive, t: q.alive ? s.t : q.downAt, win: q.team === s.over.team, ...more[i] })).sort((x, y) => y.win - x.win || y.alive - x.alive || y.t - x.t || y.kills - x.kills); this.results = { t: s.t, map: s.map.name, teams: !!this.setup.teams, daily: this.daily?.day, b }; const aw = giveAwards(b); b.forEach((q) => { q.aw = aw[q.i]; delete q.st; }); this.phase = 'over'; this.timer = setTimeout(() => { this.phase = 'end'; this.sim = null; this.send(null, { k: 'end', results: this.results }); this.changed(); this.on.end?.(); }, 3500); }
}
