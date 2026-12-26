// Bits of interface shared by the TV and the phone.
import { RACES, COLORS, LEVELS, HEROES } from './races.js';
import { T, CELL, blocks, trainAt } from './maps.js';
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const LOGO = '<svg class="hz" viewBox="0 0 100 100" aria-hidden="true"><path d="M74 24C58 6 24 16 27 42c2 18 24 20 50 12M80 53 18 78"/></svg>';
const ink = (c) => { const n = parseInt(COLORS[c].slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 140 ? '#0b1210' : '#fff'; };
export const colVars = (c) => `--c:${COLORS[c]};--ci:${ink(c)}`;

export class Labels { // name plates that float over the bunkers
  constructor(box, view) { this.box = box; this.view = view; this.l = []; }
  build(setup, me = -1) { this.box.innerHTML = ''; this.l = setup.players.map((p, i) => { const e = document.createElement('div'); e.className = 'plate' + (i === me ? ' me' : setup.teams && me >= 0 && setup.players[me].team === p.team ? ' ally' : ''); e.style.cssText = colVars(p.col); e.innerHTML = `<b>${setup.teams ? `<em>${'ABCDE'[p.team]}</em>` : ''}${esc(p.name)}</b><i class="hp"><u></u></i><span class="pips">${'<s></s>'.repeat(LEVELS)}</span>`; this.box.append(e); return { e, hp: e.querySelector('u'), pips: e.querySelectorAll('s') }; }); this.setup = setup; }
  update(info) { if (!info) return; info.b.forEach((b, i) => { const q = this.l[i], v = this.view.bases?.[i]; if (!q || !v) return; const p = this.view.screen(v.x, v.y - 1, 7.6), on = p.x > -60 && p.y > -30 && p.x < this.view.w + 60 && p.y < this.view.h + 30; q.e.style.display = on ? '' : 'none'; if (!on) return; q.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; const hp = b[0]; if (q.v !== hp) { q.v = hp; q.hp.style.width = hp / 10 + '%'; q.e.classList.toggle('low', hp < 300 && b[5]); } const k = `${b[3]}${b[5]}${b[1] >= 1}${info.king === i}${b[11]}`; if (q.k !== k) { q.k = k; q.pips.forEach((s, j) => s.classList.toggle('on', j <= b[3])); q.e.classList.toggle('out', !b[5]); q.e.classList.toggle('armed', b[1] >= 1 && !!b[5]); q.e.classList.toggle('king', info.king === i); } }); }
}

export class MiniMap {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); }
  setMap(m, theme) { this.m = m; const b = (this.bg = document.createElement('canvas')), k = 6; b.width = m.gw * k; b.height = m.gh * k; const c = b.getContext('2d'); c.fillStyle = '#1d2623'; c.fillRect(0, 0, b.width, b.height); for (let y = 0; y < m.gh; y++) for (let x = 0; x < m.gw; x++) { const v = m.g[y * m.gw + x]; if (v === T.OPEN) continue; c.fillStyle = v === T.WALL ? '#5b6a64' : v === T.VOID ? '#050807' : v === T.ACID ? '#4d7a16' : v === T.RAIL ? '#4a3f25' : '#1d2623'; c.fillRect(x * k, y * k, k, k); } this.moving = []; for (let i = 0; i < m.g.length; i++) if ([T.GATE_A, T.GATE_B, T.BRIDGE_A, T.BRIDGE_B].includes(m.g[i])) this.moving.push([i % m.gw, (i / m.gw) | 0, m.g[i]]); }
  size(w) { const d = Math.min(2, devicePixelRatio || 1), h = w * this.m.h / this.m.w; if (this.w === w && this.cv.height === Math.round(h * d)) return; this.w = w; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
  draw(view, setup, info, me, big, target = -1, spot = null) {
    const { c, m } = this; if (!m || !info) return; const k = this.cv.width / m.w, t = view.clock; c.imageSmoothingEnabled = false; c.drawImage(this.bg, 0, 0, this.cv.width, this.cv.height); for (const [x, y, v] of this.moving) { const b = blocks(v, t), g = v === T.GATE_A || v === T.GATE_B; c.fillStyle = b ? (g ? '#ff4b3e' : '#050807') : g ? '#33423c' : '#6c7f78'; c.fillRect(x * CELL * k, y * CELL * k, CELL * k + 0.5, CELL * k + 0.5); }
    c.strokeStyle = 'rgba(255,176,46,.8)'; c.lineWidth = Math.max(1, k * 0.5); c.beginPath(); c.arc(m.w / 2 * k, m.h / 2 * k, 5 * k, 0, 7); c.stroke(); m.rails.forEach((r, i) => { const q = trainAt(m, i, t); if (q && !q.warn) { c.fillStyle = '#fff'; c.fillRect(q.x0 * k, r * CELL * k, (q.x1 - q.x0) * k, CELL * k); } });
    const s = view.snaps.at(-1); if (s) for (const u of s.u) { if (u.k >= 250) { const r = 3.4 * Math.max(k, 0.9); c.fillStyle = '#ffd45a'; c.beginPath(); c.arc(u.x * k, u.y * k, r, 0, 7); c.fill(); c.fillStyle = COLORS[setup.players[u.o].col]; c.beginPath(); c.arc(u.x * k, u.y * k, r * 0.62, 0, 7); c.fill(); continue; } c.fillStyle = COLORS[setup.players[u.o].col]; const r = (u.o === me ? 2.1 : 1.6) * Math.max(k, 0.8); c.fillRect(u.x * k - r / 2, u.y * k - r / 2, r, r); }
    info.b.forEach((b, i) => { const p = setup.players[i], X = b[6] * k, Y = b[7] * k, r = (big ? 5.2 : 4.2) * k; c.beginPath(); if (i === me) { c.moveTo(X, Y - r * 1.4); c.lineTo(X + r * 1.4, Y); c.lineTo(X, Y + r * 1.4); c.lineTo(X - r * 1.4, Y); c.closePath(); } else c.rect(X - r, Y - r, r * 2, r * 2); c.fillStyle = b[5] ? COLORS[p.col] : '#39423f'; c.fill(); c.lineWidth = Math.max(1, k * (i === target ? 1.6 : 0.7)); c.strokeStyle = i === target || i === me ? '#fff' : '#0b1210'; c.stroke(); if (setup.teams && me >= 0 && i !== me && p.team === setup.players[me].team && b[5]) { c.strokeStyle = '#4db4ff'; c.lineWidth = Math.max(1.5, k); c.strokeRect(X - r - k * 1.6, Y - r - k * 1.6, r * 2 + k * 3.2, r * 2 + k * 3.2); } if (big && b[5]) { c.fillStyle = '#0b1210'; c.fillRect(X - r, Y + r * 1.25, r * 2, k * 1.7); c.fillStyle = '#fff'; c.fillRect(X - r, Y + r * 1.25, r * 2 * b[0] / 1000, k * 1.7); } });
    if (spot) { const X = spot.x * k, Y = spot.y * k, r = 3.4 * k + Math.sin(view.time * 6) * k * 0.6; c.strokeStyle = '#fff'; c.lineWidth = Math.max(1.5, k * 0.8); c.beginPath(); c.arc(X, Y, r, 0, 7); c.moveTo(X - r * 1.6, Y); c.lineTo(X + r * 1.6, Y); c.moveTo(X, Y - r * 1.6); c.lineTo(X, Y + r * 1.6); c.stroke(); }
    if (!big) { const q = [[0, 0], [view.w, 0], [view.w, view.h], [0, view.h]].map(([x, y]) => view.ground2(x, y)); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x * k, p.y * k)); c.closePath(); c.stroke(); }
  }
  at(e) { const r = this.cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * this.m.w, y: (e.clientY - r.top) / r.height * this.m.h }; }
}

// The host can start without everyone, but has to confirm it. Resolves to true for "start anyway".
export function askForce(names) {
  document.querySelector('.ask')?.remove(); const d = document.createElement('dialog'), n = names.length, who = n > 4 ? `${names.slice(0, 3).join(', ')} and ${n - 3} others` : names.join(', ').replace(/, ([^,]*)$/, ' and $1'); d.className = 'ask'; d.innerHTML = `<h2>Start without everyone ready?</h2><p><b>${esc(who)}</b> ${n > 1 ? 'are' : 'is'} not ready yet. The battle will start for them too.</p><button class="go" data-r="0" autofocus>Keep waiting</button><button class="force" data-r="1">Start anyway</button>`; document.body.append(d); d.showModal();
  return new Promise((ok) => { d.onclick = (e) => { const b = e.target.closest('button'); if (b) d.returnValue = b.dataset.r; if (b || e.target === d) d.close(); }; d.onclose = () => { d.remove(); ok(d.returnValue === '1'); }; });
}
export function podium(res, me) {
  const w = res.b.filter((b) => b.win), tm = (b) => (res.teams ? `<em class="tm">${'ABCDE'[b.team]}</em>` : ''), title = w.length > 1 ? w.map((b) => esc(b.name)).join(' + ') : esc(w[0]?.name || 'Nobody');
  return `<div class="podium" style="${colVars(w[0]?.col ?? 0)}"><p class="over">${w.some((b) => b.id === me) ? 'You win' : 'Winner'}</p><h1>${title}</h1><p class="sub">${esc(RACES[w[0]?.race ?? 0].name)} took ${esc(res.map)} in ${clock(res.t)}</p>
  <table><thead><tr><th></th><th>Player</th><th>Race</th><th>Level</th><th>Kills</th><th>Bunkers</th><th>Lasted</th></tr></thead><tbody>${res.b.map((b, i) => `<tr class="${b.id === me ? 'me' : ''}" style="${colVars(b.col)}"><td>${i + 1}</td><td><i class="dot"></i>${tm(b)}${esc(b.name)}</td><td>${esc(RACES[b.race].name)}</td><td>${b.tier + 1}</td><td>${b.kills}</td><td>${b.out}</td><td>${clock(b.t)}</td></tr>`).join('')}</tbody></table></div>`;
}
export function newsText(e, setup, mode) { // turns an event into a line for the feed, or nothing
  const n = (i) => setup.players[i]?.name || '?', r = (i) => RACES[setup.players[i].race]; const [k, a, b] = e;
  if (k === 'down') return { t: b >= 0 ? `${n(b)} destroyed ${n(a)}` : `${n(a)} is out`, c: setup.players[b >= 0 ? b : a].col, big: 1 };
  if (k === 'evo') return { t: `${n(a)} reached level ${b + 1}: ${r(a).units[b][0]}`, c: setup.players[a].col };
  if (k === 'pow') return { t: `${n(a)}: ${r(a).power[1]}`, c: setup.players[a].col };
  if (k === 'hdown') { const h = HEROES[r(a).id][0]; return { t: b >= 0 ? `${n(b)} took down ${h}` : `${h} has fallen`, c: setup.players[b >= 0 ? b : a].col, big: 1 }; } if (k === 'hpow') return { t: `${HEROES[r(a).id][0]}: ${HEROES[r(a).id][5][1]}`, c: setup.players[a].col };
  if (k === 'king') return { t: `Bounty on ${n(a)}: kills count for more`, c: setup.players[a].col }; if (k === 'fusion') return a ? { t: 'Fusion round! New units are two in one', c: 2, big: 1 } : { t: 'Fusion round over', c: 2 };
  if (k === 'sudden') return { t: 'Sudden death! Bunkers are crumbling', c: 0, big: 1 }; if (k === 'core') { const p = setup.players.filter((q) => q.team === a); return p.length ? { t: `${p.length > 1 ? p.map((q) => q.name).join(' + ') : p[0].name} ${p.length > 1 ? 'hold' : 'holds'} the core`, c: p[0].col } : null; }
  if (k === 'train') return { t: 'Train coming. Clear the tracks', c: 5 }; if (k === 'shift') return null; return null;
}
