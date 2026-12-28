// The front page: a real computer battle runs behind it.
import { View } from './view.js';
import { Sim } from './sim.js';
import { RACES, heroOf } from './races.js';
import { keepFresh } from './update.js';
const small = innerWidth < 800, v = new View(document.getElementById('view'), { quality: small ? 1 : 2, tv: true }); v.top = 0.95; let s, acc = 0, k = 0, done = 0;
const fresh = () => { const r = RACES.map((_, i) => i).sort(() => Math.random() - 0.5), m = ['alley', 'metro', 'bridge', 'pit', 'canyon', 'kaiju', 'sink', 'spin', 'gates', 'ball']; s = new Sim({ map: m[(Math.random() * m.length) | 0], seed: 1 + ((Math.random() * 999) | 0), minutes: 6, players: Array.from({ length: 5 }, (_, i) => ({ id: 'd' + i, name: '', race: r[i], col: [5, 7, 0, 2, 6][i], bot: true })) }); s.b.forEach((b) => { b.kills = 14; }); for (let i = 0; i < 500; i++) s.tick(0.05); s.drain(); v.setMatch(s.setup()); done = 0; };
fresh(); const still = matchMedia('(prefers-reduced-motion:reduce)').matches; let last = performance.now(), a = 0;
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (document.hidden || scrollY > innerHeight * 1.1) return; if (still && k > 40) return; acc += dt; while (acc > 0.05 && !s.over) { acc -= 0.05; s.tick(0.05); if (++k % 2 === 0) { v.snap(s.snapshot()); v.events(s.drain()); } if (k % 8 === 0) v.info(s.info()); } if (s.over && (done += dt) > 3) fresh(); a += dt; const L = v.look, m = v.map; L.x = m.w / 2 + Math.sin(a * 0.07) * m.w * 0.2; L.y = m.h * 0.52 + Math.cos(a * 0.05) * m.h * 0.12; L.d = m.w * (small ? 1.5 : 1.75); L.tilt = 0.72; v.frame(dt); }
v.frameAll = () => {}; requestAnimationFrame(loop);
document.getElementById('races').innerHTML = RACES.map((r, i) => `<li style="--g:${r.c[2]}"><b>${r.name}</b><span>${r.blurb}</span><em>★ ${[0, 1, 2].map((v) => heroOf(i, v)[0]).join(', ')}</em></li>`).join('');
const f = document.getElementById('jf'); f.onsubmit = (e) => { e.preventDefault(); location.href = '/play?c=' + f.c.value.toUpperCase(); };
let ask; const ib = document.getElementById('install'); addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; ib.hidden = false; }); ib.onclick = () => ask?.prompt(); keepFresh(() => true);
