// Upgrade cards, end of match awards, the boss names and race mastery. Everything here is plain data plus small pure functions.
export const CARDS = [ // [id, name, what it does]. The numbers live in sim.js
  ['boomers', 'Dead Man\u2019s Switch', 'Your units explode when they die'],
  ['encore', 'Encore', 'Your hero\u2019s ability goes off twice'],
  ['vamp', 'Blood Money', 'Units heal from the damage they do'],
  ['swift', 'Energy Drinks', 'Units move 25% faster'],
  ['tough', 'Thick Skin', 'Units take 18% less damage'],
  ['sharp', 'Sharp Things', 'Units do 18% more damage'],
  ['reach', 'Long Barrels', 'Shooters reach 25% further'],
  ['horde', 'Horde', 'Room for 20% more army'],
  ['rush', 'Overtime', 'Units arrive 18% faster'],
  ['walls', 'Double Glazing', 'Your bunker takes 25% less damage'],
  ['repair', 'Handyman', 'Your bunker repairs itself, even in a fight'],
  ['guns', 'Bigger Guns', 'Bunker weapons hit 60% harder'],
  ['charge', 'Second Battery', 'Bunker power charges 35% faster'],
  ['star', 'Main Character', 'Your hero is 60% tougher and hits harder'],
  ['norest', 'No Days Off', 'Your hero comes back twice as fast'],
  ['cold', 'Cold Hands', 'Hits often slow enemies down'],
  ['lighter', 'Lighter Fluid', 'Hits often set enemies on fire'],
  ['wreck', 'Wrecking Crew', 'Units do 35% more damage to bunkers'],
  ['lucky', 'Lucky Shot', 'One hit in twelve does triple damage'],
  ['shift', 'Second Shift', 'Some of your dead get straight back up'],
  ['spikes', 'Spikes', 'Whoever hits you up close gets hurt'],
  ['twin', 'Buy One Get One', 'Some new units bring a free twin'],
  ['trophy', 'Trophy Hunter', 'Kills count 15% more towards levels'],
  ['guard', 'Royal Guard', 'Your hero arrives with four bodyguards'],
  ['last', 'Last Stand', 'Units hit 40% harder while your bunker is low'],
].map(([id, name, tip]) => ({ id, name, tip }));
export const CARD = Object.fromEntries(CARDS.map((c, i) => [c.id, i]));
export const BOSSES = [['The Landlord', 'Rent is due'], ['Big Mother', 'She is very disappointed'], ['Kevin', 'Nobody knows who invited him']];

// ---------- awards ----------
// st is what the battle counted for one player: see newStats in sim.js. Each award picks the player who did most of something, if it was enough.
export const newStats = () => ({ lost: 0, base: 0, heroes: 0, boss: 0, train: 0, own: 0, ghost: 0, saved: 0, away: 0, all: 0, cast: 0, gates: 0, bumped: 0, swim: 0, low: 1000, revenge: 0, big: 0 });
const AWARDS = [
  ['Fortune Teller', 'Bet on the winner from beyond the grave', (b) => (b.called ? 1e6 : 0), 1],
  ['Sweet Revenge', 'Took down whoever knocked them out last time', (b) => b.st.revenge, 1],
  ['Poltergeist', (b) => `Got ${b.st.ghost} kills after losing the bunker`, (b) => b.st.ghost, 8],
  ['Guardian Angel', 'Kept blessing people after losing the bunker', (b) => b.st.saved, 25],
  ['Teacher\u2019s Pet', (b) => `Won over the boss ${b.st.boss > 1 ? b.st.boss + ' times' : ''}`.trim(), (b) => b.st.boss, 1],
  ['Did Not Look Both Ways', (b) => `Lost ${b.st.train} units to trains`, (b) => b.st.train, 6],
  ['Human Pinball', (b) => `Got bounced ${b.st.bumped} times`, (b) => b.st.bumped, 40],
  ['Strong Swimmer', 'Spent the most time under water', (b) => b.st.swim, 300],
  ['Frequent Flyer', (b) => `Took the gates ${b.st.gates} times`, (b) => b.st.gates, 40],
  ['Celebrity Hunter', (b) => `Took down ${b.st.heroes} heroes`, (b) => b.st.heroes, 3],
  ['Hung By A Thread', (b) => `Won with the bunker at ${Math.max(1, Math.round(b.st.low / 10))}%`, (b) => (b.win && b.st.low < 250 ? 1000 - b.st.low : 0), 1],
  ['Wrecking Ball', 'Did the most damage to bunkers', (b) => b.st.base, 9000],
  ['Button Masher', (b) => `Used ${b.st.cast} powers`, (b) => b.st.cast, 9],
  ['Biggest Coward', 'Kept the army at home the most', (b) => (b.st.all > 400 ? 1 - b.st.away / b.st.all : 0), 0.55],
  ['Meat Grinder', (b) => `Sent ${b.st.lost} units to their doom`, (b) => b.st.lost, 60],
  ['Tourist', 'Barely hurt anybody. Seemed to enjoy the view', (b) => 60 - b.kills, 20],
  ['First Out', 'Beat everyone to the snack table', (b) => (b.alive ? 0 : 1e5 - b.t), 1],
];
const REST = [['Took Part', 'Was definitely there'], ['Good Sport', 'Shook everyone\u2019s hand afterwards'], ['Background Character', 'Added a lot of atmosphere'], ['Nice Bunker', 'Shame about what happened to it'], ['Quietly Confident', 'Nobody noticed'], ['Had A Plan', 'Would not say what it was'], ['Next Time', 'For sure']];
export function giveAwards(list) { // one award each, the funniest first
  const out = {}; for (const [name, why, f, min] of AWARDS) { const l = list.filter((b) => !out[b.i]).map((b) => [f(b), b]).filter(([v]) => v >= min).sort((a, b) => b[0] - a[0]); if (!l.length) continue; const b = l[0][1]; out[b.i] = [name, typeof why === 'function' ? why(b) : why]; if (Object.keys(out).length === list.length) break; } let n = 0; for (const b of list) out[b.i] ||= REST[n++ % REST.length]; return out;
}

// ---------- mastery ----------
export const RANKS = [0, 150, 400, 800, 1400, 2200, 3200, 4500, 6000, 8000]; // points needed for each rank
export const rankOf = (p) => { let r = 0; while (r < RANKS.length - 1 && p >= RANKS[r + 1]) r++; return r; };
// Each look: [name, the rank it needs (counting from 1)]
export const SKINS = [['Standard', 1], ['Chrome', 3], ['Gold', 5], ['Void', 8], ['Prism', 10]];
export const AURAS = [['None', 1], ['Embers', 4], ['Storm', 7], ['Royal', 9]];
export const DEATHS = [['Normal', 1], ['Confetti', 2], ['Souls', 4], ['Coins', 6], ['Black hole', 9]];
export const LOOKS = [['skin', 'Skin', SKINS], ['aura', 'Hero glow', AURAS], ['death', 'When they die', DEATHS]];
export const cleanStyle = (s) => (Array.isArray(s) ? LOOKS.map(([, , l], i) => (Number.isInteger(s[i]) && l[s[i]] ? s[i] : 0)) : [0, 0, 0]);
export const points = (b) => Math.round(30 + Math.min(700, b.kills) + b.out * 40 + (b.win ? 100 : 0) + (b.called ? 60 : 0)); // for one match

// ---------- the daily challenge ----------
// One battle a day, the same for everyone: same map, same race for you, same rivals in the same places.
export function dailySetup(day, maps, races, rng) { let h = 7; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0; const R = rng(h), pick = (n) => (R() * n) | 0, l = maps.filter((m) => m.max >= 5), map = l[pick(l.length)], n = Math.max(map.min, 4 + pick(2)), pool = Array.from({ length: races }, (_, i) => i); return { day, map: map.id, seed: 1 + pick(9999), n, races: Array.from({ length: n }, () => pool.splice(pick(pool.length), 1)[0]) }; }
export const today = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(t); // 2026-12-27, the same day for everyone
export const dayScore = (b, t) => Math.round(b.kills * 10 + b.out * 500 + (b.win ? 5000 + Math.max(0, 840 - t) * 10 + b.hp * 2 : 0)); // b.hp is out of 1000
