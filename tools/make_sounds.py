#!/usr/bin/env python3
"""Makes public/snd: one sound pack per race (voices and weapons) and one shared pack (explosions, impacts, bunker guns).
Needs: pip install "sherpa-onnx==1.13.8" soundfile scipy, ffmpeg, and the kokoro-multi-lang-v1_0 model from
https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models .   Run: python3 tools/make_sounds.py MODEL_DIR [race ...]"""
import sys, os, json, zlib, tempfile, subprocess, re, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
sys.path.insert(0, os.path.dirname(__file__)); from cast import CAST, HEROES, HEROES2, M, F, CRIES, MAYDAY, MACHINES
SR = 44100; OUT = os.path.join(os.path.dirname(__file__), '../public/snd'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1)
def T(d): return np.arange(int(SR * d)) / SR
def noise(d): return rng.standard_normal(int(SR * d))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [max(20, lo), min(hi, SR * .47)], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, SR * .47), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def env(d, a, k): t = T(d); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t * k)
def mix(*l):
    n = max(int(o * SR) + len(x) for o, x in l); y = np.zeros(n)
    for o, x in l: i = int(o * SR); y[i:i + len(x)] += x
    return y
def norm(x, p=.9): m = np.abs(x).max(); return x * p / m if m > 0 else x
def sat(x, g): return np.tanh(x * g) / np.tanh(g)
def sweep(f0, f1, d, k=None):
    t = T(d); f = f1 + (f0 - f1) * np.exp(-t * (k or 5 / d)); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def rate(x, r): # play faster or slower: changes size and pitch together
    n = int(len(x) / r); return np.interp(np.arange(n) * r, np.arange(len(x)), x)
def room(d=.6, bright=4000, early=8, wet=.3, seed=3):
    r = np.random.default_rng(seed); n = int(SR * d); ir = r.standard_normal(n) * np.exp(-np.arange(n) / SR * 6.9 / d); ir = sosfilt(butter(1, bright, 'low', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum()); e = np.zeros(n)
    for _ in range(early): e[int(r.uniform(.008, .09) * SR)] += r.uniform(.2, .6) * r.choice([-1, 1])
    return lambda x: np.concatenate([x, np.zeros(n - 1)]) + wet * fftconvolve(x, ir + e)
STREET = room(.55, 2600, 10, .34); HALL = room(1.5, 3800, 6, .42); TIN = room(.18, 5200, 14, .5); CAVE = room(1.1, 1800, 5, .4)

# ---------- weapons ----------
def blast(size=1., bright=1., crack=1., body=1., tail=1.):
    d = .42 * size ** .5 + .1; n = noise(d); t = T(d)
    snap = hp(noise(.012), 2500) * np.exp(-T(.012) * 420) * 1.6 * crack
    b = lp(n, 5200 * bright / size ** .4) * np.exp(-t * 34 / size ** .6) + .6 * lp(n, 900 / size ** .5) * np.exp(-t * 15 / size ** .7)
    thump = sweep(190 / size ** .35, 46, d, 26) * np.exp(-t * 17 / size ** .5) * 1.1 * body
    return STREET(sat(mix((0, snap), (.0008, norm(b) * 1.1 + thump)), 2.6)) if tail else sat(mix((0, snap), (.0008, norm(b) + thump)), 2.6)
def clack(f=2400, d=.03): return bp(noise(d), f * .7, f * 1.5) * np.exp(-T(d) * 130) + .4 * np.sin(2 * np.pi * f * .8 * T(d)) * np.exp(-T(d) * 160)
def ring(fs, d, k=9, r=None): t = T(d); return sum((a * np.sin(2 * np.pi * f * t + i) * np.exp(-t * k * (1 + i * .35))) for i, (f, a) in enumerate(fs))
def metal(f=620, d=.5, k=11): return ring([(f, 1), (f * 2.76, .6), (f * 5.4, .35), (f * 1.51, .3), (f * 8.9, .18)], d, k)
def whoosh(d=.22, lo=500, hi=3200, a=.45):
    n = noise(d); t = T(d) / d; e = np.sin(np.pi * np.clip(t, 0, 1) ** (a * 1.4)) ** 2; w = np.clip((t - .1) / .8, 0, 1); return norm((bp(n, lo, lo * 2.4) * (1 - w) + bp(n, hi * .5, hi) * w) * e)
def thud(f=95, d=.24): return sat(mix((0, lp(noise(.05), 1500) * np.exp(-T(.05) * 90) * .8), (0, sweep(f * 1.9, f * .6, d) * np.exp(-T(d) * 20))), 2)
def crackle(d, dens=60, f=3500):
    y = np.zeros(int(SR * d)); 
    for _ in range(int(d * dens)): i = rng.integers(0, len(y) - 400); y[i:i + 400] += rng.uniform(.2, 1) * rng.standard_normal(400) * np.exp(-np.arange(400) / rng.uniform(15, 90))
    return bp(y, f * .4, f * 2.2)
def saw(f, d): p = np.cumsum(f if isinstance(f, np.ndarray) else np.full(int(SR * d), f)) / SR; return 2 * (p % 1) - 1
def fire(d=.55, big=1.): n = noise(d); t = T(d); e = np.minimum(1, t / .04) * np.minimum(1, (d - t) / (d * .5)); r = lp(np.abs(noise(d)), 24) ; return norm((lp(n, 1100 / big) * 1.2 + bp(n, 1200, 4800) * .35) * e * (.4 + r / r.max()) + .3 * crackle(d, 70) * e)
def laser(f0=2600, f1=320, d=.2): t = T(d); return norm(mix((0, hp(noise(.01), 3000) * np.exp(-T(.01) * 500)), (0, (sweep(f0, f1, d) + .5 * sweep(f0 * 1.51, f1 * 1.49, d) + .35 * bp(noise(d), 1500, 7000)) * np.exp(-t * 11 / d * .5) * (1 + .4 * np.sin(2 * np.pi * 95 * t)))))
def zap(d=.24, f=70): t = T(d); b = saw(f * (1 + .3 * lp(noise(d), 60) * 6), d); return norm((bp(b * (rng.random(len(t)) > .25), 700, 7500) + 1.6 * crackle(d, 160, 4200)) * np.exp(-t * 9) + .3 * hp(noise(d), 5000) * np.exp(-t * 60))
def glass(d=.5, n=9, lo=2100): return norm(sum(np.concatenate([np.zeros(int(rng.uniform(0, .09) * SR)), ring([(rng.uniform(lo, lo * 3.2), 1), (rng.uniform(lo * 2, lo * 4), .5)], d, 16)])[:int(SR * d)] for _ in range(n)))
def slash(p=1., m=.5): return mix((0, whoosh(.17 / p, 900 * p, 5600 * p) * .8), (.07 / p, metal(1450 * p, .4, 13) * m), (.075 / p, hp(noise(.03), 3500) * np.exp(-T(.03) * 120) * .7))
def wet(d=.2): t = T(d); return norm(sum(sweep(rng.uniform(300, 900), rng.uniform(90, 200), d) * np.exp(-t * 24) * rng.uniform(.3, 1) for _ in range(4)) + lp(noise(d), 1500) * np.exp(-t * 26))
def seq(f, gaps): return mix(*[(g, f(i)) for i, g in enumerate(gaps)])
def weapon(k, w, r): # w weight of the unit, r a random number that belongs to it, so equal weapons still differ
    v = .86 + r * .3; z = max(.5, w) ** .5
    W = {
     'rifle': lambda: mix((0, blast(.62, 1.25 * v)), (.055, clack(2300 * v) * .22)), 'boltgun': lambda: mix((0, blast(.85, .7 * v, 1.3)), (.11, clack(1500) * .3), (.17, clack(1900) * .25)),
     'machinegun': lambda: seq(lambda i: blast(.5, 1.2 * v, 1.2, .8), [0, .075, .15]), 'autocannon': lambda: seq(lambda i: blast(1.15, .9 * v, 1, 1.2), [0, .1, .2]), 'nailgun': lambda: seq(lambda i: mix((0, clack(3000 * v, .04)), (0, hp(noise(.05), 1800) * np.exp(-T(.05) * 80) * .6), (.004, metal(2300 * v, .12, 40) * .3), (0, thud(130, .08) * .5)), [0, .09]),
     'pistol': lambda: seq(lambda i: blast(.45, 1.35 * v, 1.3, .7), [0, .13]), 'sniper': lambda: mix((0, HALL(blast(1.1, 1.5, 1.8, .8))), (.35, clack(1700) * .16), (.45, clack(2100) * .18)), 'cannon': lambda: blast(2.6 * z / 1.3, .75 * v, .9, 1.5), 'twincannon': lambda: seq(lambda i: blast(2.3, .8 * v, 1, 1.4), [0, .13]), 'tankgun': lambda: mix((0, blast(3.6, .75, 1.3, 1.6)), (0, glass(.5, 6, 2600) * .16)),
     'mortar': lambda: mix((0, sat(sweep(260 * v, 60, .3) * np.exp(-T(.3) * 12), 3)), (0, lp(noise(.12), 900) * np.exp(-T(.12) * 30) * .8), (.03, metal(380 * v, .4, 14) * .16), (.18, whoosh(.4, 500, 1700) * .16)), 'bomb': lambda: mix((0, sweep(1500 * v, 520, .3, 3) * np.linspace(.08, .22, int(SR * .3))), (.3, blast(1.9, .8 * v))), 'torpedo': lambda: mix((0, whoosh(.3, 200, 900) * .8), (0, sweep(140, 60, .3) * np.exp(-T(.3) * 9)), (.3, CAVE(blast(2.2, .5, .5, 1.6)))),
     'harpoon': lambda: mix((0, thud(140 * v, .12)), (0, hp(noise(.07), 1600) * np.exp(-T(.07) * 50) * .8), (.03, whoosh(.2, 900, 3600) * .5), (.05, crackle(.3, 90, 5200) * .35), (.2, metal(900 * v, .25, 22) * .3)), 'bow': lambda: mix((0, ring([(170 * v, 1), (344 * v, .5), (512 * v, .3)], .22, 22) * .8), (0, clack(1300, .02) * .5), (.02, whoosh(.24, 1400 * v, 5200) * .7)), 'crystalbow': lambda: mix((0, ring([(620 * v, 1), (1243, .5), (1866, .3)], .4, 12) * .5), (.02, whoosh(.2, 2200, 7000) * .5), (.16, glass(.4, 5, 2900) * .5)), 'rivet': lambda: mix((0, blast(.8, .9 * v, 1.4, .9)), (.02, metal(760 * v, .3, 18) * .4)),
     'laser': lambda: laser(3200 * v, 480, .15), 'laserburst': lambda: seq(lambda i: laser(2700 * v, 420, .12), [0, .075, .15]), 'snipelaser': lambda: HALL(mix((0, laser(4300, 180, .34)), (0, blast(.5, 1.5, 1.5, .4, 0) * .5))), 'holybolt': lambda: HALL(mix((0, blast(.9, .8, .8)), (0, metal(880, .7, 6) * .3))), 'chime': lambda: HALL(ring([(1318 * v, 1), (1975 * v, .6), (2637, .4)], .5, 9) * .7), 'prism': lambda: mix((0, laser(1900 * v, 900, .3) * .6), (0, glass(.5, 7, 2400) * .6)),
     'iceshot': lambda: mix((0, blast(.55, 1.2 * v, 1, .6) * .8), (.02, glass(.3, 5, 3100) * .45)), 'iceburst': lambda: mix((0, bp(noise(.4), 2600, 8000) * env(.4, .03, 8)), (0, glass(.45, 8, 3000) * .5)), 'iceblade': lambda: mix((0, slash(1.15 * v, .4)), (.08, glass(.3, 5, 3200) * .5)), 'glassblade': lambda: mix((0, slash(1.3, .2)), (.06, glass(.4, 9, 2700) * .8)), 'glasssmash': lambda: mix((0, thud(80, .3)), (0, glass(.8, 18, 1500))),
     'zap': lambda: zap(.22, 90 * v), 'arc': lambda: STREET(zap(.32 * z ** .3, 62 * v)), 'thunder': lambda: HALL(mix((0, zap(.35, 50)), (.02, blast(3.2, .6, 1.2, 1.4) * .9))), 'shockspear': lambda: mix((0, whoosh(.16, 700, 2600) * .7), (.09, zap(.22, 80)), (.09, metal(700, .3, 18) * .3)), 'sting': lambda: mix((0, saw(230 * v, .14) * env(.14, .02, 12) * .5), (.09, clack(3800, .05)), (.1, wet(.12) * .4)),
     'flame': lambda: fire(.6, 1 / v), 'fireball': lambda: mix((0, wet(.1) * .4), (0, fire(.4)), (.3, blast(.8, .5, .2) * .5)), 'firebreath': lambda: mix((0, fire(.95, 1.8)), (0, lp(saw(48 * v + 9 * lp(noise(.95), 12), .95), 420) * env(.95, .06, 2.2) * .5)), 'torch': lambda: mix((0, whoosh(.24, 300, 1300)), (.05, fire(.35))), 'fan': lambda: mix((0, whoosh(.16, 1100, 4200)), (.05, fire(.25, .7) * .7)),
     'minigun': lambda: seq(lambda i: blast(.48, 1.2 * v, 1.1, .7) * .9, [0, .045, .09, .135, .18]), 'railgun': lambda: HALL(mix((0, sweep(300, 2400, .16, 14) * env(.16, .05, 3) * .35), (.14, hp(noise(.02), 3000) * env(.02, .0005, 260) * 1.5), (.14, laser(5200 * v, 120, .4) * .7), (.14, blast(1.6, 1.1, 1.6, 1.2)))), 'plasma': lambda: mix((0, sat(sweep(900 * v, 180, .3, 9) * env(.3, .004, 8) + .4 * bp(noise(.3), 600, 2600) * env(.3, .01, 9), 2)), (.02, wet(.18) * .35)), 'missiles': lambda: mix(*[(g, whoosh(.3, 500 * v, 3400) * .6) for g in (0, .08, .16)], (.34, blast(1.7, .85 * v, 1, 1.2))), 'gas': lambda: mix((0, thud(170, .08) * .5), (.02, bp(noise(.5), 2200 * v, 7000) * env(.5, .06, 5)), (.05, wet(.2) * .25)), 'drill': lambda: (lambda d: sat((bp(saw(np.linspace(160, 260, int(SR * d)) * v, d), 250, 4500) + .6 * crackle(d, 190, 2600)) * env(d, .03, 3), 2.2))(.4), 'bell': lambda: HALL(mix((0, thud(90, .16) * .7), (0, ring([(392 * v, 1), (785 * v, .7), (1050 * v, .45), (1570 * v, .3), (2110 * v, .2)], 1, 3.6)))), 'whip': lambda: STREET(mix((0, whoosh(.16, 700, 4200) * .6), (.14, hp(noise(.03), 2200) * env(.03, .0004, 170) * 1.8), (.14, thud(240, .05) * .3))), 'scratch': lambda: seq(lambda i: bp(saw((np.linspace(300, 900, int(SR * .09)) if i % 2 else np.linspace(1000, 260, int(SR * .09))) * v, .09) + .5 * noise(.09)[:int(SR * .09)], 400, 4200) * env(.09, .006, 9), [0, .09, .2]), 'slashes': lambda: seq(lambda i: slash(1.25 + .12 * i, .35), [0, .07, .14, .21]),
     'katana': lambda: slash(1.2 * v, .75), 'sword': lambda: mix((0, slash(.95 * v, .8)), (.08, thud(120, .12) * .4)), 'holysword': lambda: HALL(mix((0, slash(.75, .7)), (.1, ring([(659, 1), (988, .7), (1318, .5)], .8, 5) * .4))), 'greatsword': lambda: mix((0, whoosh(.3, 300, 2200)), (.17, metal(520, .9, 6)), (.17, thud(70, .3))), 'rapier': lambda: mix((0, whoosh(.09, 2200, 7000) * .7), (.05, metal(2300 * v, .35, 13) * .5)), 'scythe': lambda: mix((0, whoosh(.3, 500, 3600)), (.16, metal(980 * v, .5, 9) * .6)), 'swords': lambda: seq(lambda i: slash(1 + .16 * i, .6), [0, .08, .15]), 'glitchblade': lambda: mix((0, slash(1.35, .5)), (.05, np.round(slash(1.1, .5) * 6) / 6 * .5)), 'shuriken': lambda: mix((0, whoosh(.13, 2600, 8200)), (.1, clack(4200, .04) * .8)), 'throw': lambda: mix((0, whoosh(.18, 1300 * v, 4600)), (.17, clack(2700, .04)), (.17, thud(160, .07) * .4)), 'cards': lambda: seq(lambda i: mix((0, hp(noise(.03), 2400) * np.exp(-T(.03) * 110)), (0, whoosh(.09, 2600, 7000) * .5)), [0, .045, .09]),
     'spear': lambda: mix((0, whoosh(.17, 500 * v, 2400)), (.11, thud(130, .1) * .7), (.11, metal(1100 * v, .25, 22) * .35)), 'lance': lambda: mix((0, lp(saw(np.linspace(70, 130, int(SR * .3)), .3), 900) * env(.3, .03, 5) * .7), (.15, metal(800, .3, 16) * .5), (.15, thud(110, .16))), 'staff': lambda: mix((0, whoosh(.17, 350, 1700)), (.12, thud(210 * v, .1)), (.12, clack(900, .04) * .7)), 'cane': lambda: mix((0, whoosh(.13, 700, 2600)), (.1, clack(1100, .05)), (.1, ring([(1760, 1), (2637, .6)], .3, 14) * .25)), 'club': lambda: mix((0, whoosh(.14, 500, 2000)), (.11, thud(260, .08)), (.11, clack(700, .05))),
     'punch': lambda: mix((0, whoosh(.12, 250, 1300) * .5), (.07, thud(100 * v / z, .2)), (.07, metal(330 * v, .25, 20) * .25)), 'hammer': lambda: mix((0, whoosh(.28, 150, 900) * .7), (.2, thud(58 * v, .45) * 1.3), (.2, metal(240 * v, .7, 8) * .4), (.21, lp(noise(.4), 700) * env(.4, .003, 10) * .6)), 'anchor': lambda: mix((0, crackle(.16, 110, 4200) * .4), (.12, metal(410 * v, .6, 9) * .6), (.12, thud(75, .25))), 'wreck': lambda: mix((0, thud(52, .5) * 1.3), (0, metal(190, .8, 7) * .5), (.02, crackle(.35, 80, 2200) * .5)), 'pincer': lambda: mix((0, lp(saw(130, .12), 1500) * env(.12, .01, 12) * .4), (.1, metal(560 * v, .35, 15) * .6), (.1, clack(1500, .05)), (.1, thud(105, .14))), 'rocksmash': lambda: mix((0, thud(55, .5) * 1.2), (0, crackle(.4, 130, 1500) * .9), (.05, fire(.4, 1.5) * .5)),
     'chainsaw': lambda: (lambda d: sat((bp(saw(np.linspace(95, 150, int(SR * d)) * v, d), 180, 5200) + .5 * bp(noise(d), 1500, 6000) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 120 * T(d))))) * env(d, .03, 2.2), 2.4))(.42), 'saw': lambda: (lambda d: sat((metal(1750 * v, d, 4) * .6 + bp(noise(d), 2200, 7500) * (.5 + .5 * np.sin(2 * np.pi * 88 * T(d)))) * env(d, .02, 6), 2))(.34), 'crunch': lambda: mix((0, lp(saw(np.linspace(60, 38, int(SR * .4)), .4), 500) * env(.4, .05, 4) * .7), (.18, crackle(.5, 150, 1700)), (.18, thud(48, .5)), (.2, metal(210, .6, 8) * .4)),
     'claw': lambda: seq(lambda i: mix((0, whoosh(.11, 900 * v, 4200) * .8), (.05, bp(noise(.06), 1500, 5500) * env(.06, .003, 60) * .8)), [0, .05, .1]), 'greatclaw': lambda: mix((0, seq(lambda i: whoosh(.2, 350, 2400), [0, .06, .12])), (.18, thud(60, .35)), (.18, bp(noise(.12), 900, 4000) * env(.12, .004, 30))), 'bite': lambda: mix((0, clack(1900 * v, .035)), (.004, clack(2500 * v, .03)), (.01, wet(.12) * .7), (.03, crackle(.08, 200, 2600) * .5)), 'spit': lambda: mix((0, bp(noise(.1), 700, 3200) * env(.1, .02, 30)), (.06, wet(.24)), (.16, hp(noise(.35), 3500) * env(.35, .05, 9) * .3)), 'squelch': lambda: mix((0, wet(.25)), (.08, wet(.3))), 'poof': lambda: mix((0, lp(noise(.35), 1400) * env(.35, .01, 11)), (0, sweep(320, 90, .2) * env(.2, .004, 16) * .5)),
     'synthstab': lambda: mix((0, sat(lp(sum(saw(f * v, .3) for f in (110, 164.8, 220.5)), 2600) * env(.3, .004, 9) / 3, 2)), (0, thud(65, .25) * .8)), 'guitar': lambda: STREET(sat(bp(sum(saw(f * v, .55) for f in (82.4, 123.5, 164.9, 165.8)), 120, 4200) * env(.55, .004, 5) / 3, 6) * .8), 'bassthump': lambda: mix((0, sat(sweep(150, 36, .6, 14) * env(.6, .003, 5), 2.6)), (0, lp(noise(.06), 2000) * env(.06, .001, 60) * .5)), 'sonicboom': lambda: HALL(mix((0, sat(sweep(130, 26, .9, 8) * env(.9, .003, 3.4), 3)), (0, blast(2, .5, 1, 1)))),
     'void': lambda: HALL(norm(bp(noise(.4), 250, 1100) * np.linspace(0, 1, int(SR * .4)) ** 2) * .6), 'whisper': lambda: HALL(bp(noise(.35), 1800, 5200) * (.5 + .5 * np.sin(2 * np.pi * 17 * T(.35))) * env(.35, .1, 5)), 'gravity': lambda: CAVE(mix((0, sweep(40, 110, .4, 4) * np.linspace(0, 1, int(SR * .4)) ** 1.5), (.4, sat(sweep(140, 28, .6) * env(.6, .002, 6), 3)))), 'wail': lambda: HALL(norm(sweep(700, 1500, .4, 6) * env(.4, .05, 6) + .5 * bp(noise(.4), 1000, 4000) * env(.4, .05, 7))), 'stasis': lambda: mix((0, sweep(180, 900, .16, 9) * env(.16, .01, 5) * .5), (.12, blast(1.3, .6, .5)), (.12, ring([(440, 1), (446, 1), (880, .4)], .5, 7) * .3)), 'tick': lambda: seq(lambda i: mix((0, clack(3100 if i % 2 else 2400, .03)), (0, ring([(2900, 1)], .1, 40) * .3)), [0, .07, .14]), 'glitch': lambda: norm(np.round(mix((0, laser(1500, 300, .1)), (.09, zap(.1, 140)), (.17, laser(600, 2400, .08))) * 5) / 5), 'mineblip': lambda: seq(lambda i: ring([(1900 + 300 * i, 1)], .06, 40), [0, .08, .16]),
    }[k](); W = rate(W, 1.12 - r * .22); W = norm(W) + (.55 * (.5 - r)) * norm(hp(W, 2600)) + .25 * (z - 1) * norm(lp(W, 300)); return fade(norm(W, .92))
def fade(x, thr=.004):
    i = np.nonzero(np.abs(x) > thr)[0]; x = x[:i[-1] + 1] if len(i) else x; n = min(len(x), int(.012 * SR)); x[-n:] *= np.linspace(1, 0, n); return x

# ---------- animals ----------
def throat(f, d, form, rough=.4, breath=.25, sub=.3): # a vocal cord and a mouth
    n = int(SR * d); f = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(f)), f); j = lp(noise(d), 22); j /= np.abs(j).max(); fast = lp(noise(d), 90); fast /= np.abs(fast).max(); f = f * (1 + .1 * j + .11 * rough * fast); p = np.cumsum(f) / SR
    g = (p % 1) ** 2.2 * 2 - .6 + sub * (((p / 2) % 1) * 2 - 1); g = np.diff(g, prepend=0) * 6 + g * .5; s = g * (1 - rough * .6 * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(28 + 9 * j) / SR))) + breath * noise(d) * (1 + np.abs(j)); y = np.zeros(n); w = np.linspace(0, 1, n)
    for (a, b, q, amp) in form: y += amp * (bp(s, a * (1 - q), a * (1 + q)) * (1 - w) + bp(s, b * (1 - q), b * (1 + q)) * w)
    return norm(y)
def arch(d, a=.12, r=.45): t = T(d) / d; return np.clip(t / a, 0, 1) ** .7 * np.clip((1 - t) / r, 0, 1) ** 1.1
def animal(kind, z, i): # i = 0 calls, 1 moves, 2 attacks
    a = [1, .94, 1.14][i] * z; d = [1, .6, .8][i]
    if kind in ('growl', 'ghoul', 'metalgrowl', 'chirpgrowl'): d = d * .85 / z ** .5; y = throat(np.array([78, 96, 88, 62]) * a, d, [(420 * z, 620 * z, .35, 1), (1050 * z, 1300 * z, .25, .6), (2500 * z, 2300 * z, .2, .3)], .85, .5) * arch(d); y = sat(y, 2.2)
    elif kind == 'roar': d = d * 1.25; y = sat(throat(np.array([90, 170, 150, 80]) * a, d, [(500 * z, 850 * z, .4, 1), (1200 * z, 1500 * z, .3, .7), (2700 * z, 2500 * z, .25, .35)], .7, .7, .5) * arch(d, .1, .6), 3); y = CAVE(y)
    elif kind == 'grunt': y = np.concatenate([throat(np.array([95, 130, 80]) * a, .2, [(380, 520, .3, 1), (900, 1100, .3, .5)], .8, .6) * arch(.2), np.zeros(1500)] * [2, 1, 3][i])
    elif kind in ('screech', 'shriek', 'caw'): h = {'screech': 1, 'shriek': .8, 'caw': .42}[kind]; d = d * .75; y = sat(throat(np.array([900, 1650, 1500, 1000]) * a * h, d, [(1700 * z * h ** .3, 2300 * z * h ** .3, .3, 1), (3600 * z, 3900 * z, .25, .8), (5600, 5200, .2, .4)], .6, .55, .12) * arch(d, .06, .5), 2.4); y = np.concatenate([y, np.zeros(2000), y[:len(y) // 2] * .8]) if kind == 'caw' else HALL(y)
    elif kind == 'squeaks': y = mix(*[(rng.uniform(0, .45 * d), norm(sweep(rng.uniform(3600, 5600), rng.uniform(2300, 3400), .07) * arch(.07) + .2 * hp(noise(.07), 4000) * arch(.07)) * rng.uniform(.3, 1)) for _ in range(9)]); y = mix((0, y), (0, norm(lp(noise(.5), 500) * (.5 + .5 * np.sin(2 * np.pi * 21 * T(.5)))) * .3))
    elif kind == 'chitter': n = int(16 * d); y = mix(*[(j * .034 / z + rng.uniform(0, .008), clack(rng.uniform(1700, 3400) * z, .03) * rng.uniform(.4, 1)) for j in range(n)]); h = .5 * d; y = mix((0, norm(y)), (.05, throat(np.array([150, 240, 180]) * a, h, [(1900 * z, 2500 * z, .3, 1), (3900, 3600, .3, .7)], 1, 1.2) * arch(h) * .6))
    elif kind == 'buzz': d *= .6; y = bp(saw((205 + 40 * np.sin(np.linspace(0, 6, int(SR * d)))) * a, d), 300, 5000) * arch(d, .15, .4); y = sat(norm(y), 1.6)
    elif kind == 'queen': d *= 1.1; y = mix((0, sat(throat(np.array([120, 420, 380, 140]), d, [(900, 1500, .35, 1), (2600, 3300, .3, .8)], .9, .8) * arch(d), 2.5)), (0, norm(bp(saw(118 * a, d), 200, 3000)) * arch(d) * .35)); y = CAVE(y)
    elif kind == 'hoot': y = mix(*[(o, HALL(norm((sweep(430 * a, 370 * a, .24) + .15 * lp(noise(.24), 900)) * arch(.24, .2, .5))) * .9) for o in ([0, .32, .52] if i == 0 else [0] if i == 1 else [0, .2])]); y = mix((0, y), (0, seq(lambda j: clack(3000, .02) * .3, [0, .08, .16, .24])))
    elif kind == 'whale': d *= 2; y = HALL(norm(throat(np.array([[70, 160, 95], [90, 70, 130], [150, 240, 60]][i], float), d, [(260, 420, .4, 1), (700, 900, .3, .4)], .15, .12, .5) * arch(d, .25, .5)))
    elif kind == 'eel': d *= .8; y = mix((0, norm(bp(noise(d), 2500, 7500) * arch(d, .1, .5))), (0, zap(.3, 45) * .5), (0, throat(np.array([210, 330, 160]), d, [(1300, 900, .3, 1)], .9, .8) * arch(d) * .5))
    elif kind == 'bubble': y = CAVE(mix(*[(rng.uniform(0, .5 * d), sweep(rng.uniform(260, 700), rng.uniform(800, 1500), .06, 30) * arch(.06) * rng.uniform(.3, 1)) for _ in range(11)]))
    elif kind == 'squish': y = mix(*[(j * .11 / z, rate(wet(.2), z) * rng.uniform(.6, 1)) for j in range([3, 2, 4][i])], (0, throat(np.array([230, 420, 260]) * a, .4, [(700 * z, 1500 * z, .3, 1)], .4, .3) * arch(.4) * .6))
    elif kind == 'singing': d *= 1.1; b = [523, 659, 784][i]; y = HALL(norm(sum(np.sin(2 * np.pi * np.cumsum(b * m * (1 + .006 * np.sin(2 * np.pi * 5 * T(d)))) / SR) * q for m, q in ((1, 1), (1.5, .5), (2.01, .4), (3.02, .2))) * arch(d, .3, .5)))
    if kind == 'metalgrowl': y = TIN(y) + 0; y = sat(norm(y) * (1 + .5 * np.sin(2 * np.pi * 310 * T(len(y) / SR + 1)[:len(y)])), 2.5)
    if kind == 'ghoul': y = HALL(rate(y, .9))
    return fade(norm(y, .92))

# ---------- how each race's people sound ----------
def radio(x, lo=420, hi=3300, g=2.2): y = sat(norm(bp(x, lo, hi, 3)), g); y = y + .012 * bp(rng.standard_normal(len(y)), lo, hi)[:len(y)]; c = bp(noise(.035), 900, 3000) * .16; return np.concatenate([c, y, np.zeros(400), c * .8])
def beast(x, f=31, a=.45, g=1.9): n = len(x); j = lp(rng.standard_normal(n), 14); j /= np.abs(j).max() + 1e-9; e = lp(np.abs(x), 18); r = lp(rng.standard_normal(n), 420) * e / (e.max() + 1e-9); return sat(norm(norm(x) * (1 - a * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(f + 8 * j) / SR))) + .3 * norm(r)), g)
def low(x, m=.5): return norm(norm(x) + m * norm(lp(np.interp(np.arange(len(x)) * 1.0, np.arange(len(x)), x), 260)))
def double(x, r=.97, dly=.018, g=.6): return mix((0, norm(x)), (dly, norm(rate(x, r)) * g))
def bare(x): return TIN(x) * 1.0
SMALL = room(.22, 5000, 7, .2)
FX = {'atom': lambda x: radio(x, 300, 3000, 1.8), 'grave': lambda x: HALL(double(beast(x, 24, .3, 1.5), .93, .03, .55)), 'drak': lambda x: CAVE(low(beast(x, 29, .4, 1.8))), 'hex': lambda x: radio(x, 500, 3900, 1.5), 'saint': lambda x: HALL(x), 'gutter': lambda x: SMALL(sat(norm(x), 1.7)), 'shogun': lambda x: SMALL(low(x, .3)), 'nomad': lambda x: radio(x, 260, 4200, 1.7), 'circus': lambda x: room(.5, 4200, 9, .3)(x), 'deep': lambda x: TIN(low(lp(x, 2700), .4)), 'volt': lambda x: mix((0, norm(x)), (0, crackle(len(x) / SR + .001, 40, 5000) * .22), (.012, norm(bp(x, 900, 6000)) * .35)), 'glass': lambda x: mix((0, HALL(hp(x, 180))), (.02, HALL(norm(rate(x, 1.0) * np.sin(2 * np.pi * 1200 * np.arange(len(x)) / SR))) * .07)), 'rust': lambda x: TIN(low(beast(x, 37, .32, 1.8))), 'cryo': lambda x: radio(x, 350, 5200, 1.3), 'bass': lambda x: mix((0, low(norm(x), .7)), (.16, norm(x) * .28), (.32, norm(x) * .12)), 'pyre': lambda x: SMALL(sat(norm(low(x, .4)), 2.2)), 'null': lambda x: HALL(double(x, .9, .04, .7)), 'ghost': lambda x: radio(x, 300, 4800, 1.4), 'spore': lambda x: mix((0, norm(x)), (0, norm(wet(.3)) * .22), (.02, norm(beast(x, 17, .5, 1.3)) * .5)), 'mirage': lambda x: mix((0, SMALL(norm(x))), (.11, norm(rate(x, 1.03)) * .25), (.22, norm(rate(x, .97)) * .12)), 'chrono': lambda x: mix((0, norm(HALL(x[::-1])[::-1]) * .28), (1.0, SMALL(norm(x)))), 'blood': lambda x: SMALL(low(beast(x, 33, .45, 2.3))), 'vanta': lambda x: HALL(low(x, .25)) , 'howl': lambda x: SMALL(low(beast(x, 27, .42, 2.0))), 'chitin': lambda x: x}

def wreckage(w): z = w ** .5; return mix((0, blast(1.9 * z, .8, .9, 1.3)), (.06, crackle(.5 * z, 110, 2300) * .5), (.1, metal(rng.uniform(260, 620), .6, 9) * .35), (.24, metal(rng.uniform(500, 1100), .4, 14) * .25), (.33, metal(rng.uniform(700, 1500), .3, 18) * .2))
def body_drop(w): return mix((0, thud(120 / w ** .5, .16)), (.07, thud(90 / w ** .5, .14) * .5), (0, lp(noise(.12), 900) * env(.12, .003, 30) * .4))
def animal_death(kind, z): x = animal(kind, z * 1.05, 2); n = len(x); r = np.linspace(1.12, .55, int(n * 1.15)); i = np.cumsum(r); y = np.interp(i[i < n], np.arange(n), x); return y * np.linspace(1, .25, len(y)) ** .8
def death(race, who, body, w, cry): # cry: the spoken part, already treated, or None
    if body == 'crystal' or (race, body) == ('glass', 'manta'): base = mix((0, glass(.8, 16, 1700)), (0, thud(140, .12) * .5))
    elif body == 'energy': base = mix((0, zap(.35, 110)), (.1, sweep(1800, 90, .4) * env(.4, .01, 8) * .5))
    elif body == 'cloud': base = mix((0, zap(.2, 160)), (.12, np.round(laser(1800, 120, .35) * 4) / 4 * .7))
    elif body in ('shroom', 'hydra', 'jelly'): base = mix((0, wet(.35)), (.05, wet(.3)), (0, body_drop(w) * .6), (.03, lp(noise(.4), 1300) * env(.4, .02, 9) * .3))
    elif body == 'rock': base = mix((0, thud(55, .5)), (0, crackle(.7, 140, 1400)), (.05, fire(.5) * .4))
    elif body == 'ghost': base = HALL(norm(bp(noise(.6), 400, 2600) * np.linspace(1, 0, int(SR * .6)) ** 2)) * .6
    elif body in MACHINES: base = wreckage(w)
    else: base = body_drop(w)
    if not isinstance(who, str): return level(mix((0, norm(animal_death(*who))), (.22, norm(base) * .55)), .16)
    machine = body in MACHINES; return level(mix((0, norm(cry) * (.6 if machine else 1)), ((min(.45, len(cry) / SR * .6) if machine else max(0, len(cry) / SR * .55)), norm(base) * (1 if machine else .55))), .17)
def load_tts(d, only=()):
    import sherpa_onnx as so
    if not d.endswith('/'): d += '/'
    base = np.fromfile(d + 'voices.bin', dtype=np.float32).reshape(-1, 510, 256); people = [(r, i, u[0]) for r, l in CAST.items() for i, u in [*enumerate(l), ('h', HEROES[r]), ('i', HEROES2[r][0]), ('j', HEROES2[r][1])] if isinstance(u[0], str) and (not only or r in only)]; ids = {**M, **F}; packs = []
    for s in range(0, len(people), 54): # blended actors, 54 to a file
        v = base.copy(); mp = {}
        for n, (r, i, spec) in enumerate(people[s:s + 54]): who, w = spec.split()[0].split(':'); a, b = who.split('+'); w = float(w); v[n] = base[ids[a]] * w + base[ids[b]] * (1 - w); mp[(r, i)] = n
        f = tempfile.mktemp('.bin'); v.tofile(f); packs.append((f, mp))
    cache = {}
    def tts(r, i, text, speed):
        for f, mp in packs:
            if (r, i) in mp:
                if f not in cache: cache.clear(); cache[f] = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=so.OfflineTtsKokoroModelConfig(model=d + 'model.onnx', voices=f, tokens=d + 'tokens.txt', data_dir=d + 'espeak-ng-data', dict_dir=d + 'dict', lexicon=d + 'lexicon-us-en.txt,' + d + 'lexicon-zh.txt'), num_threads=2)))
                a = cache[f].generate(text, sid=mp[(r, i)], speed=speed); return np.array(a.samples, dtype=float), a.sample_rate
    return tts
def trim(x, sr, thr=.012):
    i = np.nonzero(np.abs(x) > thr * np.abs(x).max())[0]; return x[max(0, i[0] - int(.01 * sr)):i[-1] + int(.06 * sr)]
def level(x, target=.17):
    x = norm(x, 1); k = int(.05 * SR); e = np.sqrt(np.convolve(x ** 2, np.ones(k) / k, 'same')); r = np.sqrt((x[e > e.max() * .2] ** 2).mean()); return np.tanh(x * min(6, target / r) * 1.05) * .95
def write(name, clips):
    y = []; at = 0; idx = {}
    for k, x in clips: idx[k] = [round(at / SR, 4), round(len(x) / SR, 4)]; pad = np.zeros(int(.09 * SR)); y += [x, pad]; at += len(x) + len(pad)
    w = tempfile.mktemp('.wav'); sf.write(w, np.concatenate(y), SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', '-write_xing', '1', f'{OUT}/{name}.mp3'], check=True); os.remove(w); return idx
if __name__ == '__main__':
    only = sys.argv[2:]; tts = load_tts(sys.argv[1], only); js = json.load(open(OUT + '/index.json')) if os.path.exists(OUT + '/index.json') else {}; dry = os.environ.get('DRY')
    src = open(os.path.join(os.path.dirname(__file__), '../src/races.js')).read(); weights = [float(m) for m in re.findall(r"^\s+\['[^']+', '[MRF]', ([\d.]+),", src, re.M)]; assert len(weights) == 250; bodies = re.findall(r"^\s+\['[^']+', '[MRF]', [\d.]+, '\w+', '(\w+)'", src, re.M); assert len(bodies) == 250; hb = dict(re.findall(r"^  (\w+): \['(?:[^'\\]|\\.)+', '[MRF]', '\w+', '(\w+)'", src, re.M)); assert len(hb) == 25; cn = 0; order = list(re.findall(r"\{ id: '(\w+)', name", src))
    for ri, race in enumerate(order):
        if only and race not in only: continue
        clips = []; extra = [] # extra: the second and third heroes get a small pack of their own, race + '2'
        for i, (who, gun, lines) in enumerate(CAST[race] if not os.environ.get('NEW_HEROES') else []):
            seed = zlib.crc32(f'{race}{i}'.encode()); rng = np.random.default_rng(seed)
            for j, k in enumerate('sma'):
                if lines: _, sp, size = who.split(); sp, size = float(sp), float(size); x, sr = tts(race, i, lines[j], sp / size ** .8); x = trim(x, sr); 
                if lines and dry: sf.write(f'{dry}/{race}{i}{k}.wav', x, sr)
                if lines: x = resample_poly(x, 147, 80) if sr == 24000 else x; x = rate(x, size); x = level(hp(FX[race](x), 70)); x = fade(x)
                else: x = level(animal(who[0], who[1], j), .15)
                clips.append((f'{i}{k}', x))
            body = bodies[ri * 10 + i]; w = weights[ri * 10 + i]; cry = None
            if lines: pool = MAYDAY if body in MACHINES else CRIES; x, sr = tts(race, i, pool[(ri * 5 + i * 7) % len(pool)], 1.12 * sp / size ** .8); cry = rate(resample_poly(trim(x, sr), 147, 80), size); cry = hp((lambda q: q)(FX[race](cry) if race not in ('chrono',) else SMALL(cry)), 70)[:int(1.15 * SR)]; cry[-4000:] *= np.linspace(1, 0, 4000)
            clips.append((f'{i}d', fade(death(race, who, body, w, cry))))
            clips.append((f'{i}g', weapon(gun, weights[ri * 10 + i], (seed % 997) / 997)))
        for hi, (H, (spec, gun, lines)) in enumerate(zip('hij', [HEROES[race], *HEROES2[race]])):
            if os.environ.get('NEW_HEROES') and not hi: continue
            rng = np.random.default_rng(700 + ri + 50 * hi); _, sp, size = spec.split(); sp, size = float(sp), float(size)
            for j, k in enumerate('smau'):
                x, sr = tts(race, H, lines[j], sp / size ** .8); x = trim(x, sr); 
                if dry: sf.write(f'{dry}/{race}{H}{k}.wav', x, sr)
                x = rate(resample_poly(x, 147, 80), size); (extra if hi else clips).append((f'{H}{k}', fade(level(hp(FX[race](x), 70), .19))))
            x, sr = tts(race, H, ['I will return.', 'This is not the end!', 'Remember my name.', 'I was... magnificent.', 'You only delay me.'][(ri + hi) % 5], sp / size ** .8); cry = SMALL(rate(resample_poly(trim(x, sr), 147, 80), size)); (extra if hi else clips).append((H + 'd', fade(level(mix((0, norm(cry)), (len(cry) / SR * .7, norm(HALL(blast(3, .7, .8, 1.5))) * .8)), .18)))); (extra if hi else clips).append((H + 'g', weapon(gun, 2.5, ((ri + hi * 7) * 53 % 100) / 100)))
        js[race + '2'] = write(race + '2', extra)
        if os.environ.get('NEW_HEROES'): json.dump(js, open(OUT + '/index.json', 'w'), separators=(',', ':')); print(race + '2', flush=True); continue
        rng = np.random.default_rng(900 + ri); big = weapon(CAST[race][9][1], 4, (ri * 37 % 100) / 100); clips.append(('p', fade(norm(mix((0, whoosh(.5, 120, 1800) * .5), (.3, HALL(rate(big, .6))), (.3, blast(3, .6, .7, 1.7) * .7)), .95))))
        js[race] = write(race, clips); json.dump(js, open(OUT + '/index.json', 'w'), separators=(',', ':')); print(race, round(sum(len(c[1]) for c in clips) / SR, 1), 's', flush=True)
    if not only or 'fx' in only:
        rng = np.random.default_rng(5); C = [('boom0', HALL(blast(3.2, .7, .8, 1.6))), ('boom1', HALL(blast(4.2, .55, .7, 1.8))), ('boom2', STREET(mix((0, blast(2.4, .9, 1, 1.4)), (.05, crackle(.6, 90, 2400) * .5)))), ('nuke', mix((0, hp(noise(.05), 2000) * env(.05, .001, 60)), (.02, HALL(sat(lp(noise(4), 420) * env(4, .05, 1.1) * 5 + sweep(70, 22, 4, 1.5) * env(4, .02, 1), 2))), (.3, lp(noise(3), 1600) * env(3, .3, 1.6) * .5))), ('hit0', mix((0, thud(150, .12)), (0, wet(.1) * .3))), ('hit1', mix((0, clack(1500, .04)), (0, metal(700, .2, 24) * .5), (0, thud(170, .08) * .5))), ('hit2', bp(noise(.09), 500, 2600) * env(.09, .002, 45)),
          ('gun', blast(1.4, .9, 1.1, 1.2)), ('homing', mix((0, whoosh(.35, 500, 2600)), (.3, blast(1, .9)))), ('chain', HALL(mix((0, zap(.4, 52)), (0, blast(1.2, .9, 1.4, .8) * .5)))), ('beam', mix((0, laser(900, 760, .42)), (0, glass(.4, 5, 2600) * .3))), ('grind', sat(norm(crackle(.4, 170, 1900) + lp(saw(62, .4), 700) * .5) * env(.4, .02, 4), 2.4)), ('frost', mix((0, blast(1.3, .8, .7)), (.03, glass(.5, 9, 2700) * .5))), ('sonic', HALL(sat(sweep(150, 30, .8, 9) * env(.8, .003, 4), 3))), ('flame', fire(.8, 1.4)), ('acid', mix((0, thud(120, .15) * .6), (.03, wet(.3)), (.3, hp(noise(.6), 3200) * env(.6, .05, 6) * .4))), ('down', None), ('bhit0', mix((0, thud(90, .2)), (0, metal(330, .3, 16) * .4), (0, crackle(.15, 200, 2600) * .4))), ('bhit1', mix((0, thud(75, .22)), (0, metal(470, .3, 18) * .35), (0, crackle(.2, 160, 1800) * .5))), ('load', mix((0, clack(900, .05)), (.12, metal(260, .5, 10) * .7), (.12, thud(80, .2)))), ('train', None)]
        t = T(1.6); horn = sum(saw(f, 1.6) for f in (233, 277, 349, 415)); C[-1] = ('train', HALL(sat(lp(norm(horn), 1900) * np.clip(t / .05, 0, 1) * np.clip((1.6 - t) / .3, 0, 1), 1.6)))
        fall = mix((0, blast(3.4, .7, 1, 1.6)), (.28, blast(2.4, .8, 1, 1.3) * .8), (.55, blast(3, .6, .8, 1.5) * .9), (.9, blast(4.4, .5, .7, 1.9)), (.2, sat(lp(saw(np.linspace(75, 38, int(SR * 1.6)), 1.6), 600) * arch(1.6, .3, .5), 3) * .35), (.95, crackle(2, 120, 1500) * np.exp(-T(2) * 1.6)[:len(crackle(2, 1))] * .7), (1.2, metal(180, 1.2, 4) * .3), (1.5, metal(420, .7, 8) * .22), (1.9, metal(690, .5, 11) * .16))
        C = [(k, HALL(fall) if k == 'down' else v) for k, v in C]; js['fx'] = write('fx', [(k, fade(norm(v, .95))) for k, v in C])
    json.dump(js, open(OUT + '/index.json', 'w'), separators=(',', ':'))
