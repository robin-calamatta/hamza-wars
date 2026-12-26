// The TV at /tv: runs the lobby and the battle, and shows both.
import qrcode from 'qrcode-generator';
import { View } from './view.js';
import { Sim } from './sim.js';
import { RACES } from './races.js';
import { MAPS } from './maps.js';
import { Net } from './net.js';
import { Host, MODES, SKILL } from './host.js';
import { Sound } from './audio.js';
import { $, esc, clock, LOGO, colVars, Labels, podium, newsText } from './hud.js';

const app = $('#app'), snd = new Sound(); app.innerHTML = '<canvas id="view"></canvas><div id="plates"></div><div id="ui"></div><div id="fade"></div>'; const ui = $('#ui'), view = new View($('#view'), { quality: +(new URLSearchParams(location.search).get('q') ?? 3), tv: true }), labels = new Labels($('#plates'), view);
let room = null, net = null, host = null, demo = null, demoInfo = null, info = null, screen = '';
const url = () => `${location.origin}/play?c=${room.code}`;

async function boot() {
  const old = (() => { try { return JSON.parse(sessionStorage.getItem('hw:tv')); } catch { return null; } })(); if (old && Date.now() - old.at < 3600e3 * 6) { const ok = await fetch('/api/room/' + old.room.code).then((r) => r.json()).catch(() => null); if (ok?.ok) { room = old.room; start(old.host); return; } }
  for (let i = 0; ; i++) { try { const r = await fetch('/api/rooms', { method: 'POST', body: '{}' }).then((x) => x.json()); if (r.code) { room = r; break; } } catch { /* try again */ } ui.innerHTML = '<p class="wait">Looking for the server…</p>'; await new Promise((r) => setTimeout(r, Math.min(8000, 800 * 2 ** i))); } start();
}
function start(saved) {
  host = new Host((ids, m) => { if (!net) return; if (m instanceof ArrayBuffer) net.send(m); else if (ids) net.send(JSON.stringify({ to: ids, d: JSON.stringify(m) })); else net.send(m); }, saved);
  Object.assign(host.on, { change() { if (host.phase === 'lobby') lobby(); else if (host.phase === 'end') footer(); }, joined() { snd.sfx('join'); }, count: intro, battle() { info = host.sim.info(); view.info(info); $('.intro')?.remove(); hud(); }, setup() { labels.build(host.setup); }, snap(b) { view.snap(b); }, info(i) { info = i; view.info(i); hudUpdate(); }, events(l) { view.events(l); snd.events(l, -1, info); for (const e of l) { const n = newsText(e, host.setup); if (n) feed(n); } }, note(t) { feed({ t, c: 8 }); }, end: results });
  net = new Net(`/ws/${room.code}?role=tv&key=${room.key}`, { open() {}, message(m) { if (m.k === 'here') host.here(m.ids); else if (m.from) host.message(m.from, m.m); }, error() { sessionStorage.removeItem('hw:tv'); location.reload(); } });
  setInterval(() => { try { sessionStorage.setItem('hw:tv', JSON.stringify({ at: Date.now(), room, host: host.save() })); } catch { /* too big or private */ } }, 4000);
  if (host.phase === 'battle') { view.setMatch(host.setup); labels.build(host.setup); info = host.sim.info(); view.info(info); hud(); } else if (host.phase === 'end') results(); else lobby(true);
  // A worker keeps time, so the battle goes on even when this tab is in the background.
  let t = performance.now(); const beat = () => { const n = performance.now(); host.tick(n - t); if (demo && !document.hidden) demoStep((n - t) / 1000); t = n; }; try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' }))); w.onmessage = beat; } catch { setInterval(beat, 25); }
}

// ---------- lobby, with a computer battle playing behind it ----------
function newDemo() { const maps = ['alley', 'metro', 'bridge', 'canyon', 'pit'], r = RACES.map((_, i) => i).sort(() => Math.random() - 0.5); demo = new Sim({ map: maps[(Math.random() * maps.length) | 0], seed: 1 + ((Math.random() * 999) | 0), minutes: 6, players: Array.from({ length: 4 }, (_, i) => ({ id: 'd' + i, name: '', race: r[i], col: [5, 7, 0, 2][i], bot: true })) }); demo.acc = 0; demo.k = 0; view.setMatch(demo.setup()); labels.box.innerHTML = ''; labels.l = []; }
function demoStep(dt) { demo.acc += Math.min(dt, 0.2); while (demo.acc > 0.05) { demo.acc -= 0.05; demo.tick(0.05); if (++demo.k % 2 === 0) { view.snap(demo.snapshot()); view.events(demo.drain()); } if (demo.k % 8 === 0) view.info(demo.info()); } if (demo.over) { demo.done = (demo.done || 0) + dt; if (demo.done > 3) newDemo(); } }
function qrSvg(t) { const q = qrcode(0, 'M'); q.addData(t); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="Scan to join"><path fill="#fff" d="M-2-2h${n + 4}v${n + 4}h-${n + 4}z"/><path fill="#0b1210" d="${d}"/></svg>`; }
function lobby(force) {
  if (screen !== 'lobby' || force) { screen = 'lobby'; app.className = 'tv lobby'; snd.heat = 0; view.shift = 1; newDemo(); ui.innerHTML = `<aside class="join"><div class="brand big">${LOGO}<span>Hamza<br>Wars</span></div><div class="qr">${qrSvg(url())}</div><p class="where">Scan with your phone, or go to<br><b>${esc(location.host)}/play</b></p><p class="cd">${room.code}</p></aside><main><ul class="players"></ul></main><footer></footer><div class="corner"><button data-k="f">Full screen</button><button data-k="m">Music</button></div>`; ui.onclick = click; }
  const l = host.lobby(), s = l.set, map = MAPS.find((m) => m.id === s.map); $('.players').innerHTML = l.players.map((p) => `<li style="${colVars(p.col)}" class="${p.conn ? '' : 'away'}"><b>${esc(p.name)}</b><span>${esc(RACES[p.race].name)}</span>${s.teams ? `<em>Team ${'ABCD'[p.team]}</em>` : ''}${p.id === l.vip ? '<em>Host</em>' : p.ready ? '<em class="ok">Ready</em>' : ''}</li>`).join('') || '<li class="none">Up to 20 players. The first one in is the host.</li>';
  app.classList.toggle('many', l.players.length > 8); $('footer').innerHTML = `<div class="opt"><button data-o="map"><small>Map</small>${map ? map.name : 'Surprise me'}</button><button data-o="mode"><small>To win</small>${MODES[s.mode][0]}</button><button data-o="teams"><small>Teams</small>${s.teams || 'None'}</button><button data-o="bots"><small>Computer players</small>${s.bots}</button><button data-o="skill"><small>They are</small>${SKILL[s.skill][0]}</button></div>${l.players.length ? `<button class="go" data-o="start">Start the war</button>` : ''}`;
}
const cyc = (l, c) => l[(l.indexOf(c) + 1) % l.length];
function click(e) { const b = e.target.closest('button'); if (!b) return; snd.start(); if (b.dataset.k) return key(b.dataset.k); const s = host.set, o = b.dataset.o; if (o === 'start') host.count(); else if (o === 'map') host.change({ map: cyc(['auto', ...MAPS.filter((m) => m.max >= host.size()).map((m) => m.id)], s.map) }); else if (o === 'mode') host.change({ mode: cyc(['last', 'core'], s.mode) }); else if (o === 'teams') host.change({ teams: cyc([0, 2, 3, 4], s.teams) }); else if (o === 'skill') host.change({ skill: cyc(Object.keys(SKILL), s.skill) }); else if (o === 'bots') host.change({ bots: s.bots >= 20 - host.players.length ? 0 : s.bots + 1 }); else if (o === 'again') host.toLobby(); }
function key(k) { if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); if (k === 'm') { snd.start(); snd.music = !snd.music; tip(snd.music ? 'Music on' : 'Music off'); } }
const tip = (t) => { let e = $('.tip'); if (!e) { e = document.createElement('p'); e.className = 'tip'; app.append(e); } e.textContent = t; clearTimeout(tip.t); tip.t = setTimeout(() => e.remove(), 1600); };
addEventListener('keydown', (e) => { snd.start(); const k = e.key.toLowerCase(); if ('fm'.includes(k) && k.length === 1) key(k); if (k === 'enter' && !/BUTTON/.test(document.activeElement?.tagName)) { if (host?.phase === 'lobby' && host.players.length) host.count(); else if (host?.phase === 'end') host.toLobby(); } }); addEventListener('pointerdown', () => snd.start()); let mv; addEventListener('pointermove', () => { app.classList.add('mouse'); clearTimeout(mv); mv = setTimeout(() => app.classList.remove('mouse'), 2500); });

// ---------- the match ----------
function intro() { demo = null; screen = 'intro'; app.className = 'tv battle'; view.shift = 0; const s = host.setup, m = MAPS.find((q) => q.id === s.map); view.setMatch(s); labels.build(s); info = host.sim.info(); view.info(info); view.snap(host.sim.snapshot()); snd.heat = 0.2; ui.innerHTML = `<div class="intro"><h1>${m.name}</h1><p>${esc(m.tip)}</p><ol><li>Your bunker makes troops by itself</li><li>Kills level them up, five times</li><li>${MODES[s.mode][1]}</li></ol><b></b></div>`; for (let i = 3; i > 0; i--) setTimeout(() => { const e = $('.intro b'); if (e) { e.textContent = i; snd.sfx('count', i === 1); } }, (6 - i) * 1000); }
function hud() { demo = null; screen = 'battle'; app.className = 'tv battle'; view.shift = 0; ui.innerHTML = `<div id="feed"></div><time></time><ol class="lead"></ol><div class="fus" hidden>Fusion round</div><div class="corner"><button data-k="f">Full screen</button><button data-k="m">Music</button></div><p class="late">Late? <b>${room.code}</b></p>`; ui.onclick = click; }
function hudUpdate() { if (screen !== 'battle' || !info) return; const s = host.setup, left = s.minutes * 60 - info.t; $('time').textContent = left > 0 ? clock(left) : 'Sudden death'; $('time').classList.toggle('sd', left <= 0); $('.fus').hidden = !info.fusion; const core = s.mode === 'core'; const l = info.b.map((b, i) => ({ b, p: s.players[i], v: core ? info.core.score[s.players[i].team] || 0 : b[2] })).filter((q) => q.b[5]).sort((a, b) => b.v - a.v).slice(0, 5); const h = l.map((q) => `<li style="${colVars(q.p.col)}"><i class="dot"></i>${esc(q.p.name)}<b>${q.v}${core ? 's' : ''}</b></li>`).join(''); if (hudUpdate.h !== h) { hudUpdate.h = h; $('.lead').innerHTML = `<li class="h">${core ? 'Core held, of 90 s' : 'Most kills'}</li>` + h; } }
function feed(n) { const f = $('#feed'); if (!f) return; const e = document.createElement('p'); e.textContent = n.t; e.style.cssText = colVars(n.c); if (n.big) e.className = 'big'; f.append(e); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => e.remove(), 6500); }
function results() { screen = 'end'; app.className = 'tv end'; labels.box.innerHTML = ''; labels.l = []; snd.heat = 0.1; snd.sfx('win'); const r = host.results; ui.innerHTML = `<div class="result">${podium(r)}</div><footer></footer>`; ui.onclick = click; footer(); }
function footer() { const f = $('footer'); if (f && screen === 'end') f.innerHTML = '<button class="go" data-o="again">Back to the lobby</button>'; }

let last = performance.now(); function loop(t) { requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000); last = t; view.frame(dt); if (screen === 'battle' || screen === 'intro') labels.update(info); } requestAnimationFrame(loop);
window.hw = { view, get host() { return host; }, get room() { return room; } };
boot();
