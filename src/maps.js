// Twelve maps. Each one is generated for the number of bunkers in the match, so it grows with the party.
// Cells are 2 x 2 metres. Everything that moves (gates, bridges, trains) depends only on the match clock,
// so the TV and every phone agree without sending it over the network.

export const CELL = 2;
export const T = { OPEN: 0, WALL: 1, VOID: 2, ACID: 3, GATE_A: 4, BRIDGE_A: 5, RAIL: 6, GATE_B: 7, BRIDGE_B: 8 };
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
];

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const phaseAt = (t) => Math.floor(t / PHASE) % 2;
export function blocks(c, t) { // does this cell stop someone on foot?
  if (c === T.WALL || c === T.VOID) return true;
  if (c === T.GATE_A || c === T.BRIDGE_A) return phaseAt(t) === 1;
  if (c === T.GATE_B || c === T.BRIDGE_B) return phaseAt(t) === 0;
  return false;
}
export const TRAIN = { every: 27, speed: 46, len: 26, warn: 3 };
export function trainAt(m, i, t) { // { x0, x1, dir } while a train is on row i, { warn } just before
  const k = (t + 9 * i + 6) % TRAIN.every, dir = i % 2 ? -1 : 1, run = (m.w + TRAIN.len) / TRAIN.speed;
  if (k > TRAIN.every - TRAIN.warn) return { warn: 1, dir };
  if (k > run) return null;
  const head = k * TRAIN.speed; return dir > 0 ? { x0: head - TRAIN.len, x1: head, dir } : { x0: m.w - head, x1: m.w - head + TRAIN.len, dir };
}

export const mapFor = (n) => MAPS.filter((m) => m.max >= n);

// Layouts are drawn on a coarse grid, then every cell becomes four, so the maps are huge but the walls stay chunky.
export function makeMap(id, n, seed = 1) {
  const s = layout(id, n, seed), gw = s.gw * 2, gh = s.gh * 2, g = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = s.g[(y >> 1) * s.gw + (x >> 1)]; g[y * gw + x] = v === T.RAIL && y & 1 ? T.OPEN : v; }
  return { ...s, gw, gh, g, w: s.w * 2, h: s.h * 2, bases: s.bases.map((b) => ({ x: b.x * 2, y: b.y * 2 })), rails: s.rails.map((y) => y * 2), pulse: s.pulse ? 18 : 0 };
}
function layout(id, n, seed) {
  const def = MAPS.find((m) => m.id === id) || MAPS[0], R = rng(seed * 7919 + 13), e = Math.max(n, def.min);
  const gw = Math.round(40 + 4.7 * e) | 1, gh = Math.round(gw * 0.57) | 1, w = gw * CELL, h = gh * CELL;
  const g = new Uint8Array(gw * gh), cx = gw >> 1, cy = gh >> 1;
  const m = { id, name: def.name, theme: def.theme, w, h, gw, gh, g, bases: [], rails: [], pulse: 0, meteors: 0 };

  // Bunkers sit evenly round the edge.
  const pts = [], A = w / 2 - 7, B = h / 2 - 7, p = id === 'ring' ? 0.8 : 0.5; let len = 0;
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
  }

  const clear = (x, y, r) => { for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y) < r && g[j * gw + i] !== T.RAIL) g[j * gw + i] = T.OPEN; };
  // The middle is one huge open arena, whatever the map.
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (Math.hypot((x - cx) / (gw * 0.18), (y - cy) / (gh * 0.25)) < 1 && g[y * gw + x] !== T.RAIL) g[y * gw + x] = T.OPEN;
  for (const b of m.bases) clear(b.x, b.y, 8);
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
