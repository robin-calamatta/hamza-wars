// Eighteen maps. Each one is generated for the number of bunkers in the match, so it grows with the party.
// Cells are 2 x 2 metres. Everything that moves (gates, bridges, trains) depends only on the match clock,
// so the TV and every phone agree without sending it over the network.

export const CELL = 2;
export const T = { OPEN: 0, WALL: 1, VOID: 2, ACID: 3, GATE_A: 4, BRIDGE_A: 5, RAIL: 6, GATE_B: 7, BRIDGE_B: 8, LOW1: 9, LOW2: 10, LOW3: 11 };
export const PHASE = 24; // seconds between gate and bridge changes

export const MAPS = [
  { id: 'alley', name: 'Neon Alley', min: 2, max: 4, tip: 'Tight lanes between shop fronts', theme: 'neon' },
  { id: 'roofs', name: 'Rooftops', min: 2, max: 4, tip: 'Gaps between roofs. Only flyers can cross them', theme: 'roof' },
  { id: 'pit', name: 'Reactor Pit', min: 2, max: 5, tip: 'The core pulses every 30 seconds and burns whoever is near', theme: 'reactor' },
  { id: 'metro', name: 'Flooded Metro', min: 3, max: 8, tip: 'Mind the trains. They do not stop', theme: 'water' },
  { id: 'canyon', name: 'Scrap Canyon', min: 3, max: 8, tip: 'Winding walls and crushing gates', theme: 'scrap' },
  { id: 'bridge', name: 'Skybridge', min: 3, max: 8, tip: 'Bridges fold away while you are standing on them', theme: 'sky' },
  { id: 'grid', name: 'Megacity Grid', min: 6, max: 14, tip: 'City blocks, street gates and two express lines', theme: 'neon' },
  { id: 'ring', name: 'Orbital Ring', min: 6, max: 14, tip: 'Open space in the middle. Go round, or fly', theme: 'space' },
  { id: 'marsh', name: 'Acid Marsh', min: 6, max: 14, tip: 'Acid slows and burns ground troops', theme: 'acid' },
  { id: 'dead', name: 'Dead Continent', min: 10, max: 20, tip: 'Ruins under a constant meteor shower', theme: 'waste' },
  { id: 'hive', name: 'The Hive', min: 10, max: 20, tip: 'A honeycomb of chambers', theme: 'hive' },
  { id: 'prime', name: 'Hamza Prime', min: 12, max: 20, tip: 'Trains, gates, acid, bridges and meteors. Good luck', theme: 'prime' },
  { id: 'kaiju', name: 'Kaiju', min: 2, max: 8, tip: 'You are fighting on its back. When it rolls over, hold on', theme: 'kaiju' },
  { id: 'sink', name: 'Sinking City', min: 3, max: 12, tip: 'The water keeps rising. Get onto the rooftops', theme: 'sink' },
  { id: 'black', name: 'Blackout', min: 2, max: 10, tip: 'The lights go out. You only see what your units see', theme: 'black' },
  { id: 'spin', name: 'Carousel', min: 3, max: 12, tip: 'The outer ring spins, so your neighbours keep changing', theme: 'fair' },
  { id: 'gates', name: 'Portal Station', min: 3, max: 12, tip: 'Gates link the corners and swap every minute. Tap one to travel', theme: 'portal' },
  { id: 'ball', name: 'Pinball', min: 2, max: 8, tip: 'Bumpers bounce you. Flippers launch you across the table', theme: 'ball' },
];

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const phaseAt = (t) => Math.floor(t / PHASE) % 2;
export function blocks(c, t) { // does this cell stop someone on foot?
  if (c === T.WALL || c === T.VOID) return true;
  if (c === T.GATE_A || c === T.BRIDGE_A) return phaseAt(t) === 1;
  if (c === T.GATE_B || c === T.BRIDGE_B) return phaseAt(t) === 0;
  return false;
}
export const isLow = (c) => c >= T.LOW1 && c <= T.LOW3;
// Sinking City: the first streets flood after a minute and a half, the last ones after five and a half.
export const FLOOD = [90, 210, 330]; export const floodAt = (t) => FLOOD.filter((f) => t >= f).length; export const wet = (c, t) => isLow(c) && t >= FLOOD[c - T.LOW1];
// Kaiju: every 45 seconds it rolls, once each way, and slides everyone on foot across its back.
export const ROLL = { every: 45, warn: 4, len: 3.2, v: 8 }; export function rollAt(t) { const k = t % ROLL.every, dir = Math.floor(t / ROLL.every) % 2 ? 1 : -1, s = ROLL.every - ROLL.warn - ROLL.len; if (t < 20 || k < s) return null; return k < s + ROLL.warn ? { warn: (k - s) / ROLL.warn, dir } : { dir, f: Math.sin((k - s - ROLL.warn) / ROLL.len * Math.PI) }; }
// Blackout: 50 seconds dark, then 15 seconds of light.
export const darkAt = (t) => { const k = t % 65; return Math.max(0, Math.min(1, k < 12 ? (k - 10) / 2 : k > 62 ? (65 - k) / 3 : 1)); }; export const SIGHT = 17;
// Carousel: everything outside the inner ring turns around the middle. Works on an ellipse, so it is a stretched circle.
export const SPIN = 0.013, RING = 0.7; export const ringAt = (m, x, y) => Math.hypot((x - m.w / 2) / (m.w / 2), (y - m.h / 2) / (m.h / 2));
export function turn(m, x, y, a) { const u = (x - m.w / 2) / m.w, v = (y - m.h / 2) / m.h, c = Math.cos(a), s = Math.sin(a); return [m.w / 2 + (u * c - v * s) * m.w, m.h / 2 + (u * s + v * c) * m.h]; }
// Portal Station: gate i leads to gate mate(i, t). Diagonal, then across, then up and down.
export const SWAP = 60, GATE_R = 3.4; export const mate = (i, t) => [[2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, 0]][Math.floor(Math.max(0, t) / SWAP) % 3][i];
// Pinball: every flipper swings once every 14 seconds.
export const FLIP = { every: 14, r: 7, warn: 2 }; export const flipAt = (i, t) => (t + i * 3.5) % FLIP.every;
export const TRAIN = { every: 27, speed: 46, len: 26, warn: 3 };
export function trainAt(m, i, t) { // { x0, x1, dir } while a train is on row i, { warn } just before
  const k = (t + 9 * i + 6) % TRAIN.every, dir = i % 2 ? -1 : 1, run = (m.w + TRAIN.len) / TRAIN.speed;
  if (k > TRAIN.every - TRAIN.warn) return { warn: 1, dir };
  if (k > run) return null;
  const head = k * TRAIN.speed; return dir > 0 ? { x0: head - TRAIN.len, x1: head, dir } : { x0: m.w - head, x1: m.w - head + TRAIN.len, dir };
}

export const mapFor = (n) => MAPS.filter((m) => m.max >= n);

// Layouts are drawn on a coarse grid, then every cell becomes four, so the maps are huge but the walls stay chunky.
export function makeMap(id, n, seed = 1, wild = 0) { // wild: Expedition mode, a far bigger map with creep camps
  const s = layout(id, n, seed, wild), gw = s.gw * 2, gh = s.gh * 2, g = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = s.g[(y >> 1) * s.gw + (x >> 1)]; g[y * gw + x] = v === T.RAIL && y & 1 ? T.OPEN : v; }
  return { ...s, gw, gh, g, w: s.w * 2, h: s.h * 2, bases: s.bases.map((b) => ({ x: b.x * 2, y: b.y * 2 })), rails: s.rails.map((y) => y * 2), pulse: s.pulse ? 18 : 0, camps: s.camps.map(([x, y, lv]) => [x * 2, y * 2, lv]), gates: s.gates.map(([x, y]) => [x * 2, y * 2]), bumps: s.bumps.map(([x, y]) => [x * 2, y * 2]), flips: s.flips.map(([x, y, ...r]) => [x * 2, y * 2, ...r]) };
}
function layout(id, n, seed, wild) {
  const def = MAPS.find((m) => m.id === id) || MAPS[0], R = rng(seed * 7919 + 13), e = Math.max(n, def.min);
  const gw = Math.round(wild ? 92 + 5.2 * e : 40 + 4.7 * e) | 1, gh = Math.round(gw * 0.57) | 1, w = gw * CELL, h = gh * CELL;
  const g = new Uint8Array(gw * gh), cx = gw >> 1, cy = gh >> 1;
  const m = { id, name: def.name, theme: def.theme, w, h, gw, gh, g, bases: [], rails: [], pulse: 0, meteors: 0, camps: [], gates: [], bumps: [], flips: [], roll: id === 'kaiju', flood: id === 'sink', dark: id === 'black', spin: id === 'spin' };

  // Bunkers sit evenly round the edge.
  const pts = [], A = w / 2 - 7, B = h / 2 - 7, p = id === 'ring' ? 0.8 : id === 'spin' ? 1 : 0.5; let len = 0;
  for (let i = 0; i <= 720; i++) { const a = Math.PI + (i / 720) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const q = [w / 2 + A * Math.sign(c) * Math.abs(c) ** p, h / 2 + B * Math.sign(s) * Math.abs(s) ** p]; if (i) len += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]); pts.push([...q, len]); }
  for (let i = 0; i < n; i++) { const at = ((i + (n > 2 && n % 2 === 0 ? 0.5 : 0)) / n) * len; const q = pts.find((z) => z[2] >= at) || pts[0]; m.bases.push({ x: q[0], y: q[1] }); }

  const set = (x, y, v) => { for (const [a, b] of [[x, y], [gw - 1 - x, y], [x, gh - 1 - y], [gw - 1 - x, gh - 1 - y]]) if (a >= 0 && b >= 0 && a < gw && b < gh) g[b * gw + a] = v; };
  const box = (x, y, bw, bh, v) => { for (let i = 0; i < bw; i++) for (let j = 0; j < bh; j++) set(x + i, y + j, v); };
  const blob = (x, y, r, v) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + R()) set(x + i, y + j, v); };
  const at = (n0, n1) => n0 + Math.floor(R() * (n1 - n0 + 1));
  const rail = (y) => { m.rails.push(y); for (let x = 0; x < gw; x++) g[y * gw + x] = T.RAIL; };

  if (id === 'alley') {
    for (let x = 7; x < cx - 1; x += 5) { const y0 = at(1, 3); box(x, y0, 2, at(2, 3), T.WALL); box(x + (R() < 0.5 ? 0 : 1), cy - at(2, 3), 2, 2, T.WALL); }
    box(cx, 0, 1, 3, T.WALL);
  } else if (id === 'roofs') {
    const x = Math.round(gw * 0.3); for (let y = 0; y < gh; y++) box(x, y, 2, 1, T.VOID);
    box(x, cy - 1, 2, 2, T.OPEN); box(x, 3, 2, 2, T.OPEN);
    box(cx - 2, 0, 3, Math.round(gh * 0.2), T.VOID); box(x + 4, cy - 1, 1, 2, T.WALL);
  } else if (id === 'pit') {
    m.pulse = 11; for (let a = 0; a < 6.3; a += 0.05) { const k = Math.floor((a / 6.283) * 8 + 0.5) % 2; if (k) g[Math.round(cy + Math.sin(a) * gh * 0.31) * gw + Math.round(cx + Math.cos(a) * gw * 0.24)] = T.WALL; }
    for (let i = 0; i < 3; i++) blob(at(6, cx - 9), at(2, cy - 3), 1, T.WALL);
  } else if (id === 'metro') {
    rail(Math.round(gh * 0.21)); rail(gh - 1 - Math.round(gh * 0.21));
    for (let x = 8; x < cx - 2; x += 6) { box(x, cy - at(1, 2), 3, 3, T.VOID); box(x + 2, 1, 2, 2, T.WALL); }
  } else if (id === 'canyon') {
    let y = at(3, 5); for (let x = 5; x < cx - 3; x++) { if (x % 7 < 5) { set(x, y, T.WALL); set(x, y + 1, T.WALL); } else set(x, y, T.GATE_A); if (R() < 0.45) y = Math.max(3, Math.min(cy - 3, y + (R() < 0.5 ? -1 : 1))); }
    for (let j = 2; j < cy - 2; j++) set(cx - 6, j, j % 4 === 0 ? T.GATE_B : T.WALL);
  } else if (id === 'bridge') {
    const x = Math.round(gw * 0.27); for (let y = 0; y < gh; y++) { box(x, y, 3, 1, T.VOID); }
    box(x, 2, 3, 2, T.BRIDGE_A); box(x, cy - 1, 3, 2, T.BRIDGE_B); box(x, Math.round(gh * 0.3), 3, 1, T.OPEN);
    const y = Math.round(gh * 0.2); for (let i = x + 3; i <= cx; i++) box(i, y, 1, 2, T.VOID); box(cx - 1, y, 2, 2, T.BRIDGE_A); box(cx - 6, y, 2, 2, T.OPEN);
  } else if (id === 'grid') {
    for (let x = 7; x < cx - 2; x += 7) for (let y = 6; y < cy - 1; y += 6) { box(x, y, 4, 3, T.WALL); if (R() < 0.6) box(x + 4, y + 1, 3, 1, R() < 0.5 ? T.GATE_A : T.GATE_B); }
    rail(Math.round(gh * 0.2)); rail(gh - 1 - Math.round(gh * 0.2));
  } else if (id === 'ring') {
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const d = Math.hypot((x - cx) / (gw * 0.29), (y - cy) / (gh * 0.36)), e2 = Math.hypot((x - cx) / (gw * 0.19), (y - cy) / (gh * 0.24)); if (d < 1 && e2 > 1) g[y * gw + x] = T.VOID; }
    for (let x = Math.round(gw * 0.2); x < cx; x++) { box(x, cy - 1, 1, 2, T.OPEN); } for (let y = Math.round(gh * 0.2); y < cy; y++) if (g[y * gw + cx] === T.VOID) box(cx - 2, y, 3, 1, T.BRIDGE_B);
    for (let i = 0; i < 4; i++) blob(at(6, Math.round(gw * 0.2)), at(4, cy), 1, T.WALL);
  } else if (id === 'marsh') {
    for (let i = 0; i < 6 + gw / 8; i++) blob(at(5, cx - 4), at(4, cy), at(1, 3), T.ACID);
    for (let i = 0; i < 6; i++) blob(at(6, cx - 4), at(3, cy), 1, T.WALL);
  } else if (id === 'dead') {
    m.meteors = 1; for (let i = 0; i < gw / 4; i++) { const x = at(5, cx - 4), y = at(4, cy - 1); if (R() < 0.5) box(x, y, at(2, 5), 1, T.WALL); else box(x, y, 1, at(2, 4), T.WALL); }
    for (let i = 0; i < 4; i++) blob(at(8, cx - 5), at(5, cy - 2), at(1, 2), T.VOID);
  } else if (id === 'hive') {
    const S = 10; for (let y = 0; y <= cy; y++) for (let x = 0; x <= cx; x++) { const row = Math.round(y / (S * 0.8)); let best = 9e9, two = 9e9;
      for (let r = row - 1; r <= row + 1; r++) for (let c = -1; c < 12; c++) { const d = Math.hypot(x - (c + (r & 1) / 2) * S, y - r * S * 0.8); if (d < best) { two = best; best = d; } else if (d < two) two = d; }
      if (two - best < 0.8 && R() < 0.62 && (x + y * 2) % 5) set(x, y, T.WALL); }
  } else if (id === 'prime') {
    m.meteors = 1; m.pulse = 11; rail(Math.round(gh * 0.2)); rail(gh - 1 - Math.round(gh * 0.2));
    for (let i = 0; i < 5; i++) blob(at(8, cx - 9), at(cy - 6, cy), at(1, 2), T.ACID);
    const x = Math.round(gw * 0.29); for (let y = Math.round(gh * 0.34); y <= cy; y++) box(x, y, 2, 1, y > cy - 2 ? T.BRIDGE_A : y % 5 === 0 ? T.BRIDGE_B : T.VOID);
    for (let i = 9; i < cx - 4; i += 8) { box(i, 6, 3, 2, T.WALL); box(i + 3, 6, 2, 1, T.GATE_A); box(i + 1, cy - 8, 1, 3, T.WALL); }
  } else if (id === 'kaiju') { // a row of spines down the back, and smaller ones along the ribs
    for (let x = 6; x < cx - 3; x += 5) { box(x, cy - 1, 2, 2, T.WALL); if (x % 2) box(x + 1, Math.round(gh * 0.24), 1, 2, T.WALL); else box(x, Math.round(gh * 0.3), 1, 1, T.WALL); }
    for (let i = 0; i < gw / 14; i++) blob(at(8, cx - 6), at(4, cy - 4), 1, T.ACID);
  } else if (id === 'sink') { // blocks of rooftop joined by walkways that always stay dry
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const d = Math.hypot((x - cx) / cx, (y - cy) / cy); g[y * gw + x] = d > 0.86 ? T.LOW1 : d > 0.55 ? T.LOW2 : T.LOW3; }
    for (let x = 3; x <= cx; x += 9) for (let y = 3; y <= cy; y += 8) { box(x, y, 5, 4, T.OPEN); if (R() < 0.55) box(x + 1, y + 1, at(1, 2), 1, T.WALL); if (R() < 0.75) box(x + 5, y + 2, 4, 1, T.OPEN); if (R() < 0.75) box(x + 2, y + 4, 1, 4, T.OPEN); }
  } else if (id === 'black') {
    for (let x = 8; x < cx - 2; x += 8) for (let y = 5; y < cy; y += 7) { if (R() < 0.5) box(x, y, 5, 1, T.WALL); else box(x + 2, y - 1, 1, 4, T.WALL); if (R() < 0.4) box(x + 5, y + 2, 2, 1, T.WALL); }
  } else if (id === 'spin') { // only the still part in the middle has walls
    const q = (x, y) => Math.hypot((x - cx) / cx, (y - cy) / cy); for (let y = 0; y <= cy; y++) for (let x = 0; x <= cx; x++) { const d = q(x, y), a = Math.atan2((cy - y) / cy, (cx - x) / cx); if (d > 0.55 && d < 0.6 && Math.floor(a * 5 + 0.5) % 2) set(x, y, T.WALL); }
    for (let i = 0; i < 4; i++) { const x = at(Math.round(cx * 0.55), cx - 3), y = at(Math.round(cy * 0.55), cy - 2); if (q(x, y) < 0.5) set(x, y, T.WALL); }
  } else if (id === 'gates') {
    const x = Math.round(gw * 0.24), y = Math.round(gh * 0.27); for (const [a, b] of [[x, y], [gw - 1 - x, y], [gw - 1 - x, gh - 1 - y], [x, gh - 1 - y]]) m.gates.push([(a + 0.5) * CELL, (b + 0.5) * CELL]);
    for (let j = 0; j < Math.round(gh * 0.3); j++) box(Math.round(gw * 0.36), j, 2, 1, j % 9 > 6 ? T.OPEN : T.WALL); for (let i = 0; i < Math.round(gw * 0.2); i++) set(i + 9, cy, i % 8 > 5 ? T.OPEN : T.VOID);
  } else if (id === 'ball') {
    const put = (x, y) => { for (const [a, b] of [[x, y], [gw - 1 - x, y], [x, gh - 1 - y], [gw - 1 - x, gh - 1 - y]]) { const X = (a + 0.5) * CELL, Y = (b + 0.5) * CELL; if (!m.bumps.some((q) => Math.hypot(q[0] - X, q[1] - Y) < 7)) m.bumps.push([X, Y]); } };
    put(Math.round(gw * 0.26), Math.round(gh * 0.3)); put(Math.round(gw * 0.33), Math.round(gh * 0.16)); put(Math.round(gw * 0.2), cy); put(cx, Math.round(gh * 0.2)); if (gw > 60) put(Math.round(gw * 0.38), Math.round(gh * 0.34));
    for (const [a, b] of [[0.15, 0.26], [0.85, 0.26], [0.85, 0.74], [0.15, 0.74]]) m.flips.push([w * a, h * b, Math.sign(0.5 - a), Math.sign(0.5 - b)]);
    for (let x = Math.round(gw * 0.42); x < cx; x += 3) set(x, 2, T.WALL);
  }

  if (wild && id !== 'sink') for (let i = 0; i < gw / 5; i++) { // more ruins to hide behind, since there is so much more room
    const x = at(6, cx - 5), y = at(4, cy - 3), k = R(); if (g[y * gw + x] !== T.OPEN || (id === 'spin' && Math.hypot((x - cx) / cx, (y - cy) / cy) > 0.62)) continue; if (k < 0.4) box(x, y, at(2, 4), 1, T.WALL); else if (k < 0.8) box(x, y, 1, at(2, 4), T.WALL); else blob(x, y, 1, T.WALL); }
  const clear = (x, y, r) => { for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) < r && g[j * gw + i] !== T.RAIL) g[j * gw + i] = T.OPEN; };
  // The middle is one huge open arena, whatever the map.
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (Math.hypot((x - cx) / (gw * 0.18), (y - cy) / (gh * 0.25)) < 1 && g[y * gw + x] !== T.RAIL) g[y * gw + x] = T.OPEN;
  for (const b of m.bases) clear(b.x, b.y, 8);
  if (wild) { // creep camps: small ones near home, the big ones far from everybody
    const want = Math.round(gw / 13); for (let i = 0, k = 0; i < 400 && k < want; i++) { const x = (at(3, cx) + 0.5) * CELL, y = (at(3, cy) + 0.5) * CELL, spots = [[x, y], [w - x, y], [x, h - y], [w - x, h - y]].filter(([a, b], j, l) => l.findIndex((q) => Math.hypot(q[0] - a, q[1] - b) < 9) === j && !m.camps.some((c) => Math.hypot(c[0] - a, c[1] - b) < 17) && !m.bases.some((q) => Math.hypot(q.x - a, q.y - b) < 21) && Math.hypot(a - w / 2, b - h / 2) > 18 && !m.gates.some((q) => Math.hypot(q[0] - a, q[1] - b) < 10) && !m.rails.some((q) => Math.abs(q * CELL - b) < 7) && !(m.spin && Math.hypot((a - w / 2) / (w / 2), (b - h / 2) / (h / 2)) > 0.6)); if (!spots.length) continue; k++;
      for (const [a, b] of spots) { const d = Math.min(...m.bases.map((q) => Math.hypot(q.x - a, q.y - b))); m.camps.push([a, b, d < 38 ? 0 : d < 62 ? 1 : 2]); clear(a, b, 4.5); } } }
  for (const [x, y] of m.gates) clear(x, y, 7); for (const [x, y] of m.flips) clear(x, y, 7);
  for (const [x, y] of m.bumps) if (!m.bases.some((b) => Math.hypot(b.x - x, b.y - y) < 12)) g[(y / CELL | 0) * gw + (x / CELL | 0)] = T.WALL; m.bumps = m.bumps.filter(([x, y]) => g[(y / CELL | 0) * gw + (x / CELL | 0)] === T.WALL);
  // Nobody may be walled in, whichever way the gates stand.
  for (const t of [0, PHASE]) for (const b of m.bases) if (!reach(m, b, t)) carve(m, b);
  return m;
}

function reach(m, b, t) {
  const { gw, gh, g } = m, seen = new Uint8Array(gw * gh), goal = (gh >> 1) * gw + (gw >> 1), q = [(b.y / CELL | 0) * gw + (b.x / CELL | 0)]; seen[q[0]] = 1;
  while (q.length) { const c = q.pop(); if (c === goal) return true; const x = c % gw, y = (c / gw) | 0;
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + i, d = y + j, k = d * gw + a; if (a < 0 || d < 0 || a >= gw || d >= gh || seen[k] || blocks(g[k], t)) continue; seen[k] = 1; q.push(k); } }
  return false;
}
function carve(m, b) {
  const n = 200; for (let i = 0; i <= n; i++) { const x = (b.x + (m.w / 2 - b.x) * i / n) / CELL | 0, y = (b.y + (m.h / 2 - b.y) * i / n) / CELL | 0;
    for (const [a, c] of [[0, 0], [1, 0], [0, 1]]) { const k = (y + c) * m.gw + x + a; if (blocks(m.g[k], 0) || blocks(m.g[k], PHASE)) m.g[k] = T.OPEN; } }
}
