// The whole battle, with no graphics and no network, so it can also run in tests.
import { TYPES, RACES, EVOLVE, LEVELS, heroType, CREEPS, CREEP0 } from './races.js';
import { makeMap, blocks, trainAt, phaseAt, rng, CELL, T, wet, floodAt, rollAt, ROLL, turn, ringAt, SPIN, RING, mate, SWAP, GATE_R, FLIP, flipAt } from './maps.js';
import { HEROES2 } from './races.js';
import { CARDS, CARD, BOSSES, newStats } from './extras.js';

export const BASE_HP = 34000, BASE_R = 3.2, GARRISON = 8, CORE_R = 8, CORE_WIN = 90;
const ROLE = { // starting numbers for a weight 1, level 1 unit
  M: { hp: 122, dps: 16.5, range: 1.3, speed: 6, every: 0.75 },
  R: { hp: 68, dps: 12, range: 7, speed: 4.8, every: 1.05 },
  F: { hp: 66, dps: 11.5, range: 4.6, speed: 6.6, every: 0.9 },
};
// Rock, paper, scissors: melee beats ranged, ranged beats air, air beats melee.
// Bunkers start out very tough and soften as the match goes on, so nobody is out in the first minute and nothing drags.
const soft = (t) => { const m = t / 60; return 0.15 + 0.05 * m + 0.038 * m * m; };
const EDGE = { MR: 1.35, RF: 1.4, FM: 1.35, MF: 0.75 };
const COST = { splash: 0.86, chain: 0.86, snipe: 0.9, leech: 0.92, heal: 1, boom: 1.04, split: 0.96, siege: 1.05, slow: 1, shock: 0.95, knock: 1, burn: 0.95, swift: 1.0, dodge: 0.95, tough: 0.95, leap: 1.02, rage: 0.98, regen: 1 };
// Small per-race corrections, tuned by test/sim.mjs so no race runs away with it.
export const TUNE = {"saint":0.707,"vanta":0.91,"shogun":0.756,"volt":0.923,"null":1.052,"drak":0.857,"glass":0.884,"cryo":1.012,"howl":0.962,"nomad":1.183,"ghost":0.885,"bass":1.145,"atom":0.943,"deep":0.997,"hex":1.049,"gutter":0.956,"grave":1.183,"spore":0.904,"chitin":1.072,"blood":1.111,"chrono":1.273,"circus":1.201,"pyre":0.884,"rust":1.097,"mirage":1.269};

const STATS = TYPES.map((u, k) => {
  const r = ROLE[u.role], lvl = 1.115 ** u.tier, c = COST[u.trait] || 1;
  return { ...u, k, id: u.creep ? 'creep' : RACES[u.race].id, hp: r.hp * u.w * lvl * c, dmg: r.dps * r.every * u.w * 1.095 ** u.tier * c, every: r.every,
    range: r.range * (u.trait === 'snipe' ? 1.5 : 1) + (u.role === 'M' ? 0.35 * u.w : 0), speed: r.speed * (u.trait === 'swift' ? 1.3 : 1) * (u.w >= 2.5 ? 0.85 : 1), rad: 0.42 + 0.22 * u.w, fly: u.role === 'F' };
});
export const stat = (k) => STATS[k];
const NEW = new Set(Object.values(HEROES2).flat().map((h) => h[5][0]).filter((id) => id !== 'dice'));
const XT = ['und', 'oc', 'ha', 'fe', 'rf', 'vu', 'zz', 'bl', 'rt', 'iv', 'inv', 'doom', 'od', 'ph']; // passing effects: can't die, attacks fast, moves fast, scared or lured, reflects, takes more, asleep, misses, rooted, unseen, nearly unbreakable, doomed, overdosed, will rise again

export const BOSS_TG = -100, BOSS_FIRST = 75, BOSS_WILD = 75, BOSS_OWN = 60; // the boss is a target of its own, with a number no bunker has
export const HOME_R = 15; // how close to a bunker counts as home
const HERO_BACK = 28, HERO_EVERY = 22; // seconds to come back from the dead (plus 1.5 a level), and between uses of the ability
const grow = (b) => [1.13 ** b.hlv, 1.1 ** b.hlv]; // what a hero gains with every level of its own
export const HEVO = [0, 14, 36, 68, 112, 170, 245, 340, 460, 610]; // hero experience for each level, earned from every enemy that falls near the hero
const CAMP = [[0, 0, 0, 1, 1], [2, 2, 3, 3], [4, 5, 2, 3]], CAMP_XP = [1.6, 4, 9.5], CAMP_BACK = [50, 65, 80]; // who lives in each kind of camp, what they are worth to your base, and how long until they return
const nobody = () => ({ i: -1, team: -1, race: RACES.findIndex((r) => r.id === 'rust'), col: 8, c: {}, st: newStats(), stream: -1, alive: false, tier: 0, hlv: 0, x: 0, y: 0, inside: [] }); // creeps belong to player -1, who is not in the list of players

export class Sim {
  // players: [{ id, name, race, col, team, bot }]   mode: 'last' | 'core'
  constructor({ map, players, mode = 'last', seed = 1, minutes = 10, skill = 1, wild = 0 }) {
    this.cfg = { map, mode, seed, minutes, skill, wild }; this.R = rng(seed * 31 + 7); this.t = 0; this.next = 1; this.units = new Map(); this.ev = []; this.zones = []; this.dead = []; this.over = null; this.first = 0;
    this.map = makeMap(map, players.length, seed, wild); this.fields = new Map(); this.phase = 0; this.fusion = 0; this.core = { by: -1, n: 0, score: {} }; this.meteor = 12;
    const n = players.length; this.cap = n <= 4 ? 120 : n <= 8 ? 85 : n <= 12 ? 65 : n <= 16 ? 52 : 44;
    this.b = players.map((p, i) => ({ i, pid: p.id, name: p.name, race: p.race, col: p.col, team: p.team ?? i, bot: !!p.bot, x: this.map.bases[i].x, y: this.map.bases[i].y, hp: BASE_HP, max: BASE_HP, alive: true, kills: 0, score: 0, tier: 0,
      spawn: i * 0.07, cd: 0, tg: 0, power: 0.25, hit: -99, inside: [], stream: -1, ax: 0, ay: 0, hide: 0, over: 0, haz: 0, log: [], think: 3 + this.R() * 4, atk: 0, downAt: 0, to: null, hero: 0, hcd: 0, hab: 0.4, c: {}, offer: [], owed: 1, ct: 2 + this.R() * 4, pat: -1, by: -1, bet: -1, gr: p.gr ?? -1, re: 0, hv: p.hv || 0, hlv: 0, hxp: 0, aid: -1, aidT: 0, hc: 0, look: p.look, crown: p.crown ? 1 : 0, st: newStats() }));
    this.boss = { boss: 1, st: 'sleep', kind: seed % BOSSES.length, x: this.map.w / 2, y: this.map.h / 2, hp: 0, max: 1, by: -1, t: BOSS_FIRST, cd: 0, rock: 5, alive: false, hide: 0 }; this.b.forEach((b) => this.deal(b)); this.b[-1] = nobody(); this.count(); this.camps = this.map.camps.map(([x, y, lv]) => ({ x, y, lv, ids: [], t: 0 })); this.campAt = 0;
    for (const b of this.b) { for (let k = 0; k < 5; k++) this.add(b.i, b.race * LEVELS, b.x + Math.cos(k * 1.26) * 5, b.y + Math.sin(k * 1.26) * 5); if (RACES[b.race].kind === 'garrison') this.load(b.i); }
  }
  save() { const { cfg, t, next, ev, zones, dead, over, phase, fusion, core, meteor, cap, b, first, boss, camps } = this; return JSON.stringify({ cfg, t, next, zones, dead, over, phase, fusion, core, meteor, cap, b, first, boss, camps, campAt: 0, units: [...this.units.values()] }); }
  static load(txt) { const o = JSON.parse(txt), s = Object.create(Sim.prototype); Object.assign(s, o, { ev: [], fields: new Map(), units: new Map(o.units.map((u) => [u.i, u])), R: rng((o.t * 1000) | 0) }); s.map = makeMap(o.cfg.map, o.b.length, o.cfg.seed, o.cfg.wild); s.b[-1] = nobody(); s.count(); return s; }

  ally(a, b) { return this.b[a].team === this.b[b].team; }
  rally(b) { const dx = this.map.w / 2 - b.x, dy = this.map.h / 2 - b.y, d = Math.hypot(dx, dy) || 1; return [b.x + dx / d * 6, b.y + dy / d * 6]; }
  add(o, k, x, y, extra) {
    let i = this.next; while (this.units.has(i)) i = i % 60000 + 1; this.next = i % 60000 + 1; const s = STATS[k];
    const mul = TUNE[s.id] || 1, u = { i, o, k, f: -1, x, y, a: 0, hp: s.hp * mul, mh: s.hp * mul, cd: this.R() * 0.5, tg: 0, scan: this.R() * 0.4, m: 0, gx: 0, gy: 0, gb: -1, slow: 0, stun: 0, buff: 0, arm: 0, burn: 0, bo: -1, inf: 0, io: -1, leap: 0, life: 0, atk: 0, ...extra };
    this.units.set(i, u); return u;
  }
  count() { this.crew = {}; for (const b of this.b) this.crew[b.team] = (this.crew[b.team] || 0) + 1; } // a whole team on one bunker does less each, or small teams would be over in no time
  mates(o) { return this.b.filter((q) => q.i !== o && q.alive && this.ally(o, q.i)); } // living team mates
  share(b) { const lost = this.b.filter((q) => !q.alive && this.ally(b.i, q.i)).length; return lost ? 0.8 * lost / (this.mates(b.i).length + 1) : 0; } // what fallen team mates leave behind, split between the ones still standing
  room(b) { return Math.round(this.cap * (1 + 0.06 * b.tier) * (b.c.horde ? 1.2 : 1) * (1 + this.share(b))); } // each level also makes the army bigger, so there is space for the new units
  pop(o) { let n = 0; for (const u of this.units.values()) if (u.o === o && !u.life && !STATS[u.k].hero) n += STATS[u.k].w; for (const g of this.b[o].inside) n += STATS[g.k].w; return n; }
  mine(o) { const a = []; for (const u of this.units.values()) if (u.o === o) a.push(u); return a; }

  // ---------- orders ----------
  // Orders are attack moves: units stop to fight whatever they meet, then carry on. With run, they keep going and only shoot in passing.
  order(o, ids, x, y, gb = -1, run = false) { const n = ids ? new Set(ids) : null; let c = 0; const all = this.mine(o).filter((u) => !n || n.has(u.i)), side = Math.ceil(Math.sqrt(all.length));
    x = Math.max(1, Math.min(this.map.w - 1, x)); y = Math.max(1, Math.min(this.map.h - 1, y));
    for (const u of all) { u.hx = undefined; u.m = gb >= 0 ? 2 : 1; u.run = run ? 1 : 0; u.near = 0; u.gb = gb; u.gx = x; u.gy = y; u.ox = gb >= 0 ? 0 : (c % side - (side - 1) / 2) * 1.3; u.oy = gb >= 0 ? 0 : (Math.floor(c / side) - (side - 1) / 2) * 1.3; u.tg = 0; this.route(u); c++; } return c; }
  route(u) { // Portal Station: a unit goes through a gate when that is clearly shorter, or when you tapped the gate itself
    u.via = -1; const G = this.map.gates; if (!G.length || !u.m) return; const q = u.m === 2 && this.b[u.gb], X = q ? q.x : u.gx, Y = q ? q.y : u.gy, on = q ? -1 : G.findIndex((g) => Math.hypot(g[0] - X, g[1] - Y) < GATE_R + 1.5); if (on >= 0) { const e = G[mate(on, this.t)]; u.via = on; u.gx = e[0] + Math.sign(this.map.w / 2 - e[0]) * 5; u.gy = e[1] + Math.sign(this.map.h / 2 - e[1]) * 4; return; }
    let best = Math.hypot(X - u.x, Y - u.y) * 0.7 - 10; G.forEach((g, i) => { const e = G[mate(i, this.t)], d = Math.hypot(g[0] - u.x, g[1] - u.y) + Math.hypot(e[0] - X, e[1] - Y); if (d < best) { best = d; u.via = i; } }); }
  mass(o, target, stream) { const b = this.b[target], me = this.b[o]; if (!b || !b.alive || !me.alive) return; me.stream = stream && target !== o ? target : -1;
    if (this.ally(o, target)) { const [x, y] = this.rally(b); return this.order(o, null, x, y); } return this.order(o, null, b.x, b.y, target); }
  massAt(o, x, y, stream) { const b = this.b[o]; if (!b.alive) return; b.stream = stream ? -2 : -1; b.sx = x; b.sy = y; return this.order(o, null, x, y); }
  help(o, every = 15) { // the panic button: every computer team mate who can spare the troops comes running
    const b = this.b[o]; if (!b.alive || this.t < b.hc || !this.b.some((q) => q !== b && q.alive && this.ally(o, q.i))) return false; b.hc = this.t + every; this.ev.push(['help', o]); const [x, y] = this.rally(b);
    for (const q of this.b) if (q !== b && q.alive && q.bot && this.ally(o, q.i) && (this.t - q.hit > 5 || this.foes(q.i, q.x, q.y, 16).length < 6)) { q.aid = o; q.aidT = this.t + 30; q.atk = 0; this.massAt(q.i, x, y, true); } return true; }
  load(o) { const b = this.b[o]; if (RACES[b.race].kind !== 'garrison' || !b.alive) return; const near = this.mine(o).filter((u) => !u.life && !STATS[u.k].hero && Math.hypot(u.x - b.x, u.y - b.y) < 14).sort((p, q) => (STATS[q.k].role === 'R') - (STATS[p.k].role === 'R'));
    for (const u of near) { if (b.inside.length >= GARRISON) break; b.inside.push({ k: u.k, f: u.f, hp: u.hp / u.mh, cd: 0 }); this.units.delete(u.i); } }
  unload(o) { const b = this.b[o]; b.inside.forEach((g, i) => { const u = this.add(o, g.k, b.x + Math.cos(i) * 4.5, b.y + Math.sin(i) * 4.5); u.f = g.f; u.hp = u.mh * g.hp; if (RACES[b.race].id === 'howl') u.buff = 5; }); b.inside = []; }
  mend(b, n) { if (!this.sudden) b.hp = Math.min(b.max, b.hp + n); }
  // A knocked out player haunts the match: a meteor, or a blessing for the troops they are fond of.
  friend(o, q) { const b = this.b[o]; return this.ally(o, q) || (b.pat >= 0 && this.ally(b.pat, q)); }
  hazard(o, x, y, bless) { const b = this.b[o]; if (b.alive || b.haz > 0) return false; const p = b.pat >= 0 && this.b[b.pat].alive;
    if (bless) { const some = p || this.b.some((q) => q.alive && this.ally(o, q.i)); let n = 0; this.around(x, y, 7, (u) => { if (Math.hypot(u.x - x, u.y - y) < 7 && (some ? this.friend(o, u.o) : b.by < 0 || !this.ally(b.by, u.o))) { n++; u.hp = Math.min(u.mh, u.hp + u.mh * 0.5); u.buff = Math.max(u.buff, 7); u.arm = Math.max(u.arm, 5); } }); if (!n) return false; b.st.saved += n; b.haz = 13; this.ev.push(['bless', x, y, 7, o]); return true; }
    b.haz = 13; this.zones.push({ k: 'haz', x, y, r: 4.5, t: 1.3, o }); this.ev.push(['aim', x, y, 4.5, 1.3]); return true; }
  bet(o, i) { const b = this.b[o], q = this.b[i]; if (!b || b.alive || b.bet >= 0 || !q || !q.alive) return false; b.bet = i; this.ev.push(['bet', o, i]); return true; }
  // Three upgrade cards at the start and at every level. You keep what you pick for the whole match.
  deal(b) { if (b.offer.length || !b.owed) return; const l = CARDS.map((_, i) => i).filter((i) => !b.c[CARDS[i].id]); while (b.offer.length < 3 && l.length) b.offer.push(l.splice((this.R() * l.length) | 0, 1)[0]); }
  card(o, i) { const b = this.b[o]; if (!b.alive || !b.offer.includes(i)) return false; const id = CARDS[i].id; b.c[id] = 1; b.owed--; b.offer = []; b.ct = this.t + 2 + this.R() * 4; if (id === 'star') { const h = this.units.get(b.hero); if (h) { h.mh *= 1.6; h.hp *= 1.6; h.pw = (h.pw || 1) * 1.3; } } if (id === 'norest') b.hcd *= 0.5; this.ev.push(['card', o, i]); this.deal(b); return true; }

  // ---------- powers ----------
  power(o, x, y) {
    const b = this.b[o]; if (!b.alive || b.power < 1) return false; const id = RACES[b.race].power[0], big = RACES[b.race].kind === 'power', near = (r) => this.foes(o, b.x, b.y, r), hurt = (l, d) => l.forEach((u) => this.hit(u, d, o, 0));
    const own = (r) => this.mine(o).filter((u) => Math.hypot(u.x - b.x, u.y - b.y) < r), lvl = 1 + b.tier * 0.36;
    if (id === 'move') { const c = this.cell(x, y); if (x === undefined || blocks(this.map.g[c], this.t) || this.map.g[c] === T.RAIL || this.b.some((q) => q !== b && q.alive && Math.hypot(q.x - x, q.y - y) < 13)) return false; b.to = [Math.max(6, Math.min(this.map.w - 6, x)), Math.max(6, Math.min(this.map.h - 6, y))]; }
    else if (id === 'cannon') { if (x === undefined) return false; const l = own(15).slice(0, 10); if (!l.length) return false; l.forEach((u, i) => { const a = i * 2.4, r = Math.sqrt(i) * 1.1; const p = this.free(x + Math.cos(a) * r, y + Math.sin(a) * r, STATS[u.k].fly); this.ev.push(['fling', u.x, u.y, p[0], p[1], b.col]); u.x = p[0]; u.y = p[1]; u.m = 1; u.gx = p[0]; u.gy = p[1]; u.ox = u.oy = 0; u.gb = -1; }); this.foes(o, x, y, 5).forEach((u) => this.hit(u, 60 * lvl, o, 0)); }
    else if (id === 'nuke') hurt(near(17), 230 * lvl);
    else if (id === 'raise') { let n = 0; for (const d of this.dead) if (n < 9 && Math.hypot(d.x - b.x, d.y - b.y) < 24) { n++; this.add(o, b.race * LEVELS + Math.min(1, b.tier), d.x, d.y, { life: 40 }); } for (; n < 5; n++) this.add(o, b.race * LEVELS, b.x + Math.cos(n) * 5, b.y + Math.sin(n) * 5, { life: 40 }); this.dead = []; }
    else if (id === 'breath') near(14).forEach((u) => { this.hit(u, 55 * lvl, o, 0); u.burn = 4; u.bo = o; });
    else if (id === 'swarm' || id === 'eggs') { const n = id === 'swarm' ? 8 : 10; for (let i = 0; i < n; i++) this.add(o, b.race * LEVELS, b.x + Math.cos(i) * 4.5, b.y + Math.sin(i) * 4.5, { life: 25, buff: 6 }); }
    else if (id === 'bless') { for (const u of this.mine(o)) { u.hp = u.mh; u.arm = 7; } }
    else if (id === 'scrap') { this.mend(b, b.max * 0.12); own(16).forEach((u) => { u.arm = 10; }); }
    else if (id === 'volley') hurt(near(15), 95 * lvl);
    else if (id === 'tide') near(15).forEach((u) => { this.shove(u, b.x, b.y, 9); u.slow = 6; this.hit(u, 30 * lvl, o, 0); });
    else if (id === 'storm') hurt(near(17).slice(0, 12), 130 * lvl);
    else if (id === 'prism') b.over = 9;
    else if (id === 'magnet') near(17).forEach((u) => { this.shove(u, b.x, b.y, -Math.max(0, Math.hypot(u.x - b.x, u.y - b.y) - 4)); u.stun = 1.5; this.hit(u, 35 * lvl, o, 0); });
    else if (id === 'freeze') near(15).forEach((u) => { u.stun = 4; u.cold = 4; this.hit(u, 20 * lvl, o, 0); });
    else if (id === 'drop') near(14).forEach((u) => { this.shove(u, b.x, b.y, 7); u.stun = 1.8; this.hit(u, 55 * lvl, o, 0); });
    else if (id === 'inferno') this.zones.push({ k: 'fire', x: b.x, y: b.y, r: 13, t: 6, o, d: 22 * lvl });
    else if (id === 'hole') this.zones.push({ k: 'hole', x: b.x, y: b.y, r: 17, t: 5, o, d: 42 * lvl });
    else if (id === 'hack') { near(18).filter((u) => !STATS[u.k].hero).slice(0, 7).forEach((u) => { u.o = o; u.m = 0; u.tg = 0; u.life = u.life || 0; u.hp = Math.max(u.hp, u.mh * 0.6); this.ev.push(['hack', u.x, u.y]); }); }
    else if (id === 'bloom') near(17).forEach((u) => { u.inf = 9; u.io = o; this.hit(u, 40 * lvl, o, 0); });
    else if (id === 'decoy') { b.hide = 10; for (let i = 0; i < 9; i++) this.add(o, b.race * LEVELS + b.tier, b.x + Math.cos(i * 0.7) * 5, b.y + Math.sin(i * 0.7) * 5, { life: 16, ill: 1 }); }
    else if (id === 'rewind') { const old = b.log[0] || b.hp; this.mend(b, Math.min(b.max * 0.16, Math.max(old - b.hp, b.max * 0.07))); own(22).forEach((u) => { u.hp = u.mh; }); }
    else if (id === 'rage') { for (const u of this.mine(o)) u.buff = 11; }
    else if (id === 'feast') { const l = near(14); hurt(l, 60 * lvl); this.mend(b, Math.min(12, l.length) * 40); }
    else if (id === 'howl') { for (const u of this.mine(o)) u.buff = 8; }
    b.power = 0; b.st.cast++; this.ev.push(['pow', b.i, x ?? b.x, y ?? b.y, big ? 1 : 0, id]); return true;
  }
  heroPower(o, again, as) { // every hero's special ability works around where they stand
    const b = this.b[o], h = this.units.get(b.hero); if (!h || (!again && b.hab < 1)) return false; let id = as || STATS[h.k].ability[0]; if (id === 'dice') { const l = ['star', 'quake', 'copy', 'overclock', 'timestop', 'encore', 'skyfire', 'raise4', 'missiles', 'moonlight', 'mirror', 'lullaby', 'snap', 'arrows']; for (let i = 0; i < 6; i++) if (this.heroPower(o, 2, l[(this.R() * l.length) | 0])) break; } const L = 1 + b.hlv * 0.3, near = (r) => this.foes(o, h.x, h.y, r), own = (r) => { const l = []; this.around(h.x, h.y, r, (u) => { if (this.ally(o, u.o) && Math.hypot(u.x - h.x, u.y - h.y) < r) l.push(u); }); return l; }, plain = (l) => l.filter((u) => !STATS[u.k].hero), zone = (k, r, t, d) => this.zones.push({ k, x: h.x, y: h.y, r, t, o, d: d * L }), call = (n, k, x) => { for (let i = 0; i < n; i++) this.add(o, k, h.x + Math.cos(i * 1.3) * 2.4, h.y + Math.sin(i * 1.3) * 2.4, x); };
    if (id === 'dirty') zone('fire', 7, 7, 17); else if (id === 'raise4') { own(9).forEach((u) => { u.hp = Math.min(u.mh, u.hp + u.mh * 0.4); }); call(5, b.race * LEVELS + Math.min(b.tier, 2), { life: 30 }); } else if (id === 'skyfire') near(9).forEach((u) => { this.hit(u, 75 * L, o, 0); u.burn = 4; u.bo = o; }); else if (id === 'dome') own(11).forEach((u) => { u.arm = 7; });
    else if (id === 'revive') call(6, b.race * LEVELS + b.tier, { life: 45 }); else if (id === 'scraprain') near(12).slice(0, 6).forEach((u) => { this.hit(u, 130 * L, o, 0); u.stun = 1; }); else if (id === 'cuts') near(10).slice(0, 10).forEach((u) => this.hit(u, 88 * L, o, 0)); else if (id === 'sandstorm') { near(11).forEach((u) => { u.slow = 6; this.hit(u, 30 * L, o, 0); }); zone('fire', 8, 3, 9); }
    else if (id === 'encore') own(11).forEach((u) => { u.buff = 9; }); else if (id === 'whirl') zone('hole', 10, 4, 20); else if (id === 'reaction') near(13).slice(0, 14).forEach((u, i) => this.hit(u, 85 * L * 0.94 ** i, o, 0)); else if (id === 'mirror') for (let i = 0; i < 2; i++) { const c = this.add(o, h.k, h.x + (i ? 2 : -2), h.y + 1, { life: 14, ill: 1, pw: (h.pw || 1) * 1.6 }); c.mh = c.hp = h.mh * 0.8; }
    else if (id === 'devour') { const l = plain(near(8)).slice(0, 3); l.forEach((u) => { h.hp = Math.min(h.mh, h.hp + u.hp * 0.5); this.hit(u, u.hp * 4 + 999, o, 0); }); if (!l.length) return false; } else if (id === 'snap') near(8).forEach((u) => { u.stun = 3.2; u.cold = 3.2; this.hit(u, 25 * L, o, 0); }); else if (id === 'wall') near(9).forEach((u) => { this.shove(u, h.x, h.y, 7); u.stun = 1.6; this.hit(u, 45 * L, o, 0); });
    else if (id === 'immolate') { h.halo = 9; h.haloD = 20 * L; h.haloR = 0; h.haloS = h.haloL = 0; } else if (id === 'banish') near(10).slice(0, 5).forEach((u) => { u.stun = 5; this.hit(u, 45 * L, o, 0); }); else if (id === 'takeover') { const l = plain(near(10)).slice(0, 3); if (!l.length) return false; l.forEach((u) => { u.o = o; u.m = 0; u.tg = 0; u.hp = Math.max(u.hp, u.mh * 0.7); this.ev.push(['hack', u.x, u.y]); }); } else if (id === 'overgrow') { zone('acid', 9, 8, 13); this.zones.at(-1).heal = 0.05; }
    else if (id === 'vanish') own(9).forEach((u, i) => { if (u.o !== o) return; const p = this.free(b.x + Math.cos(i * 2.4) * (4.5 + i * 0.12), b.y + Math.sin(i * 2.4) * (4.5 + i * 0.12), STATS[u.k].fly); u.x = p[0]; u.y = p[1]; u.m = 0; u.tg = 0; u.hp = Math.min(u.mh, u.hp + u.mh * 0.5); }); else if (id === 'second') own(11).forEach((u) => { u.hp = u.mh; u.stun = u.slow = u.burn = u.inf = 0; }); else if (id === 'frenzy') { h.fr = 9; h.buff = 9; h.hp = Math.min(h.mh, h.hp + h.mh * 0.3); }
    else if (id === 'bloodmoon') { const l = near(9); l.forEach((u) => this.hit(u, 55 * L, o, 0)); own(9).forEach((u) => { u.hp = Math.min(u.mh, u.hp + u.mh * Math.min(0.6, 0.1 * l.length)); }); } else if (id === 'pack') { call(6, b.race * LEVELS + Math.min(b.tier, 1), { life: 26, buff: 8 }); } else if (id === 'nova') { near(8).forEach((u) => this.hit(u, 40 * L, o, 0)); zone('acid', 8, 6, 14); }
    if (NEW.has(id) && !this.heroMore(id, o, b, h, L, near, own, plain, call)) return false;
    if (!again) { b.hab = 0; b.st.cast++; if (b.c.encore) b.enc = 1.4; } this.ev.push(['hpow', o, h.x, h.y, id]); return true;
  }
  // ---------- the second and third heroes ----------
  give(u, k, t) { u[k] = Math.max(u[k] || 0, t); u.xt = 1; } // a passing effect, counted down in unit()
  crowd(o, x, y, r, w, n) { // the middle of the n thickest crowds of enemies in reach
    const l = this.foes(o, x, y, r), out = []; while (out.length < n && l.length) { let best = null, m = 0; for (let i = 0; i < l.length; i += Math.ceil(l.length / 24)) { const u = l[i]; let c = 0; for (const q of l) if (Math.hypot(q.x - u.x, q.y - u.y) < w) c++; if (c > m) { m = c; best = u; } } out.push(best); for (let i = l.length - 1; i >= 0; i--) if (Math.hypot(l[i].x - best.x, l[i].y - best.y) < w) l.splice(i, 1); } return out; }
  heroMore(id, o, b, h, L, near, own, plain, call) { // false if there was nothing to use it on
    const tough = (l) => l.sort((p, q) => q.hp - p.hp), zone = (k, x, y, r, t, d, more) => { this.zones.push({ k, x, y, r, t, o, d: d * L, ...more }); this.ev.push(['zone', x, y, r, t, b.race, k === 'mine' ? 1 : 0]); }, bases = () => this.b.filter((q) => q.alive && !this.ally(o, q.i)).sort((p, q) => Math.hypot(p.x - h.x, p.y - h.y) - Math.hypot(q.x - h.x, q.y - h.y)), put = (u, x, y) => { const p = this.free(x, y, STATS[u.k].fly); u.x = p[0]; u.y = p[1]; u.wt = 0; u.tg = 0; }; let l;
    switch (id) {
      case 'halve': l = tough(near(12)).slice(0, 8); l.forEach((u) => this.hit(u, u.hp * (STATS[u.k].hero ? 0.2 : 0.5), o, 0)); return l.length;
      case 'firetrail': { l = this.crowd(o, h.x, h.y, 22, 5, 1); if (!l.length) return false; const x = h.x, y = h.y, d = Math.hypot(l[0].x - x, l[0].y - y) || 1, D = d + 5; for (let i = 0; i <= 4; i++) zone('fire', x + (l[0].x - x) / d * D * i / 4, y + (l[0].y - y) / d * D * i / 4, 3.6, 5, 17); put(h, x + (l[0].x - x) / d * D, y + (l[0].y - y) / d * D); this.ev.push(['fling', x, y, h.x, h.y, b.col]); return true; }
      case 'bury': l = plain(near(10)).slice(0, 7); l.forEach((u) => { u.stun = 4.5; this.give(u, 'rt', 4.5); this.hit(u, 40 * L, o, 0); }); return l.length;
      case 'wail': l = near(12); l.forEach((u) => { if (STATS[u.k].hero) return; this.give(u, 'fe', 2.5); u.fx = u.x + (u.x - h.x) * 9; u.fy = u.y + (u.y - h.y) * 9; }); return l.length;
      case 'brood': call(3, b.race * LEVELS + Math.min(LEVELS - 1, b.tier + 2), { life: 34 }); return true;
      case 'quake': l = near(12).filter((u) => !STATS[u.k].fly); l.forEach((u) => { u.stun = Math.max(u.stun, 1.9); this.hit(u, 62 * L, o, 0); }); this.ev.push(['slam', h.x, h.y, 12]); return l.length;
      case 'overclock': own(12).forEach((u) => this.give(u, 'oc', 7)); return true;
      case 'missiles': l = near(19).slice(0, 12); l.forEach((u) => this.hit(u, (STATS[u.k].fly ? 130 : 70) * L, o, 0)); return l.length;
      case 'judge': l = tough(near(14)); if (!l.length) return false; this.ev.push(['smite', l[0].x, l[0].y, b.race]); this.hit(l[0], 620 * L, o, 0); return true;
      case 'sanctum': own(10).forEach((u) => this.give(u, 'und', 5)); return true;
      case 'turret': { const u = this.add(o, b.race * LEVELS + Math.max(1, b.tier), h.x, h.y + 2, { life: 26, root: 1, pw: 3.5 }); u.hp = u.mh = u.mh * 5; return true; }
      case 'yoink': l = plain(near(19)).slice(-10); l.forEach((u, i) => { this.ev.push(['fling', u.x, u.y, h.x, h.y, b.col]); put(u, h.x + Math.cos(i) * 2.6, h.y + Math.sin(i) * 2.6); u.stun = 1.4; this.hit(u, 30 * L, o, 0); }); return l.length;
      case 'arrows': l = this.crowd(o, h.x, h.y, 24, 5, 3); l.forEach((u) => zone('burst', u.x, u.y, 5, 0.9, 85)); return l.length;
      case 'duel': { l = near(18); const u = l.find((q) => STATS[q.k].hero) || tough(l)[0]; if (!u) return false; this.ev.push(['fling', u.x, u.y, h.x, h.y, b.col]); put(u, h.x + 2, h.y); u.stun = 3; this.hit(u, 260 * L, o, 0); return true; }
      case 'gallop': this.mine(o).forEach((u) => this.give(u, 'ha', 9)); return true;
      case 'mines': for (let i = 0; i < 8; i++) { const p = this.free(h.x + Math.cos(i * 0.785) * (i % 2 ? 7 : 4), h.y + Math.sin(i * 0.785) * (i % 2 ? 7 : 4)); zone('mine', p[0], p[1], 2, 28, 120, { arm: this.t + 0.8 }); } return true;
      case 'shrink': l = plain(near(11)).filter((u) => STATS[u.k].tier > 0).sort((p, q) => STATS[q.k].tier - STATS[p.k].tier).slice(0, 6); l.forEach((u) => { const f = u.hp / u.mh; u.k = STATS[u.k].race * LEVELS; u.f = -1; u.mh = STATS[u.k].hp * (TUNE[STATS[u.k].id] || 1); u.hp = u.mh * f; this.ev.push(['poof', u.x, u.y, b.race]); }); return l.length;
      case 'toss': l = plain(near(8)).slice(0, 8); l.forEach((u) => { const a = Math.atan2(u.y - h.y, u.x - h.x), x = u.x, y = u.y; put(u, x + Math.cos(a) * 24, y + Math.sin(a) * 24); this.ev.push(['fling', x, y, u.x, u.y, b.col]); u.stun = 1.5; this.hit(u, 75 * L, o, 0); }); return l.length;
      case 'lure': l = plain(near(15)); l.forEach((u) => { this.give(u, 'fe', 3.8); u.fx = h.x; u.fy = h.y; }); return l.length;
      case 'tsunami': { const q = bases()[0]; if (!q) return false; const d = Math.hypot(q.x - h.x, q.y - h.y) || 1; zone('wave', h.x, h.y, 7, 4.5, 26, { vx: (q.x - h.x) / d * 9, vy: (q.y - h.y) / d * 9 }); return true; }
      case 'tesla': for (let i = 0; i < 3; i++) { const p = this.free(h.x + Math.cos(i * 2.09) * 5, h.y + Math.sin(i * 2.09) * 5); zone('coil', p[0], p[1], 1.6, 11, 30, { cd: 0.3 }); } return true;
      case 'blink': l = near(15).slice(0, 9); l.forEach((u, i) => { this.ev.push(['arc', i ? l[i - 1].x : h.x, i ? l[i - 1].y : h.y, u.x, u.y, b.race]); this.hit(u, 82 * L, o, 0); u.stun = Math.max(u.stun, 0.4); }); if (l.length) put(h, l.at(-1).x + 1, l.at(-1).y); return l.length;
      case 'reflect': own(11).forEach((u) => this.give(u, 'rf', 8)); return true;
      case 'shatter': l = near(10); l.forEach((u) => { this.hit(u, 92 * L, o, 0); u.slow = 3; }); if (!l.length) return false; h.hp = Math.max(h.mh * 0.05, h.hp - h.mh * 0.22); return true;
      case 'corrode': l = near(12); l.forEach((u) => this.give(u, 'vu', 9)); return l.length;
      case 'scavenge': { l = this.dead.filter((d) => Math.hypot(d.x - h.x, d.y - h.y) < 22).slice(0, 20); if (!l.length) return false; this.dead = this.dead.filter((d) => !l.includes(d)); this.mend(b, l.length * 170 * L); h.hp = Math.min(h.mh, h.hp + h.mh * 0.04 * l.length); return true; }
      case 'iceblock': l = near(13); this.give(h, 'inv', 6); h.cold = 6; l.forEach((u) => { u.tg = h.i; u.scan = 5; }); return l.length;
      case 'blizzard': h.halo = 9; h.haloD = 13 * L; h.haloR = 9; h.haloS = 1; return true;
      case 'lullaby': l = plain(near(11)).slice(0, 10); l.forEach((u) => { this.give(u, 'zz', 5); u.stun = 5; }); return l.length;
      case 'sendback': l = plain(near(10)).slice(0, 7); l.forEach((u) => { const q = this.b[u.o]; this.ev.push(['tp', u.x, u.y, q.x, q.y]); put(u, q.x + Math.cos(u.i) * 6, q.y + Math.sin(u.i) * 6); u.m = 0; }); return l.length;
      case 'star': l = this.crowd(o, h.x, h.y, 24, 7, 1); if (!l.length) return false; this.zones.push({ k: 'burst', x: l[0].x, y: l[0].y, r: 7.5, t: 1.6, o, d: 190 * L }); this.ev.push(['met', l[0].x, l[0].y, 7.5, 1.6]); return true;
      case 'phoenix': this.give(h, 'ph', 15); return true;
      case 'forget': { const S = new Set(near(18).map((u) => u.o)); for (const q of this.b) if (q.alive && !this.ally(o, q.i) && Math.hypot(q.x - h.x, q.y - h.y) < 24) S.add(q.i); if (!S.size) return false; for (const i of S) { this.b[i].power = 0; this.b[i].hab = 0; } b.power = Math.min(1, b.power + 0.35 * S.size); return true; }
      case 'doom': l = plain(near(13)).slice(0, 9); l.forEach((u) => { this.give(u, 'doom', 5); u.dby = o; u.dd = 75 * L; }); return l.length;
      case 'copy': l = plain(own(12)).filter((u) => u.o === o && !u.life).sort((p, q) => STATS[q.k].tier - STATS[p.k].tier).slice(0, 7); l.forEach((u) => { const q = this.add(o, u.k, u.x + 0.9, u.y + 0.4, { life: 26, m: u.m, gx: u.gx, gy: u.gy, gb: u.gb, ox: 1, oy: 1, via: -1 }); q.hp = u.hp; this.ev.push(['hack', q.x, q.y]); }); return l.length;
      case 'firewall': zone('ring', h.x, h.y, 9.5, 7, 24); return true;
      case 'dizzy': l = near(13); l.forEach((u) => this.give(u, 'bl', 8)); return l.length;
      case 'roots': l = near(12); l.forEach((u) => { this.give(u, 'rt', 5); u.burn = Math.max(u.burn, 4); u.bo = o; }); return l.length;
      case 'smoke': own(11).forEach((u) => this.give(u, 'iv', 6)); return true;
      case 'timestop': for (const u of this.units.values()) if (!this.ally(o, u.o)) u.stun = Math.max(u.stun, 2.2); return true;
      case 'forward': { const T0 = STATS[b.race * LEVELS + b.tier], n = Math.min(24, Math.round(12 / (0.75 * T0.w))); for (let i = 0; i < n; i++) { const u = this.add(o, T0.k, b.x + Math.cos(i * 0.6) * (5 + i * 0.12), b.y + Math.sin(i * 0.6) * (5 + i * 0.12)), q = b.stream >= 0 && this.b[b.stream]; if (q && q.alive) { u.m = 2; u.gb = q.i; } else if (b.stream === -2) { u.m = 1; u.gx = b.sx; u.gy = b.sy; } this.route(u); } return true; }
      case 'overdose': own(11).forEach((u) => this.give(u, 'od', 6)); return true;
      case 'stitch': l = plain(own(12)).filter((u) => u.o === o && !u.life).sort((p, q) => STATS[p.k].tier - STATS[q.k].tier).slice(0, 8); if (l.length < 3) return false; { const top = l.at(-1), g = this.add(o, top.k, h.x + 2, h.y + 2, { pw: l.length * 1.15, giant: 1, m: top.m, gx: top.gx, gy: top.gy, gb: top.gb, ox: 0, oy: 0, via: -1 }); g.mh = g.hp = l.reduce((a, u) => a + u.mh, 0) * 1.35; l.forEach((u) => { this.units.delete(u.i); this.ev.push(['poof', u.x, u.y, b.race]); this.ev.push(['gone', u.i]); }); this.ev.push(['giant', g.i]); } return true;
      case 'bats': this.give(h, 'inv', 6); this.give(h, 'ha', 6); h.halo = 6; h.haloD = 20 * L; h.haloR = 6; h.haloL = 1; h.haloS = 0; return true;
      case 'eclipse': l = bases().slice(0, 2); l.forEach((q) => { q.off = this.t + 10; this.ev.push(['zone', q.x, q.y, 8, 10, b.race, 0]); }); return l.length;
      case 'hunt': { l = near(26); if (!l.length) return false; const far = l.slice(-12); own(11).forEach((u, i) => { if (u.o !== o) return; const e = far[i % far.length]; this.ev.push(['fling', u.x, u.y, e.x, e.y, b.col]); put(u, e.x + Math.cos(i) * 1.5, e.y + Math.sin(i) * 1.5); this.hit(e, STATS[u.k].dmg * 2.2, o, 0); }); return true; }
      case 'moonlight': for (const u of this.mine(o)) u.hp = Math.min(u.mh, u.hp + u.mh * 0.45); this.mend(b, b.max * 0.03); return true;
      case 'web': zone('web', h.x, h.y, 9, 7, 5); return true;
      case 'burrow': { const q = bases()[0]; if (!q || Math.hypot(q.x - h.x, q.y - h.y) > 70) return false; const a = Math.atan2(h.y - q.y, h.x - q.x); this.ev.push(['slam', h.x, h.y, 6]); own(9).forEach((u, i) => { if (u.o !== o || STATS[u.k].fly) return; put(u, q.x + Math.cos(a) * 9 + Math.cos(i * 2.4) * (1 + i * 0.12), q.y + Math.sin(a) * 9 + Math.sin(i * 2.4) * (1 + i * 0.12)); u.m = 2; u.gb = q.i; u.via = -1; }); this.foes(o, h.x, h.y, 8).forEach((u) => { u.stun = Math.max(u.stun, 1.5); this.hit(u, 35 * L, o, 0); }); this.ev.push(['slam', h.x, h.y, 8]); return true; }
    } return false; }
  shove(u, x, y, d) { const a = Math.atan2(u.y - y, u.x - x), n = Math.ceil(Math.abs(d)); for (let i = 0; i < n; i++) this.step(u, Math.cos(a) * d / n, Math.sin(a) * d / n); }

  // ---------- grid ----------
  cell(x, y) { const m = this.map; return Math.max(0, Math.min(m.gh - 1, (y / CELL) | 0)) * m.gw + Math.max(0, Math.min(m.gw - 1, (x / CELL) | 0)); }
  free(x, y, fly) { x = Math.max(1, Math.min(this.map.w - 1, x)); y = Math.max(1, Math.min(this.map.h - 1, y)); if (fly || !blocks(this.map.g[this.cell(x, y)], this.t)) return [x, y];
    for (let r = 1; r < 24; r++) for (let a = 0; a < 6.28; a += 0.5) { const p = x + Math.cos(a) * r, q = y + Math.sin(a) * r; if (p > 1 && q > 1 && p < this.map.w - 1 && q < this.map.h - 1 && !blocks(this.map.g[this.cell(p, q)], this.t)) return [p, q]; } return [x, y]; }
  field(goal, lim = 1e9) { // distance from every cell to the goal, going round walls. With a limit it only looks that far, which is much cheaper
    const key = lim < 1e9 ? goal + 1e6 : goal; let f = this.fields.get(key); if (f) return f;
    const { gw, gh, g } = this.map; f = new Uint16Array(gw * gh).fill(65535); f[goal] = 0; const Q = [[goal]];
    for (let d = 0; d < Q.length && d <= lim; d++) { const L = Q[d]; if (!L) continue; for (const c of L) { if (f[c] !== d) continue; const x = c % gw, y = (c / gw) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= gw || b >= gh) continue; const k = b * gw + a; if (blocks(g[k], this.t)) continue;
        if (i && j && (blocks(g[y * gw + a], this.t) || blocks(g[b * gw + x], this.t))) continue;
        const nd = d + (i && j ? 7 : 5) + (g[k] === T.ACID || wet(g[k], this.t) ? 8 : g[k] === T.RAIL ? 2 : 0); if (nd < f[k]) { f[k] = nd; (Q[nd] = Q[nd] || []).push(k); } } } }
    if (this.fields.size > 160) this.fields.delete(this.fields.keys().next().value); this.fields.set(key, f); return f;
  }
  clear(x0, y0, x1, y1) { const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.9); for (let i = 1; i <= n; i++) { const c = this.map.g[this.cell(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)]; if (c === T.ACID || blocks(c, this.t) || wet(c, this.t)) return false; } return true; }
  step(u, dx, dy) { const m = this.map, fly = STATS[u.k].fly; let nx = Math.max(0.8, Math.min(m.w - 0.8, u.x + dx)), ny = Math.max(0.8, Math.min(m.h - 0.8, u.y + dy));
    if (!fly && !blocks(m.g[this.cell(u.x, u.y)], this.t)) { if (blocks(m.g[this.cell(nx, ny)], this.t)) { if (!blocks(m.g[this.cell(nx, u.y)], this.t)) ny = u.y; else if (!blocks(m.g[this.cell(u.x, ny)], this.t)) nx = u.x; else return; } } u.x = nx; u.y = ny; }
  heading(u, gx, gy, wide) { // unit vector towards the goal: straight there if nothing is in the way, otherwise to the furthest point of the way round that it can see
    const fly = STATS[u.k].fly, far = Math.hypot(gx - u.x, gy - u.y); if (!(this.t < u.wt && Math.abs(gx - u.wgx) < 0.8 && Math.abs(gy - u.wgy) < 0.8 && Math.hypot(u.wx - u.x, u.wy - u.y) > 0.7)) { u.wt = this.t + 0.35 + this.R() * 0.2; u.wgx = gx; u.wgy = gy; [u.wx, u.wy] = this.waypoint(u, gx, gy, far, fly, wide); }
    if (u.wx === null) return [0, 0]; const dx = u.wx - u.x, dy = u.wy - u.y, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d];
  }
  waypoint(u, gx, gy, far, fly, wide) {
    // An attacking army comes on a broad front: every unit keeps to its own side of the straight line and closes in at the end.
    const side = wide ? (u.i * 0.618034 % 1 - 0.5) * 2 * Math.max(0, Math.min(1, (far - 9) / 25)) : 0;
    const off = (x, y) => { const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy) || 1, k = side * Math.min(16, d * 0.4); return [Math.max(1.5, Math.min(this.map.w - 1.5, x - dy / d * k)), Math.max(1.5, Math.min(this.map.h - 1.5, y + dx / d * k))]; };
    if (side) { const p = off(gx, gy); if (fly || this.clear(u.x, u.y, p[0], p[1])) return p; } if (fly || this.clear(u.x, u.y, gx, gy)) return [gx, gy];
    const { gw, gh } = this.map, near = far < 18; if (!near && !this.fields.has(this.cell(...this.free(Math.floor(gx / 8) * 8 + 4, Math.floor(gy / 8) * 8 + 4))) && this.fb-- <= 0) { u.wt = this.t + 0.1; return [gx, gy]; } /* at most two new maps of the way in one step, the rest wait their turn */ const p = near ? this.free(gx, gy) : this.free(Math.floor(gx / 8) * 8 + 4, Math.floor(gy / 8) * 8 + 4); let c = this.cell(u.x, u.y), out = null, f = this.field(this.cell(p[0], p[1]), near ? 130 : undefined); if (near && f[c] === 65535) f = this.field(this.cell(p[0], p[1])); /* a far goal is rounded to a block so a whole army shares one map of the way */ if (f[c] === 65535 && !blocks(this.map.g[c], this.t)) return [null, null];
    for (let n = 0; n < 40; n++) { const x = c % gw, y = (c / gw) | 0; let best = f[c], to = -1;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= gw || b >= gh) continue; const v = f[b * gw + a]; if (v < best && !(i && j && (f[y * gw + a] === 65535 || f[b * gw + x] === 65535))) { best = v; to = b * gw + a; } }
      if (to < 0) break; c = to; const q = [(c % gw + 0.5) * CELL, (((c / gw) | 0) + 0.5) * CELL]; if (!out || this.clear(u.x, u.y, q[0], q[1])) out = q; else if (n > 3) break; }
    if (!out) return [gx, gy]; if (side) { const q = off(out[0], out[1]); if (this.clear(u.x, u.y, q[0], q[1]) && f[this.cell(q[0], q[1])] !== 65535) return q; } return out;
  }
  bucket() { const H = this.hash = new Map(); for (const u of this.units.values()) { const k = ((u.y / 4) | 0) * 512 + ((u.x / 4) | 0); const l = H.get(k); if (l) l.push(u); else H.set(k, [u]); } }
  around(x, y, r, fn) { const a = Math.max(0, ((x - r) / 4) | 0), b = ((x + r) / 4) | 0, c = Math.max(0, ((y - r) / 4) | 0), d = ((y + r) / 4) | 0; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const l = this.hash.get(j * 512 + i); if (l) for (const u of l) if (u.hp > 0) fn(u); } }
  foes(o, x, y, r) { const l = []; if (!this.hash) this.bucket(); this.around(x, y, r, (u) => { if (!this.ally(o, u.o)) { const d = Math.hypot(u.x - x, u.y - y); if (d < r) l.push([d, u]); } }); return l.sort((p, q) => p[0] - q[0]).map((p) => p[1]); }

  // ---------- damage ----------
  hit(u, d, by, from) { if (u.hp <= 0) return 0; const s = STATS[u.k]; if (from && s.trait === 'dodge' && this.R() < 0.25) return 0; if (s.trait === 'tough') d *= 0.75; if (u.arm > 0) d *= 0.5; const mb = this.b[u.o]; if (mb.c.tough) d *= 0.82; if (u.ill) d *= 2.5; if (u.xt) { if (u.vu > 0) d *= 1.5; if (u.inv > 0) d *= 0.12; if (u.zz > 0) { u.zz = 0; u.stun = 0; } if (u.und > 0) d = Math.min(d, u.hp - 1); } u.hp -= d; u.pain = this.t; if (u.hp <= 0) this.kill(u, by); return d; }
  hitBase(b, d, by) { if (!b.alive || b.hide > 0) return; if (b.c.walls) d *= 0.75; if (this.t < b.safe) d *= 0.35; d *= 1 - 0.3 * (b.lone || 0); if (this.b.length <= 6) d *= this.b.length <= 4 ? 0.8 : 0.9; /* few players: fewer enemies to share the blows, so tougher bunkers */ if (by >= 0) d /= 1 + 0.45 * Math.min(4, this.crew[this.b[by].team] - 1); d *= soft(this.t * (this.cfg.wild ? 0.75 : 1)) * (this.t > this.cfg.minutes * 60 ? 1.8 : 1); b.hp -= d; b.hit = this.t; if (by >= 0) this.b[by].st.base += d; if (b.hp <= 0) this.down(b, by); }
  kill(u, by) {
    const s = STATS[u.k]; if (u.ph > 0) { u.ph = 0; u.hp = u.mh; this.ev.push(['boom', u.x, u.y, 7, 1]); this.foes(u.o, u.x, u.y, 7).forEach((e) => this.hit(e, 110 * (1 + this.b[u.o].tier * 0.3), u.o, 0)); return; } u.hp = 0; this.units.delete(u.i); if (s.hero && !u.ill) { const b = this.b[u.o]; b.hero = 0; b.hcd = HERO_BACK + 1.5 * b.hlv; if (b.c.norest) b.hcd *= 0.5; if (by >= 0) this.b[by].st.heroes++; this.ev.push(['hdown', u.o, by ?? -1, u.x, u.y]); } this.ev.push(['die', u.i, u.o]); if (u.ill) return; this.dead.push({ x: u.x, y: u.y, t: this.t }); if (this.dead.length > 60) this.dead.shift();
    const own = this.b[u.o]; if (!u.life) own.st.lost++; if (own.c.boomers && !s.hero && s.trait !== 'boom') { this.ev.push(['boom', u.x, u.y, 2.2, 0]); for (const e of this.foes(u.o, u.x, u.y, 2.6)) this.hit(e, s.dmg * 1.6, u.o, 0); } if (own.c.shift && own.alive && !s.hero && !u.life && this.R() < 0.15) { const q = this.add(u.o, u.k, u.x, u.y, { life: 25, m: u.m, gx: u.gx, gy: u.gy, gb: u.gb, ox: u.ox, oy: u.oy, via: -1 }); q.hp = q.mh * 0.6; }
    if (s.trait === 'boom') { this.ev.push(['boom', u.x, u.y, 2.6 + s.w * 0.6, 0]); for (const e of this.foes(u.o, u.x, u.y, 2.6 + s.w * 0.6)) this.hit(e, s.dmg * 3, u.o, 0); }
    if (s.trait === 'split' && !u.life) for (let i = 0; i < Math.min(3, Math.ceil(s.w)); i++) this.add(u.o, s.race * LEVELS, u.x + i * 0.4, u.y, { life: 30, m: u.m, gx: u.gx, gy: u.gy, gb: u.gb, ox: 0, oy: 0 });
    if (u.inf > 0 && u.io >= 0 && this.b[u.io].alive) this.add(u.io, this.b[u.io].race * LEVELS, u.x, u.y, { life: 45 });
    for (const b of this.b) if (b.hero && !this.ally(b.i, u.o)) { const h = this.units.get(b.hero); if (h && Math.hypot(h.x - u.x, h.y - u.y) < 18) this.heroXp(b, h, (s.hero ? 14 : s.w * (u.life ? 0.4 : 1)) * (by >= 0 && this.ally(by, b.i) ? 1 : 0.5)); }
    if (u.xp && by >= 0) { this.b[by].st.farm = (this.b[by].st.farm || 0) + 1; this.credit(by, u.xp); } else if (by >= 0 && !this.ally(by, u.o)) this.credit(by, s.w * (u.life ? 0.4 : 1) * (1 + 0.12 * Math.max(0, s.tier - this.b[by].tier)) * (u.o === this.king ? 1.5 : 1));
  }
  credit(o, n) { const b = this.b[o]; if (!b.alive) { const l = this.mates(o); for (const q of l) this.credit(q.i, n / l.length); return; } b.kills += n * (b.c.trophy ? 1.15 : 1); while (b.tier < LEVELS - 1 && b.kills >= EVOLVE[b.tier + 1]) { b.tier++; b['t' + b.tier] = this.t; b.owed++; this.deal(b); this.ev.push(['evo', o, b.tier]);
    } } // everyone already on the field stays as they are; new units arrive at the new level
  // A team can bring each fallen bunker back once: hold the ruins for 20 seconds with no enemy near them.
  ruins(b, dt) {
    let us = 0, them = 0; this.around(b.x, b.y, 8, (u) => { if (u.o >= 0 && !u.ill && Math.hypot(u.x - b.x, u.y - b.y) < 8) this.ally(b.i, u.o) ? us++ : them++; });
    if (us && !them) { b.re = Math.min(1, b.re + dt / 20); if (b.re >= 1) this.rebuild(b); } else if (!us) b.re = Math.max(0, b.re - dt / 40); }
  rebuild(b) { Object.assign(b, { alive: true, hp: b.max * 0.5, re: -1, haz: 0, pat: -1, by: -1, bet: -1, power: 0.25, stream: -1, atk: 0, spawn: 0, hit: -99, aid: -1, think: 1 }); b.log = []; this.ev.push(['rebuilt', b.i]); for (let i = 0; i < 6; i++) this.add(b.i, b.race * LEVELS + b.tier, b.x + Math.cos(i) * 5, b.y + Math.sin(i) * 5); this.deal(b); }
  heroUp(b, dt, at) { // brings the hero back after a while, beside the bunker, or beside a team mate's once yours is gone
    if (b.hero && !this.units.has(b.hero)) b.hero = 0; const had = b.hab; b.hab = Math.min(1, b.hab + dt / HERO_EVERY); if (had < 1 && b.hab >= 1 && b.hero) this.ev.push(['hready', b.i]);
    if (!b.hero) { b.hcd -= dt * (b.alive ? 1 : 0.7); if (b.hcd <= 0) { const [x, y] = this.rally(at), g = grow(b), k = heroType(b.race, b.hv), s = STATS[k], u = this.add(b.i, k, at.x + (x - at.x) * 0.7, at.y + (y - at.y) * 0.7, { pw: g[1], fr: 0 }); u.mh = u.hp = s.hp * g[0] * (b.c.star ? 1.6 : 1); if (b.c.star) u.pw *= 1.3; if (b.c.guard) for (let i = 0; i < 4; i++) this.add(b.i, b.race * LEVELS + b.tier, u.x + Math.cos(i * 1.57) * 2, u.y + Math.sin(i * 1.57) * 2, { life: 70 }); b.hero = u.i; b.hcd = 0; this.ev.push(['hup', b.i, u.x, u.y]); } } }
  heroXp(b, h, n) { b.hxp += n; while (b.hlv < HEVO.length - 1 && b.hxp >= HEVO[b.hlv + 1]) { b.hlv++; const s = STATS[h.k], q = h.hp / h.mh, g = grow(b); h.mh = s.hp * g[0] * (b.c.star ? 1.6 : 1); h.hp = h.mh * Math.min(1, q + 0.35); h.pw = g[1] * (b.c.star ? 1.3 : 1); this.ev.push(['hlv', b.i, b.hlv, h.x, h.y]); } }
  down(b, by) { b.alive = false; b.hp = 0; b.downAt = this.t; if (this.mates(b.i).length) b.inside.forEach((g, i) => { const u = this.add(b.i, g.k, b.x + Math.cos(i) * 5, b.y + Math.sin(i) * 5); u.f = g.f; u.hp = u.mh * g.hp; }); b.inside = []; b.haz = 5; b.offer = []; b.by = by ?? -1; this.ev.push(['down', b.i, by ?? -1]); if (by >= 0) { const k = this.b[by]; if (k.gr === b.i) { k.gr = -1; k.st.revenge++; this.credit(by, 25); this.mend(k, 2500); this.ev.push(['grudge', by, b.i]); } for (const q of this.b) if (q !== b && !q.alive && q.by === b.i && q.pat < 0 && by !== q.i) { q.pat = by; this.ev.push(['avenge', q.i, by]); } this.credit(by, 15); this.mend(this.b[by], 600); this.b[by].score++; } const pals = this.mates(b.i).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y)); b.re = pals.length && b.re >= 0 ? 0 : -1;
    if (pals.length) { for (const q of pals) q.safe = this.t + 25; this.ev.push(['heirs', b.i, pals[0].i, b.re < 0 ? 0 : 1]); let n = 0; for (const u of this.mine(b.i)) if (!STATS[u.k].hero || u.ill) { u.o = pals[n++ % pals.length].i; u.tg = 0; } b.hab = Math.max(b.hab, 0.5); } // the troops join the team mates, and the fallen player keeps only the hero
    else for (const u of this.mine(b.i)) { this.units.delete(u.i); this.ev.push(['die', u.i, u.o]); } for (const q of this.b) if (q.stream === b.i) q.stream = -1; }

  strike(u, s, tx, ty, target, mult = 1) { // target: a unit, or { base }
    if (u.bl > 0 && this.R() < 0.65) return; if (u.od > 0) mult *= 3;
    let d = s.dmg * mult * (u.pw || 1) * (u.fr > 0 ? 2 : 1) * (u.buff > 0 ? 1.5 : 1) * (u.ill ? 0.3 : 1) * (s.trait === 'rage' ? 1 + 0.8 * (1 - u.hp / u.mh) : 1) * (TUNE[s.id] || 1); const c = this.b[u.o].c; if (u.home) d *= 1.25; if (c.sharp) d *= 1.18; if (c.lucky && this.R() < 0.085) d *= 3; if (c.last && this.b[u.o].hp < this.b[u.o].max * 0.4) d *= 1.4;
    if (target.base?.boss) { if (c.vamp) u.hp = Math.min(u.mh, u.hp + d * 0.12); return this.hitBoss(d, u.o); }
    if (target.base) { const b = target.base; this.hitBase(b, d * (s.trait === 'siege' ? 2 : 1) * (s.role === 'M' ? 1.15 : 1) * (c.wreck ? 1.35 : 1), u.o); if (c.vamp) u.hp = Math.min(u.mh, u.hp + d * 0.12); if (s.trait === 'leech') u.hp = Math.min(u.mh, u.hp + d * 0.3); return; }
    const e = STATS[target.k]; d *= EDGE[s.role + e.role] || 1; if (c.cold && this.R() < 0.2) target.slow = Math.max(target.slow, 1.6); if (c.lighter && this.R() < 0.15) { target.burn = 2.5; target.bo = u.o; } if (c.vamp) u.hp = Math.min(u.mh, u.hp + d * 0.12); const o2 = target.o; this.effect(s.trait, target, d, u.o, u); if (target.rf > 0 && u.hp > 0) this.hit(u, d * 0.6, o2, 0); if (s.role === 'M' && this.b[o2].c.spikes && u.hp > 0) this.hit(u, d * 0.22, o2, 0);
  }
  effect(tr, e, d, o, u) {
    const x = e.x, y = e.y; const dealt = this.hit(e, d, o, 1); if (!dealt) return;
    if (tr === 'splash') this.foes(o, x, y, 2.3).forEach((q) => { if (q !== e) this.hit(q, d * 0.45, o, 0); });
    else if (tr === 'chain') { let n = 0; for (const q of this.foes(o, x, y, 4.5)) if (q !== e && n < 2) { n++; this.hit(q, d * 0.45, o, 0); this.ev.push(['arc', x, y, q.x, q.y, this.b[o].race]); } }
    else if (tr === 'slow') e.slow = 1.6; else if (tr === 'burn') { e.burn = 2.5; e.bo = o; } else if (tr === 'leech' && u) u.hp = Math.min(u.mh, u.hp + dealt * 0.35);
    else if (tr === 'shock' && this.R() < 0.18) e.stun = Math.max(e.stun, 0.7); else if (tr === 'knock' && STATS[e.k].w < 2.5 && u) this.shove(e, u.x, u.y, 1.6);
  }

  // ---------- one step ----------
  tick(dt) {
    if (this.over) return; const t = (this.t += dt), m = this.map; this.bucket(); this.fb = 2;
    const ph = phaseAt(t) + (m.flood ? floodAt(t) * 2 : 0); if (ph !== this.phase) { this.phase = ph; this.fields.clear(); this.ev.push(['shift']); if (m.flood && floodAt(t) !== this.wet) { this.wet = floodAt(t); if (this.wet) this.ev.push(['flood', this.wet]); } }
    // Fusion rounds: a minute in every three, new units are two types in one.
    const fu = t > 100 && (t - 100) % 180 < 60 ? 1 : 0; if (fu !== this.fusion) { this.fusion = fu; this.ev.push(['fusion', fu]); }
    let king = -1, top = 12; for (const b of this.b) if (b.alive && b.kills > top) { top = b.kills; king = b.i; } if (king !== this.king) { this.king = king; if (king >= 0) this.ev.push(['king', king]); }
    if (!this.sudden && t > this.cfg.minutes * 60) { this.sudden = 1; this.ev.push(['sudden']); }
    for (const b of this.b) this.base(b, dt);
    this.weather(dt); this.extras(dt); this.bossStep(dt);
    for (const u of [...this.units.values()]) if (u.hp > 0) this.unit(u, dt);
    this.holdCore(dt); this.end();
  }
  base(b, dt) {
    if (!b.alive && this.mates(b.i).length) { // still in it with a team: a hero to command, and ruins to win back
      this.heroUp(b, dt, this.mates(b.i)[0]); if (b.re >= 0) this.ruins(b, dt); if (b.alive) return; if (b.enc > 0) { b.enc -= dt; if (b.enc <= 0) this.heroPower(b.i, 1); }
      const h = this.units.get(b.hero); if (b.bot && h && (b.think -= dt) <= 0) { b.think = 2 + this.R() * 2; const n = this.foes(b.i, h.x, h.y, 9).length; if (b.hab >= 1 && n >= 3) this.heroPower(b.i); if (!h.m && !h.tg) { const q = this.mates(b.i)[0], g = b.re >= 0 ? [b.x + 3, b.y] : this.rally(q); if (Math.hypot(g[0] - h.x, g[1] - h.y) > 5) this.order(b.i, [h.i], g[0], g[1]); } } }
    else if (!b.alive && b.re >= 0) b.re = -1;
    if (!b.alive) { b.haz = Math.max(0, b.haz - dt); if (b.bot && b.haz <= 0) { const l = [...this.units.values()], kind = b.pat >= 0 && this.R() < 0.4, w = l.filter((u) => this.friend(b.i, u.o) === kind); if (w.length) { const u = w[(this.R() * w.length) | 0]; this.hazard(b.i, u.x, u.y, kind); } if (b.haz <= 0) b.haz = 2; } if (b.bot && b.bet < 0 && this.t - b.downAt > 5) { const a = this.b.filter((q) => q.alive); if (a.length) this.bet(b.i, a[(this.R() * a.length) | 0].i); } return; }
    if (b.bot && b.offer.length && this.t > b.ct) this.card(b.i, b.offer[(this.R() * b.offer.length) | 0]); if (b.enc > 0) { b.enc -= dt; if (b.enc <= 0) this.heroPower(b.i, 1); }
    const r = RACES[b.race], n = this.b.length, tier = STATS[b.race * LEVELS + b.tier];
    b.hide = Math.max(0, b.hide - dt); b.over = Math.max(0, b.over - dt); if ((this.t - b.hit > 8 || b.c.repair) && !this.sudden) b.hp = Math.min(b.max, b.hp + (b.c.repair ? 95 : 56) * dt); if (this.sudden) this.hitBase(b, 45 * dt, -2);
    if (!b.alive) return;
    if (b.to) { const dx = b.to[0] - b.x, dy = b.to[1] - b.y, d = Math.hypot(dx, dy), s = 6 * dt; if (d < s) { b.x = b.to[0]; b.y = b.to[1]; b.to = null; } else { b.x += dx / d * s; b.y += dy / d * s; } }
    if (((this.t / 2) | 0) !== b.lt) { b.lt = (this.t / 2) | 0; b.log.push(b.hp); if (b.log.length > 7) b.log.shift(); b.st.low = Math.min(b.st.low, b.hp / b.max * 1000); for (const u of this.units.values()) if (u.o === b.i) { b.st.all++; if (Math.hypot(u.x - b.x, u.y - b.y) > 32) b.st.away++; } }
    const was = b.power; b.power = Math.min(1, b.power + dt * (b.c.charge ? 1.35 : 1) / (r.kind === 'power' ? 48 : 75)); if (was < 1 && b.power >= 1) this.ev.push(['ready', b.i]);
    // Units appear by themselves. Whoever is behind gets them faster, and so does whoever holds the core.
    const lead = Math.max(...this.b.map((q) => (q.alive ? q.tier : 0))), rate = (0.62 + n * 0.022) / (1 + this.share(b)) * (b.c.rush ? 0.82 : 1) * (b.bot ? 1 / this.cfg.skill : 1) / (1 + 0.07 * (lead - b.tier) + (this.core.by === b.team ? 0.25 : 0));
    b.spawn -= dt; if (b.spawn <= 0) { if (this.pop(b.i) + tier.w <= this.room(b)) { const [x, y] = this.rally(b), a = this.R() * 6.28, u = this.add(b.i, b.race * LEVELS + b.tier, b.x + (x - b.x) * 0.55 + Math.cos(a), b.y + (y - b.y) * 0.55 + Math.sin(a)); b.spawn += rate * tier.w;
        if (this.fusion) { let f = Math.max(0, b.tier - 4 + ((this.R() * 6) | 0)); if (f >= b.tier) f++; u.f = b.race * LEVELS + Math.min(LEVELS - 1, f === b.tier ? 0 : f); u.mh *= 1.3; u.hp = u.mh; }
        const T2 = b.c.twin && this.R() < 0.14 ? this.add(b.i, u.k, u.x + 0.8, u.y + 0.5) : null; const q = b.stream >= 0 && this.b[b.stream]; if (q && q.alive) { u.m = 2; u.gb = q.i; u.gx = q.x; u.gy = q.y; u.ox = u.oy = 0; } else if (b.stream === -2) { u.m = 1; u.gx = b.sx; u.gy = b.sy; u.ox = Math.cos(a) * 3; u.oy = Math.sin(a) * 3; } else { u.m = 1; u.gx = x + Math.cos(a) * 3; u.gy = y + Math.sin(a) * 3; u.ox = u.oy = 0; } if (b.stream !== -1) this.route(u); if (T2) Object.assign(T2, { m: u.m, gx: u.gx, gy: u.gy, gb: u.gb, ox: 1, oy: 1, via: u.via }); } else b.spawn = 0.5; }
    this.heroUp(b, dt, b);
    this.guns(b, r, dt); this.alone(b, dt); if (b.bot) this.brain(b, dt);
  }
  // With the army gone the bunker fends for itself: 0 with a proper army (a quarter of the limit), up to 1 with nobody left anywhere.
  alone(b, dt) {
    if ((b.lt2 = (b.lt2 || 0) - dt) <= 0) { b.lt2 = 0.5; b.lone = this.sudden ? 0 : Math.max(0, 1 - this.pop(b.i) / (this.cap * 0.25)) * Math.max(0.2, 1 - this.t / 540); } if (!(b.lone > 0.15) || b.off > this.t) return;
    b.lcd = (b.lcd || 0) - dt; if (b.lcd > 0) return; const l = this.foes(b.i, b.x, b.y, 16); if (!l.length) { b.lcd = 0.3; return; } b.lcd = 0.55; const n = 2 + Math.round(b.lone * 5), d = 34 * b.lone * 1.13 ** b.tier; for (const q of l.slice(0, n)) { this.ev.push(['shot', b.i, q.x, q.y, 'homing']); this.hit(q, d, b.i, 0); }
    if (b.lone > 0.25 && this.pop(b.i) < this.cap * 0.08 && l.length > 3 && this.t - (b.lat ?? -99) > 45) { b.lat = this.t; this.ev.push(['lone', b.i]); } }
  guns(b, r, dt) {
    if (b.off > this.t) return;
    if (r.kind === 'garrison') { const heal = r.id === 'vanta' || r.id === 'saint'; for (const g of b.inside) { g.cd -= dt; if (heal) g.hp = Math.min(1, g.hp + 0.06 * dt); if (g.cd > 0) continue; const s = STATS[g.k], e = this.foes(b.i, b.x, b.y, 15 + (s.role === 'R' ? 2 : 0))[0]; if (!e) { g.cd = 0.3; continue; } g.cd = s.every; b.shot = e.i; b.sat = this.t; this.effect(s.trait, e, s.dmg * (b.c.guns ? 2 : 1.25), b.i, null); this.ev.push(['shot', b.i, e.x, e.y, 0]); } return; }
    b.cd -= dt; if (b.cd > 0) return; const lvl = 0.72 * 1.12 ** b.tier * (b.c.guns ? 1.6 : 1), k = r.kind === 'power' ? 'gun' : r.gun, R0 = k === 'grind' ? 8.5 : k === 'flame' ? 10.5 : 16, l = this.foes(b.i, b.x, b.y, R0); if (!l.length) { b.cd = 0.2; return; }
    const e = l[0]; const fire = (q) => this.ev.push(['shot', b.i, q.x, q.y, k]);
    if (k === 'gun') { b.cd = 0.6; this.hit(e, 34 * lvl, b.i, 0); fire(e); }
    else if (k === 'homing') { b.cd = 0.8; l.slice(0, 4).forEach((q) => { fire(q); this.hit(q, 25 * lvl, b.i, 0); }); }
    else if (k === 'chain') { b.cd = 1; l.slice(0, 5).forEach((q, i) => { fire(q); this.hit(q, 32 * lvl * 0.88 ** i, b.i, 0); }); }
    else if (k === 'beam') { b.cd = 0.5; const p = b.over > 0 ? 3 : 1; fire(e); this.hit(e, 46 * lvl * p, b.i, 0); if (p > 1) l.slice(1, 4).forEach((q) => { fire(q); this.hit(q, 60 * lvl, b.i, 0); }); }
    else if (k === 'grind') { b.cd = 0.4; l.forEach((q) => { const ds = Math.hypot(q.x - b.x, q.y - b.y); if (ds < 5.2) this.hit(q, 17 * lvl, b.i, 0); else this.shove(q, b.x, b.y, -0.6); }); fire(e); }
    else if (k === 'frost') { b.cd = 0.9; fire(e); this.foes(b.i, e.x, e.y, 3).slice(0, 5).forEach((q) => { q.slow = 2.5; this.hit(q, 32 * lvl, b.i, 0); }); }
    else if (k === 'sonic') { b.cd = 1.5; fire(b); l.slice(0, 12).forEach((q) => { this.shove(q, b.x, b.y, 1.2); this.hit(q, 21 * lvl, b.i, 0); }); }
    else if (k === 'flame') { b.cd = 0.7; fire(b); l.slice(0, 10).forEach((q) => { q.burn = 2; q.bo = b.i; this.hit(q, 13 * lvl, b.i, 0); }); }
    else if (k === 'acid') { b.cd = 1.4; fire(e); if (this.zones.length < 40) this.zones.push({ k: 'acid', x: e.x, y: e.y, r: 2.8, t: 3.2, o: b.i, d: 17 * lvl }); }
  }
  unit(u, dt) {
    const s = STATS[u.k], m = this.map; for (const k of ['slow', 'stun', 'buff', 'arm', 'cold', 'inf', 'leap']) if (u[k] > 0) u[k] -= dt;
    if (u.life) { u.life -= dt; if (u.life <= 0) { this.units.delete(u.i); this.ev.push(['die', u.i, u.o]); return; } }
    if (u.xt) { let on = 0; if (u.od > 0) { u.hp -= u.mh * 0.05 * dt; if (u.hp <= 0) return this.kill(u, -1); } for (const k of XT) if (u[k] > 0) { on = 1; u[k] -= dt; if (k === 'doom' && u.doom <= 0) { const x = u.x, y = u.y, by = u.dby, d = u.dd; this.ev.push(['boom', x, y, 3, 0]); this.hit(u, d * 2, by, 0); this.foes(by, x, y, 3).forEach((q) => this.hit(q, d * 0.5, by, 0)); if (u.hp <= 0) return; } } u.xt = on; }
    if (u.burn > 0) { u.burn -= dt; this.hit(u, (9 + s.hp * 0.02) * dt, u.bo, 0); } if (u.inf > 0) this.hit(u, s.hp * 0.05 * dt, u.io, 0); if (u.hp <= 0) return;
    if (u.fr > 0) { u.fr -= dt; u.hp = Math.min(u.mh, u.hp + u.mh * 0.03 * dt); } if (u.halo > 0) { u.halo -= dt; for (const q of this.foes(u.o, u.x, u.y, u.haloR || 4.5)) { this.hit(q, u.haloD * dt, u.o, 0); if (u.haloS) q.slow = Math.max(q.slow, 0.8); else if (u.haloL) u.hp = Math.min(u.mh, u.hp + u.haloD * dt * 0.6); else { q.burn = 1; q.bo = u.o; } } }
    // Near a friendly bunker, troops patch themselves up and fight harder.
    if ((u.hz = (u.hz ?? this.R() * 0.5) - dt) <= 0) { u.hz = 0.5; u.home = 0; if (u.o >= 0 && !this.sudden) for (const q of this.b) if (q.alive && Math.abs(q.x - u.x) < HOME_R && this.ally(u.o, q.i) && Math.hypot(q.x - u.x, q.y - u.y) < HOME_R) { u.home = 1; break; } } if (u.home) u.hp = Math.min(u.mh, u.hp + u.mh * 0.04 * dt);
    if (s.trait === 'regen') u.hp = Math.min(u.mh, u.hp + u.mh * 0.025 * dt);
    let slow = u.slow > 0 ? 0.55 : 1; if (!s.fly) { const c = m.g[this.cell(u.x, u.y)]; if (c === T.ACID || wet(c, this.t)) { slow *= 0.6; if (c !== T.ACID) this.b[u.o].st.swim += dt; this.hit(u, (4 + s.hp * 0.02) * dt, -1, 0); if (u.hp <= 0) return; }
      if (blocks(c, this.t)) { if (c === T.BRIDGE_A || c === T.BRIDGE_B) { this.ev.push(['fall', u.i]); return this.kill(u, -1); } const p = this.free(u.x, u.y); u.x = p[0]; u.y = p[1]; } }
    u.atk = 0; if (u.stun > 0) return; if (u.fe > 0 && !(u.rt > 0)) { const [x, y] = this.heading(u, Math.max(2, Math.min(m.w - 2, u.fx)), Math.max(2, Math.min(m.h - 2, u.fy))), v = s.speed * 1.1 * dt; if (Math.hypot(u.fx - u.x, u.fy - u.y) > 2) this.step(u, x * v, y * v); u.a = Math.atan2(x, y); u.tg = 0; return; }
    const fused = u.f >= 0 ? STATS[u.f] : null, mc = this.b[u.o].c, range = Math.max(s.range, fused ? fused.range : 0) * (mc.reach && s.range > 3 ? 1.25 : 1), wildling = u.o < 0, see = wildling ? 9 : Math.max(14, range + 6);
    if (wildling) { // creeps guard their camp: they chase a little way, then go home and lick their wounds
      const c = this.camps[u.camp], d = c ? Math.hypot(u.x - c.x, u.y - c.y) : 0; if (c && !u.back && (d > 24 || (d > 5 && !u.tg && !u.m))) { u.back = d > 24 ? 1 : 0; u.m = 1; u.run = u.back; u.gx = c.x + Math.cos(u.i) * 2.5; u.gy = c.y + Math.sin(u.i) * 2.5; u.ox = u.oy = 0; } if (u.back) { u.tg = 0; u.scan = 0.4; u.hp = Math.min(u.mh, u.hp + u.mh * 0.12 * dt); if (!u.m) u.back = 0; } }
    else if (!u.m) { if (u.tg) { if (u.hx === undefined) { u.hx = u.x; u.hy = u.y; } } else if (u.hx !== undefined) { if (Math.hypot(u.x - u.hx, u.y - u.hy) > 4) { u.m = 1; u.run = 0; u.gx = u.hx; u.gy = u.hy; u.ox = u.oy = 0; u.near = 0; } u.hx = undefined; } } // troops on guard go back to their post after a fight
    u.scan -= dt; let e = u.tg > 0 ? this.units.get(u.tg) : null, b = u.tg === BOSS_TG ? this.boss : u.tg < 0 ? this.b[-u.tg - 1] : null; if (e && (this.ally(u.o, e.o) || e.iv > 0 || Math.hypot(e.x - u.x, e.y - u.y) > see + 2)) e = null; if (b && (!b.alive || b.hide > 0 || (b.boss && !this.angry(u.o)))) b = null;
    if (u.scan <= 0) { u.scan = 0.35 + this.R() * 0.2; let best = 1e9; const pick = e; e = null;
      this.around(u.x, u.y, see, (q) => { if (this.ally(u.o, q.o) || q.iv > 0) return; const d = Math.hypot(q.x - u.x, q.y - u.y); if (d > see) return; const v = d / (EDGE[s.role + STATS[q.k].role] || 1) - (q === pick ? 1 : 0); if (v < best && (s.fly || range > 3 || d < 3 || this.clear(u.x, u.y, q.x, q.y))) { best = v; e = q; } });
      if (s.trait === 'heal') this.around(u.x, u.y, 5, (q) => { if (this.ally(u.o, q.o)) q.hp = Math.min(q.mh, q.hp + s.dmg * 0.22 + 1); });
      b = null; if (!e || u.m === 2) for (const q of this.b) if (q.alive && q.hide <= 0 && !this.ally(u.o, q.i) && Math.hypot(q.x - u.x, q.y - u.y) < (e ? Math.max(BASE_R + range + 0.5, u.gb === q.i ? 12 : 0) : wildling ? 0 : Math.max(22, range + 10)) && (!e || best > range)) { b = q; e = null; }
      if (!e && !b && u.m !== 2 && this.angry(u.o) && Math.hypot(this.boss.x - u.x, this.boss.y - u.y) < see + 4) b = this.boss; u.tg = e ? e.i : b ? (b.boss ? BOSS_TG : -b.i - 1) : 0; }
    const tx = e ? e.x : b ? b.x : 0, ty = e ? e.y : b ? b.y : 0, gap = e ? STATS[e.k].rad : BASE_R, has = e || b; let vx = 0, vy = 0; u.cd -= dt;
    // A plain move order beats chasing: you can pull troops out of a fight.
    const ds = has ? Math.hypot(tx - u.x, ty - u.y) - gap : 1e9, via = u.via >= 0 && u.m ? m.gates[u.via] : null, gx = via ? via[0] : u.m === 2 && this.b[u.gb] ? this.b[u.gb].x : u.gx + (u.ox || 0), gy = via ? via[1] : u.m === 2 && this.b[u.gb] ? this.b[u.gb].y : u.gy + (u.oy || 0), dg = u.m ? Math.hypot(gx - u.x, gy - u.y) : 0;
    if (u.m === 2 && !this.b[u.gb].alive) { const q = this.b[u.gb]; u.m = 1; u.gx = q.x; u.gy = q.y; }
    if (via && dg < GATE_R) { const e2 = m.gates[mate(u.via, this.t)], a = this.R() * 6.28, p = this.free(e2[0] + Math.cos(a) * 2, e2[1] + Math.sin(a) * 2, s.fly); if (this.t - (this.tpAt || 0) > 0.25) { this.tpAt = this.t; this.ev.push(['tp', u.x, u.y, p[0], p[1]]); } u.x = p[0]; u.y = p[1]; u.via = -1; u.wt = 0; u.tg = 0; this.b[u.o].st.gates++; return; }
    if (u.m === 1 && !via && dg < 1.2) u.m = 0; if (u.m === 1 && !via && dg < 5 && !has) { u.near = (u.near || 0) + dt; if (u.near > 3) { u.m = 0; u.near = 0; } } else if (!has) u.near = 0;
    const flee = u.m === 1 && u.run && dg > 4;
    if (has && ds <= range) { u.a = Math.atan2(tx - u.x, ty - u.y); u.atk = 1; if (u.cd <= 0) { u.cd = s.every / (u.buff > 0 ? 1.2 : 1) / (u.oc > 0 ? 2 : 1); this.strike(u, s, tx, ty, e || { base: b }); if (fused && (e ? e.hp > 0 : 1)) this.strike(u, fused, tx, ty, e || { base: b }, 0.55); if (u.hp <= 0) return; } if (flee) [vx, vy] = this.heading(u, gx, gy); }
    else if (has && !flee) { if (s.trait === 'leap' && !u.root && !(u.rt > 0) && u.leap <= 0 && ds < 7 && ds > 1.5) { u.leap = 5; const n = 6, q = Math.max(0, ds - 0.6); for (let i = 0; i < n; i++) this.step(u, (tx - u.x) / (ds + gap) * q / n, (ty - u.y) / (ds + gap) * q / n); u.cd = 0; } else [vx, vy] = this.heading(u, tx, ty); }
    else if (u.m) [vx, vy] = this.heading(u, gx, gy, u.m === 2 || this.b[u.o].stream === -2);
    if (u.root || u.rt > 0) vx = vy = 0; const jog = (u.m && !has && dg > 16 ? (this.cfg.wild ? 2.2 : 1.7) : 1) * (u.ha > 0 ? 1.55 : 1), v = s.speed * jog * slow * (u.buff > 0 ? 1.4 : 1) * (mc.swift ? 1.25 : 1) * dt * (u.atk && flee ? 0.7 : 1); let px = vx * v, py = vy * v;
    this.around(u.x, u.y, 1.8, (q) => { if (q === u || STATS[q.k].fly !== s.fly) return; const dx = u.x - q.x, dy = u.y - q.y, d = Math.hypot(dx, dy) || 0.01, need = s.rad + STATS[q.k].rad; if (d < need) { const f = Math.min(0.16, (need - d) * 0.35) * STATS[q.k].w / (s.w + STATS[q.k].w); px += (dx / d + (u.i % 3 - 1) * 0.1) * f; py += (dy / d) * f; } });
    if (!s.fly) for (const q of this.b) if (q.alive) { const dx = u.x + px - q.x, dy = u.y + py - q.y, d = Math.hypot(dx, dy) || 0.01, r = BASE_R + s.rad * 0.6; if (d < r) { px += dx / d * (r - d) + (-dy / d) * 0.05; py += dy / d * (r - d) + (dx / d) * 0.05; } }
    if (px || py) { this.step(u, px, py); if (!u.atk && (vx || vy)) u.a = Math.atan2(vx, vy); }
  }
  weather(dt) {
    const m = this.map, t = this.t;
    for (let i = 0; i < m.rails.length; i++) { const tr = trainAt(m, i, t), y = (m.rails[i] + 0.5) * CELL; if (tr && !tr.warn) for (const u of [...this.units.values()]) if (!STATS[u.k].fly && Math.abs(u.y - y) < 1.3 && u.x > tr.x0 && u.x < tr.x1) { this.hit(u, 700 * dt * 4, -1, 0); if (u.hp <= 0) this.b[u.o].st.train++; } if (tr && tr.warn && !this['w' + i]) { this['w' + i] = 1; this.ev.push(['train', i]); } if (!tr) this['w' + i] = 0; }
    if (m.pulse) { const k = t % 30; if (k > 27 && !this.pw) { this.pw = 1; this.ev.push(['aim', m.w / 2, m.h / 2, m.pulse, 3]); } if (k < 1 && this.pw) { this.pw = 0; this.ev.push(['pulse', m.w / 2, m.h / 2, m.pulse]); this.around(m.w / 2, m.h / 2, m.pulse, (u) => { if (Math.hypot(u.x - m.w / 2, u.y - m.h / 2) < m.pulse) this.hit(u, u.mh * 0.6, -1, 0); }); } }
    if (m.meteors) { this.meteor -= dt; if (this.meteor <= 0) { this.meteor = 5 + this.R() * 5; const x = 8 + this.R() * (m.w - 16), y = 8 + this.R() * (m.h - 16); this.zones.push({ k: 'met', x, y, r: 4.5, t: 2.2, o: -1 }); this.ev.push(['met', x, y, 4.5, 2.2]); } }
    for (const z of this.zones) { z.t -= dt; const o = z.o; if (z.k === 'met' || z.k === 'haz' || z.k === 'rock') { if (z.t <= 0) { this.ev.push(['boom', z.x, z.y, z.r, 1]); for (const u of [...this.units.values()]) if (Math.hypot(u.x - z.x, u.y - z.y) < z.r) { if (z.k === 'haz' && this.friend(o, u.o)) continue; const own = z.k === 'haz' ? this.b[o] : null; this.hit(u, z.k === 'met' ? 200 : z.k === 'rock' ? 130 : 120 + this.t * 0.4, own && own.pat >= 0 ? own.pat : -1, 0); if (own && u.hp <= 0) own.st.ghost++; } } continue; }
      if (z.k === 'burst') { if (z.t <= 0) { this.ev.push(['boom', z.x, z.y, z.r, 1]); for (const u of this.foes(o, z.x, z.y, z.r)) this.hit(u, z.d, o, 0); } continue; }
      if (z.k === 'mine') { if (t > z.arm) { const l = this.foes(o, z.x, z.y, z.r); if (l.length) { z.t = 0; this.ev.push(['boom', z.x, z.y, 3.4, 0]); for (const u of this.foes(o, z.x, z.y, 3.4)) this.hit(u, z.d, o, 0); } } continue; }
      if (z.k === 'coil') { z.cd -= dt; if (z.cd <= 0) { z.cd = 0.7; for (const u of this.foes(o, z.x, z.y, 9).slice(0, 3)) { this.ev.push(['arc', z.x, z.y, u.x, u.y, this.b[o].race]); this.hit(u, z.d, o, 0); } } continue; }
      if (z.k === 'wave') { z.x += z.vx * dt; z.y += z.vy * dt; if (t - (z.at || 0) > 0.3) { z.at = t; this.ev.push(['ripple', z.x, z.y, z.r, this.b[o].race]); } for (const u of this.foes(o, z.x, z.y, z.r)) { if (STATS[u.k].w < 3) this.step(u, z.vx * dt * 0.9, z.vy * dt * 0.9); this.hit(u, z.d * dt, o, 0); u.slow = Math.max(u.slow, 0.5); } continue; }
      if (z.k === 'ring') { for (const u of this.foes(o, z.x, z.y, z.r)) { this.shove(u, z.x, z.y, 9 * dt); this.hit(u, z.d * dt, o, 0); u.burn = 1; u.bo = o; } continue; }
      if (z.k === 'web') { z.got ||= {}; for (const u of this.foes(o, z.x, z.y, z.r)) { if (STATS[u.k].fly) continue; if (!z.got[u.i]) { z.got[u.i] = 1; this.give(u, 'rt', 2); } u.slow = Math.max(u.slow, 0.5); this.hit(u, z.d * dt, o, 0); } continue; }
      if (z.heal) this.around(z.x, z.y, z.r, (u) => { if (this.ally(o, u.o) && Math.hypot(u.x - z.x, u.y - z.y) < z.r) u.hp = Math.min(u.mh, u.hp + u.mh * z.heal * dt); });
      for (const u of this.foes(o, z.x, z.y, z.r)) { if (z.k === 'hole') this.shove(u, z.x, z.y, -3.6 * dt); this.hit(u, z.d * dt, o, 0); if (z.k === 'fire') { u.burn = 1; u.bo = o; } } }
    this.zones = this.zones.filter((z) => z.t > 0); this.dead = this.dead.filter((d) => t - d.t < 25);
  }
  extras(dt) { // what the newer maps do to everyone standing on them
    const m = this.map, t = this.t;
    if (this.camps.length && t > this.campAt) { this.campAt = t + 1; this.camps.forEach((c, n) => { c.ids = c.ids.filter((i) => this.units.get(i)?.o === -1); if (c.ids.length) { c.up = 1; return; } if (c.up) { c.up = 0; c.t = t + CAMP_BACK[c.lv]; } if (t < c.t) return; c.up = 1; const min = t / 60, g = 1 + 0.2 * min;
      CAMP[c.lv].forEach((k, i) => { const p = this.free(c.x + Math.cos(i * 1.5) * 3, c.y + Math.sin(i * 1.5) * 3, STATS[CREEP0 + k].fly), u = this.add(-1, CREEP0 + k, p[0], p[1], { camp: n, xp: CAMP_XP[CREEPS[k][7]] * (1 + 0.1 * min), pw: 0.75 * (1 + 0.12 * min) }); u.mh *= 0.9 * g; u.hp = u.mh; c.ids.push(u.i); }); }); }
    if (m.roll) { const r = rollAt(t); if (r && r.warn !== undefined && !this.rl) { this.rl = 1; this.ev.push(['roll', r.dir]); } if (!r) this.rl = 0; if (r && r.f) for (const u of this.units.values()) if (!STATS[u.k].fly) this.step(u, 0, r.dir * ROLL.v * r.f * dt); }
    if (m.spin) { const a = SPIN * dt, on = (x, y) => { const d = ringAt(m, x, y); return d > RING && d < 1.06; }; for (const u of this.units.values()) { if (on(u.x, u.y)) { [u.x, u.y] = turn(m, u.x, u.y, a); u.a -= a; if (u.hx !== undefined) [u.hx, u.hy] = turn(m, u.hx, u.hy, a); } if (u.m === 1 && on(u.gx, u.gy)) { [u.gx, u.gy] = turn(m, u.gx, u.gy, a); } } for (const b of this.b) { [b.x, b.y] = turn(m, b.x, b.y, a); if (b.stream === -2 && on(b.sx, b.sy)) [b.sx, b.sy] = turn(m, b.sx, b.sy, a); if (b.to) b.to = turn(m, b.to[0], b.to[1], a); } }
    if (m.gates.length) { const k = Math.floor(t / SWAP); if (k !== (this.swapped ?? 0)) { this.swapped = k; this.ev.push(['swap', k % 3]); for (const u of this.units.values()) if (u.via >= 0) this.route(u); } }
    m.bumps.forEach(([x, y], i) => this.around(x, y, 3.6, (u) => { if (STATS[u.k].fly || t < (u.bt || 0) || Math.hypot(u.x - x, u.y - y) > 3.2) return; u.bt = t + 0.7; const a = Math.atan2(u.y - y, u.x - x) + (this.R() - 0.5) * 1.6, d = 7; for (let j = 0; j < d; j++) this.step(u, Math.cos(a), Math.sin(a)); u.wt = 0; this.b[u.o].st.bumped++; this.hit(u, u.mh * 0.04, -1, 0); if (t - (this['bp' + i] || 0) > 0.25) { this['bp' + i] = t; this.ev.push(['bump', i]); } }));
    m.flips.forEach(([x, y, sx, sy], i) => { const k = flipAt(i, t), hot = k > FLIP.every - FLIP.warn; if (hot && !this['f' + i]) { this['f' + i] = 1; this.ev.push(['aim', x, y, FLIP.r, FLIP.warn]); } if (!hot && this['f' + i]) { this['f' + i] = 0; this.ev.push(['flip', i]); let n = 0; this.around(x, y, FLIP.r, (u) => { if (STATS[u.k].fly || Math.hypot(u.x - x, u.y - y) > FLIP.r) return; const p = this.free(u.x + sx * m.w * 0.3, u.y + sy * m.h * 0.16, false); if (n++ < 14) this.ev.push(['fling', u.x, u.y, p[0], p[1], this.b[u.o].col]); u.x = p[0]; u.y = p[1]; u.stun = Math.max(u.stun, 0.5); u.wt = 0; u.tg = 0; this.b[u.o].st.bumped++; }); } });
  }

  // ---------- the boss ----------
  angry(o) { const q = this.boss; return q.alive && (q.st === 'wild' || (q.st === 'own' && !this.ally(o, q.by))); }
  hitBoss(d, by) { const q = this.boss; if (!this.angry(by)) return; q.hp -= d; q.pain = this.t; if (q.hp > 0) return;
    if (q.st === 'wild') { Object.assign(q, { st: 'own', by, hp: q.max * 0.7, t: BOSS_OWN, cd: 1.5 }); this.b[by].st.boss++; this.ev.push(['boss', 'own', by, q.kind]); } else { this.credit(by, 12); this.nap('dead', by); } }
  nap(why, by = -1) { const q = this.boss; this.ev.push(['boss', why, by, q.kind, q.x, q.y]); Object.assign(q, { st: 'sleep', alive: false, t: 80, by: -1, hp: 0, kind: (q.kind + 1) % BOSSES.length }); }
  bossStep(dt) {
    const q = this.boss, m = this.map; q.t -= dt; q.cd -= dt;
    if (q.st === 'sleep') { if (q.t <= 0) { Object.assign(q, { st: 'wake', t: 5, x: m.w / 2, y: m.h / 2 }); this.ev.push(['boss', 'wake', -1, q.kind]); this.ev.push(['aim', q.x, q.y, 9, 5]); } return; }
    if (q.st === 'wake') { if (q.t <= 0) { const live = this.b.filter((b) => b.alive), tier = live.reduce((a, b) => a + b.tier, 0) / (live.length || 1); q.max = q.hp = 5200 * (1.6 + live.length * 0.35) * 1.2 ** tier; Object.assign(q, { st: 'wild', alive: true, t: BOSS_WILD, cd: 2, rock: 5 }); this.ev.push(['boss', 'up', -1, q.kind]); } return; }
    const lvl = 1.1 ** (this.b.reduce((a, b) => Math.max(a, b.alive ? b.tier : 0), 0)), slam = (r, d) => { this.ev.push(['slam', q.x, q.y, r]); this.around(q.x, q.y, r, (u) => { if (Math.hypot(u.x - q.x, u.y - q.y) > r || (q.st === 'own' && this.ally(q.by, u.o))) return; if (STATS[u.k].w < 2.5) this.shove(u, q.x, q.y, 3); this.hit(u, d * lvl, q.by, 0); }); };
    if (q.st === 'wild') { if (q.t <= 0) return this.nap('gone'); if (q.cd <= 0) { q.cd = 2.4; let n = 0; this.around(q.x, q.y, 8, (u) => { if (Math.hypot(u.x - q.x, u.y - q.y) < 8) n++; }); if (n) slam(8, 62); }
      q.rock -= dt; if (q.rock <= 0) { q.rock = 4.5; const l = []; this.around(q.x, q.y, 34, (u) => { const d = Math.hypot(u.x - q.x, u.y - q.y); if (d > 7 && d < 34) l.push(u); }); if (l.length) { const u = l[(this.R() * l.length) | 0]; this.zones.push({ k: 'rock', x: u.x, y: u.y, r: 4.2, t: 1.4, o: -1 }); this.ev.push(['aim', u.x, u.y, 4.2, 1.4], ['rock', q.x, q.y, u.x, u.y, 1.4]); } } return; }
    const o = this.b[q.by]; if (!o.alive || q.t <= 0) return this.nap('gone'); const T0 = o.stream >= 0 ? this.b[o.stream] : null, g = T0 && T0.alive && !this.ally(q.by, T0.i) ? T0 : this.b.filter((b) => b.alive && !this.ally(q.by, b.i)).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0]; if (!g) return;
    const dx = g.x - q.x, dy = g.y - q.y, d = Math.hypot(dx, dy) || 1, busy = this.foes(q.by, q.x, q.y, 6).length > 3; if (d > 7) { const v = (busy ? 3 : 7.5) * dt; q.x += dx / d * v; q.y += dy / d * v; } if (q.cd <= 0 && (d < 9 || busy)) { q.cd = 1.5; slam(7.5, 46); if (d < 9) this.hitBase(g, 1000, q.by); }
  }
  holdCore(dt) { const n = {}, x = this.map.w / 2, y = this.map.h / 2; this.around(x, y, CORE_R + 1, (u) => { if (!u.ill && Math.hypot(u.x - x, u.y - y) < CORE_R + 1) n[this.b[u.o].team] = (n[this.b[u.o].team] || 0) + STATS[u.k].w; });
    const l = Object.entries(n).sort((a, b) => b[1] - a[1]), by = l.length && (l.length === 1 || l[0][1] > l[1][1] * 2) ? +l[0][0] : l.length ? -1 : this.core.by; if (by !== this.core.by && by >= 0) this.ev.push(['core', by]); this.core.by = by;
    if (by >= 0 && this.cfg.mode === 'core') this.core.score[by] = (this.core.score[by] || 0) + dt; if (by >= 0 && !this.b.some((b) => b.alive && b.team === by)) this.core.by = -1; }
  end() { const teams = [...new Set(this.b.filter((b) => b.alive).map((b) => b.team))]; let w = teams.length === 1 ? teams[0] : teams.length ? null : this.b.slice().sort((a, b) => b.downAt - a.downAt || b.kills - a.kills)[0].team;
    if (this.cfg.mode === 'core') for (const k in this.core.score) if (this.core.score[k] >= CORE_WIN) w = +k;
    if (w !== null) { this.over = { team: w, t: this.t }; this.ev.push(['over', w]); } }

  // ---------- computer players ----------
  brain(b, dt) {
    b.think -= dt; if (b.think > 0) return; b.think = 2.5 + this.R() * 2.5; const r = RACES[b.race], near = this.foes(b.i, b.x, b.y, 16), mine = this.mine(b.i), force = mine.reduce((a, u) => a + STATS[u.k].w, 0);
    if (r.kind === 'garrison' && b.inside.length < 5 && near.length < 12) this.load(b.i);
    if (b.power >= 1) { const id = r.power[0], big = near.length >= 5, away = !near.length && b.atk > 0; let go = big;
      if (['bless', 'rage', 'howl'].includes(id)) go = big || (b.atk && mine.filter((u) => u.atk).length > 5); else if (id === 'raise') go = big || this.dead.length > 6; else if (id === 'swarm' || id === 'eggs') go = big || force > 5; else if (id === 'rewind' || id === 'scrap') go = b.hp < b.max * 0.7; else if (id === 'move') go = false;
      else if (id === 'cannon') { const q = this.b[b.stream]; if (q && q.alive) { const a = Math.atan2(b.y - q.y, b.x - q.x); this.power(b.i, q.x + Math.cos(a) * 6, q.y + Math.sin(a) * 6); } go = false; }
      if (go) this.power(b.i); }
    if (b.hab >= 1 && b.hero) { const h = this.units.get(b.hero), id = h && STATS[h.k].ability[0], n = h ? this.foes(b.i, h.x, h.y, 8.5).length : 0; if (h && (n >= 4 || (n >= 2 && h.hp < h.mh * 0.5) || (id === 'vanish' || id === 'burrow' ? n >= 1 && h.hp > h.mh * 0.6 && this.R() < 0.3 : n >= 1 && h.hp < h.mh * 0.3))) this.heroPower(b.i); else if (h && ['forward', 'moonlight', 'brood', 'turret', 'gallop'].includes(id) && this.R() < 0.15) this.heroPower(b.i); }
    if (near.length >= 9 && this.t - b.hit < 3 && near.length > mine.filter((u) => Math.hypot(u.x - b.x, u.y - b.y) < 18).length * 1.3) this.help(b.i, 50);
    if (b.aid >= 0) { const q = this.b[b.aid]; if (this.t < b.aidT && q.alive && near.length < 8 && (this.t < b.aidT - 18 || this.foes(b.i, q.x, q.y, 30).length > 2)) { for (const u of mine) if (!u.m && !u.tg && Math.hypot(u.x - q.x, u.y - q.y) > 16) this.order(b.i, [u.i], ...this.rally(q)); return; } b.aid = -1; b.stream = -1; }
    if (near.length >= 6 && near.length > mine.filter((u) => Math.hypot(u.x - b.x, u.y - b.y) < 14).length * 0.7 && b.atk) { b.atk = 0; b.stream = -1; this.order(b.i, null, ...this.rally(b), -1, true); return; }
    const gone = this.b.filter((q) => !q.alive && q.re >= 0 && this.ally(b.i, q.i)).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0]; // a fallen team mate comes first
    if (gone && force > this.cap * 0.18 && near.length < 6) { if (mine.filter((u) => Math.hypot(u.x - gone.x, u.y - gone.y) < 9).length < 6 || this.foes(b.i, gone.x, gone.y, 12).length) { b.stream = -1; b.atk = 0; const l = mine.filter((u) => !(u.m && Math.hypot(u.gx - gone.x, u.gy - gone.y) < 4)).map((u) => u.i); if (l.length) this.order(b.i, l, gone.x, gone.y); } return; }
    if (this.camps.length && !b.atk && force < this.cap * (this.t < 150 ? 0.75 : 0.5)) { // Expedition: farm until the army is worth something
      if (force > 6 && mine.filter((u) => u.m || u.tg).length < mine.length * 0.5) { const l = this.camps.filter((c) => c.up && c.lv <= (force > 34 ? 2 : force > 16 ? 1 : 0)).map((c) => [Math.hypot(c.x - b.x, c.y - b.y) * (0.8 + this.R() * 0.5), c]).sort((p, q) => p[0] - q[0]); if (l.length && l[0][0] < this.map.w * 0.4) { b.stream = -1; this.order(b.i, null, l[0][1].x, l[0][1].y); return; } } if (this.t < 100) return; }
    if (force >= this.cap * 0.3 || (b.atk && force > this.cap * 0.1)) { if (b.atk && b.stream >= 0 && this.b[b.stream].alive && this.R() < 0.85) { for (const u of mine) if (!u.m && !u.tg) this.order(b.i, [u.i], this.b[b.stream].x, this.b[b.stream].y, b.stream); return; }
      if (this.angry(b.i) && this.boss.st === 'wild' && this.R() < 0.4) { b.stream = -1; b.atk = 0; this.order(b.i, null, this.map.w / 2, this.map.h / 2); return; }
      if (this.R() < (this.cfg.mode === 'core' ? 0.6 : 0.15) && this.core.by !== b.team) { b.stream = -1; b.atk = 0; this.order(b.i, null, this.map.w / 2, this.map.h / 2); return; }
      const l = this.b.filter((q) => q.alive && !this.ally(b.i, q.i)).map((q) => [Math.hypot(q.x - b.x, q.y - b.y) * (0.6 + 0.6 * q.hp / q.max) * (0.6 + this.R() * 0.8) * (q.i === this.king ? 0.8 : 1), q]).sort((p, q) => p[0] - q[0]); if (l.length) { this.mass(b.i, l[0][1].i, true); b.atk = 1; } }
    else if (b.atk && force < this.cap * 0.1) { b.atk = 0; b.stream = -1; }
  }

  // ---------- what the screens need ----------
  snapshot() { // 15 bytes a unit, ten times a second
    const L = [...this.units.values()], buf = new ArrayBuffer(7 + L.length * 15), v = new DataView(buf); const sc = this.map.w > 650 ? 50 : 100; v.setUint8(0, sc === 50 ? 2 : 1); v.setUint32(1, this.t * 1000); v.setUint16(5, L.length); let p = 7;
    for (const u of L) { v.setUint16(p, u.i); v.setUint8(p + 2, u.k & 255); v.setUint8(p + 14, u.k >> 8); v.setUint8(p + 3, u.f < 0 ? 255 : u.f); v.setUint8(p + 4, u.o); v.setUint16(p + 5, u.x * sc); v.setUint16(p + 7, u.y * sc); v.setUint8(p + 9, ((u.a / 6.2832 * 256) | 0) & 255); v.setUint8(p + 10, Math.max(1, Math.min(255, u.hp / u.mh * 255)));
      v.setUint8(p + 11, (u.atk ? 1 : 0) | (u.stun > 0 ? 2 : 0) | (u.burn > 0 || u.inf > 0 ? 4 : 0) | (u.buff > 0 ? 8 : 0) | (u.arm > 0 ? 16 : 0) | (u.ill ? 32 : 0) | (u.slow > 0 ? 64 : 0) | (u.life ? 128 : 0)); v.setUint16(p + 12, u.tg > 0 ? u.tg : u.tg < 0 ? 64999 - u.tg : 0); p += 15; }
    return buf;
  }
  info() { return { t: +this.t.toFixed(2), fusion: this.fusion, sudden: this.sudden || 0, king: this.king ?? -1, core: { by: this.core.by, score: Object.fromEntries(Object.entries(this.core.score).map(([k, v]) => [k, Math.round(v)])) }, over: this.over, camps: this.camps.length ? this.camps.map((c) => c.up || 0) : undefined, boss: [this.boss.st, +this.boss.x.toFixed(1), +this.boss.y.toFixed(1), Math.max(0, Math.round(this.boss.hp / this.boss.max * 1000)), this.boss.by, Math.max(0, Math.ceil(this.boss.t)), this.boss.kind],
    b: this.b.map((b) => [Math.max(0, Math.ceil(b.hp / b.max * 1000)), +b.power.toFixed(2), Math.floor(b.kills), b.tier, b.inside.length, b.alive ? 1 : 0, +b.x.toFixed(1), +b.y.toFixed(1), b.stream, b.hide > 0 ? 1 : 0, Math.ceil(b.haz), b.bot ? 1 : 0, b.score, b.hero, Math.round(((h) => (h ? h.hp / h.mh : 0))(this.units.get(b.hero)) * 100), +b.hab.toFixed(2), Math.max(0, Math.ceil(b.hcd)), b.offer, Object.keys(b.c).map((k) => CARD[k]), b.pat, b.bet, b.gr, b.hlv, b.hlv < HEVO.length - 1 ? Math.round((b.hxp - HEVO[b.hlv]) / (HEVO[b.hlv + 1] - HEVO[b.hlv]) * 100) : 100, Math.max(0, Math.ceil(b.hc - this.t)), b.alive || b.re < 0 ? -1 : Math.round(b.re * 100)]) }; }
  results() { return this.b.map((b) => ({ st: b.st, hp: Math.max(0, Math.round(b.hp / b.max * 1000)), called: b.bet >= 0 && !!this.over && this.b[b.bet].team === this.over.team, cards: Object.keys(b.c).map((k) => CARD[k]) })); }
  setup() { return { ...this.cfg, cap: this.cap, teams: new Set(this.b.map((b) => b.team)).size < this.b.length ? 1 : 0, players: this.b.map((b) => ({ id: b.pid, name: b.name, race: b.race, col: b.col, team: b.team, hv: b.hv, look: b.look, crown: b.crown, gr: b.gr })) }; }
  drain() { const e = this.ev; this.ev = []; return e; }
}
export function readSnap(buf) { const v = new DataView(buf), sc = v.getUint8(0) === 2 ? 50 : 100, n = v.getUint16(5), t = v.getUint32(1) / 1000, u = new Array(n); let p = 7;
  for (let i = 0; i < n; i++, p += 15) { const tg = v.getUint16(p + 12), f = v.getUint8(p + 3); u[i] = { i: v.getUint16(p), k: v.getUint8(p + 2) | (v.getUint8(p + 14) << 8), f: f === 255 ? -1 : f, o: v.getUint8(p + 4) === 255 ? -1 : v.getUint8(p + 4), x: v.getUint16(p + 5) / sc, y: v.getUint16(p + 7) / sc, a: v.getUint8(p + 9) / 256 * 6.2832, hp: v.getUint8(p + 10) / 255, s: v.getUint8(p + 11), tg: tg >= 65000 ? -(tg - 64999) : tg }; }
  return { t, u }; }
