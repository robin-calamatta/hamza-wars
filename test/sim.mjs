// Plays full matches between computer players: checks they finish, never break, and that no race runs away with it.
//   node test/sim.mjs [matches]
import { Sim, readSnap, TUNE } from '../src/sim.js';
import { RACES } from '../src/races.js';
import { MAPS } from '../src/maps.js';
const N = +process.argv[2] || 24; let bad = 0; const wins = {}, plays = {}, place = {}; const times = []; let slow = 0; const tiers = [];
for (let g = 0; g < N; g++) {
  const map = MAPS[g % MAPS.length], n = g % 3 === 0 ? map.max : g % 3 === 1 ? map.min : Math.round((map.min + map.max) / 2), pool = RACES.map((_, i) => i).sort(() => Math.random() - 0.5);
  const mode = g % 5 === 4 ? 'core' : 'last', teams = (process.env.TEAMS || g % 7 === 6) && n >= 4 ? 2 : 0;
  const s = new Sim({ map: map.id, mode, seed: g + 1, minutes: process.env.WILD ? 18 : 14, wild: process.env.WILD ? 1 : 0, players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, race: pool[i], col: i, team: teams ? i % teams : i, bot: 1 })) });
  let worst = 0, sum = 0, k = 0, most = 0; while (!s.over && s.t < 1500) { const a = performance.now(); s.tick(0.05); const d = performance.now() - a; worst = Math.max(worst, d); sum += d; k++; most = Math.max(most, s.units.size); if (k % 40 === 0) { const r = readSnap(s.snapshot()); if (r.u.some((u) => !(u.x >= 0 && u.y >= 0))) { bad++; console.log('BAD POSITION', map.id); break; } } if (k % 900 === 0) { const c = Sim.load(s.save()); c.tick(0.05); } for (const e of s.drain()) if (e[0] === 'rebuilt') s.reb = (s.reb || 0) + 1; }
  if (!s.over) { bad++; console.log('NEVER ENDED', map.id, n); continue; }
  times.push(s.t); const dn = s.b.filter((b) => !b.alive).map((b) => b.downAt / 60).sort((a, b) => a - b); slow = Math.max(slow, sum / k); tiers.push(Math.max(...s.b.map((b) => b.tier)));
  const order = s.b.slice().sort((a, b) => (b.alive - a.alive) || b.downAt - a.downAt || b.kills - a.kills); order.forEach((b, i) => { const r = RACES[b.race].id; plays[r] = (plays[r] || 0) + 1; if (b.team === s.over.team && !teams) wins[r] = (wins[r] || 0) + 1; place[r] = (place[r] || 0) + (n > 1 ? 1 - i / (n - 1) : 1); });
  if (N <= 40) console.log(map.id.padEnd(8), String(n).padStart(2), mode, `${(s.t / 60).toFixed(1)}min`, 'top level', tiers.at(-1) + 1, 'units', most, `avg ${(sum / k).toFixed(2)}ms worst ${worst.toFixed(0)}ms`, 'first out', (dn[0] || 0).toFixed(1), 'hero lv', Math.max(...s.b.map((b) => b.hlv)) + 1, 'rebuilt', s.reb || 0, 'farmed', s.b.reduce((a, b) => a + (b.st.farm || 0), 0), 'half out', (dn[dn.length >> 1] || 0).toFixed(1), 'lvl5@', (Math.min(...s.b.map((b) => b.t4 || 9e9)) / 60).toFixed(1), 'lvl10@', (Math.min(...s.b.map((b) => b.t9 || 9e9)) / 60).toFixed(1), 'won by', s.b.filter((b) => b.team === s.over.team).map((b) => RACES[b.race].id).join('+'));
}
const rank = Object.keys(plays).map((r) => [r, place[r] / plays[r], wins[r] || 0, plays[r]]).sort((a, b) => b[1] - a[1]);
console.log(rank.map((r) => `${r[0]} ${r[1].toFixed(2)} (${r[2]}/${r[3]})`).join('  '));
console.log(`average ${(times.reduce((a, b) => a + b, 0) / times.length / 60).toFixed(1)} min, longest ${(Math.max(...times) / 60).toFixed(1)}, slowest match averaged ${slow.toFixed(2)}ms a step`);
if (process.env.TUNE) console.log(JSON.stringify(Object.fromEntries(rank.map((r) => [r[0], +((TUNE[r[0]] || 1) * (1 - (r[1] - 0.5) * 0.45)).toFixed(3)]))));
if (bad) { console.error(bad, 'problems'); process.exit(1); }
