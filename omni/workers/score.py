"""Original score and effects, synthesised from scratch, so there is nothing to license. usage: score.py timeline.json out.wav  |  score.py --generic SECONDS [--cuts 3,6.5,9] out.wav"""
import json, sys, wave
import numpy as np
SR = 48000; rng = np.random.default_rng(7)
C = [float(x) for x in sys.argv[sys.argv.index("--cuts") + 1].split(",") if x] if "--cuts" in sys.argv else None
if sys.argv[1] == "--generic": T = None; dur = float(sys.argv[2])
else: T = json.load(open(sys.argv[1])); dur = T["frames"] / T["fps"]
N = int(dur * SR); L = np.zeros(N + SR * 4); R = np.zeros(N + SR * 4)
def put(x, t, g=1.0, pan=0.0):
    i = max(0, int(t * SR)); x = x[: len(L) - i]; L[i:i+len(x)] += x * g * (1 - max(0, pan)); R[i:i+len(x)] += x * g * (1 + min(0, pan))
def tt(d): return np.arange(int(d * SR)) / SR
def lp(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (f / fc) ** 4) ** .5, len(x))
def bp(x, a, b):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < a) | (f > b)] = 0; return np.fft.irfft(X, len(x))
def key(f, d=1.8, br=1.0):
    t = tt(d); return sum(np.sin(2*np.pi*f*k*t*(1+.0004*k*k)) * np.exp(-t*(2.2+1.5*k)) * br**k / k**1.5 for k in range(1, 7)) * np.minimum(1, t / .004)
def pad(f, d):
    t = tt(d); e = np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / 1.2)
    return lp(sum(np.sin(2*np.pi*f*c*t + rng.random()*6) for c in (1, 1.003, .997, 2.001)) * e, 900)
def kick(): t = tt(.35); return np.sin(2*np.pi*(46*t + 5*(1-np.exp(-t*34)))) * np.exp(-t*11)
def thud(): t = tt(.3); return np.sin(2*np.pi*(70*t+2.4*(1-np.exp(-t*50))))*np.exp(-t*18) + bp(rng.normal(size=len(t)), 500, 3800)*np.exp(-t*60)*.7
def whoosh(d=.55): t = tt(d); return bp(rng.normal(size=len(t)), 300, 4200) * np.sin(np.pi*t/d)**3
def tick(): t = tt(.03); return bp(rng.normal(size=len(t)), 1800, 7500) * np.exp(-t*260)
def hat(): t = tt(.05); return bp(rng.normal(size=len(t)), 6500, 13000) * np.exp(-t*90)
def boom(): t = tt(2.6); return np.sin(2*np.pi*(34*t + 3.2*(1-np.exp(-t*16)))) * np.exp(-t*1.7) + lp(rng.normal(size=len(t)), 220) * np.exp(-t*5) * .8
def riser(d): t = tt(d); return (bp(rng.normal(size=len(t)), 500, 6000) * .5 + np.sin(2*np.pi*(110*t + 70*t*t/d)) * .18) * (t / d) ** 3
def drone(f, d):
    t = tt(d); e = np.minimum(1, t / 2) * np.minimum(1, (d - t) / 1.5); return lp(sum(np.sin(2*np.pi*f*c*t + rng.random()*6) / c for c in (1, 1.004, 2, 3.003, 4)) * e * (1 + .25*np.sin(2*np.pi*.11*t)), 420)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
B = 60 / 96; chords = [(45, 57, 60, 64, 71), (41, 57, 60, 65, 69), (48, 55, 60, 64, 67), (43, 55, 59, 62, 69)]
bar = 4 * B; nb = int(np.ceil(dur / bar))
for b in range(nb):
    c = chords[b % 4]; t0 = b * bar
    for m in c[1:]: put(pad(hz(m), bar + 1.2), t0, .035, rng.uniform(-.5, .5))
    put(pad(hz(c[0]), bar + .8), t0, .09)
    for i in range(0, 8, 1 if C is None else 2):
        if t0 + i*B/2 < dur - 1.5: put(key(hz(c[1 + (i * 3 + b) % 4] + 12), br=.8), t0 + i * B / 2, .10 if i % 2 else .16, .35 * (-1) ** i)
    if C is None and b >= (2 if T else 1):
        for i in range(4):
            if t0 + i*B < dur - 2: put(kick(), t0 + i * B, .34 if i % 2 == 0 else .2); put(hat(), t0 + (i + .5) * B, .07, .3)
if T:
    s = lambda f: f / T["fps"]
    for i, d in enumerate(T["drops"]): put(thud(), s(d), .5 + i * .05, (-1) ** i * .25)
    for k in ("once", "inside", "drawer", "steps", "payoff"): put(whoosh(), s(T[k][0]) - .28, .26)
    put(thud(), s(T["flip"] + 14), .5)
    n = 0; f = T["typeStart"]
    while f < T["typeStart"] + 175 / T["typeRate"]: put(tick(), s(f), rng.uniform(.12, .22), .2); f += rng.uniform(2, 3.4)
    for i in range(4): put(key(hz(76 + [0, 2, 4, 7][i]), .7, .5), s(T["scan"][0] + 8 + i * 13.9), .08, -.6 + i * .2)
    for m in (64, 71, 76): put(key(hz(m), 2.2), s(T["pick"]), .2)
    for i, f in enumerate(T["step"]): put(key(hz([69, 71, 76][i]), 1.6), s(f), .22); put(whoosh(.4), s(f) - .2, .16)
    put(tick(), s(T["step"][0] + 20), .7); put(thud(), s(T["step"][1] + 44), .3)
    for m in (69, 76): put(key(hz(m), 1.4), s(T["step"][2] + 42), .16)
# Film score: a low drone, a slow heartbeat, a breath of air into every cut and one big rise before the turn.
if C is not None:
    put(drone(hz(33), dur), 0, .16); put(boom(), 0, .5); big = max((c for c in C if c <= dur * .72), default=None)
    for i in range(int(dur / (2 * B))):
        if i * 2 * B > 1.5 and i * 2 * B < dur - 2: put(kick(), i * 2 * B, .3); put(kick(), i * 2 * B + .27, .16)
    for i, c in enumerate(C): put(whoosh(.8), c - .5, .3, (-1) ** i * .3); put(boom(), c, .75 if c == big else .3); put(key(hz(81 + (i % 3) * 3), 2.6, .4), c + .04, .07, .4)
    if big: put(riser(min(2.2, big)), big - min(2.2, big), .34)
for m in (57, 60, 64, 69, 76): put(key(hz(m), 3), dur - 2.4, .14)
x = np.stack([L[:N], R[:N]]); d = int(.19 * SR); y = x.copy()
for k, g in ((1, .22), (2, .1), (3, .05)): y[:, k*d:] += x[::-1, :-k*d] * g
e = np.ones(N); q = int(.7 * SR); e[-q:] = np.linspace(1, 0, q) ** 1.4; y = np.tanh(y * 1.1) * e; y /= np.abs(y).max() * 1.15
w = wave.open(sys.argv[-1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y.T * 32767).astype("<i2").tobytes()); w.close()
