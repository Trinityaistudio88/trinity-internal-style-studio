"""Cartoon music and effects from numbers, so there is nothing to license. usage: toon_sound.py out.wav < {"seconds":12,"mood":"playful","seed":1,"sounds":[{"at":1.2,"kind":"boing"}]}
The music is exactly as long as the video and its echoes wrap round to the start, so a looping video has no gap."""
import json, sys, wave
import numpy as np
P = json.load(sys.stdin); SR = 48000; D = float(P["seconds"]); N = int(D * SR); rng = np.random.default_rng(int(P.get("seed", 1)))
M = np.zeros((2, N)); F = np.zeros((2, N))
def tt(d): return np.arange(int(d * SR)) / SR
def bp(x, a, b):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[(f < a) | (f > b)] = 0; return np.fft.irfft(X, len(x))
def noise(d): return rng.normal(size=int(d * SR))
def put(B, x, t, g=1.0, pan=0.0, wrap=True):
    i = np.arange(len(x)) + int(t * SR)
    if wrap: i = i % N
    else: k = i < N; i = i[k]; x = x[k]
    np.add.at(B[0], i, x * g * (1 - max(0, pan))); np.add.at(B[1], i, x * g * (1 + min(0, pan)))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def sweep(f, amp): return np.sin(2 * np.pi * np.cumsum(f) / SR) * amp
def pluck(m, d=.5):
    t = tt(d); f = hz(m); return sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (7 + 4 * k)) / k ** 1.3 for k in range(1, 6)) * np.minimum(1, t / .003)
def bass(m, d=.42): t = tt(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 6) * np.minimum(1, t / .005)
def bell(m, d=1.2): t = tt(d); f = hz(m); return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 6)) * np.exp(-t * 3.5)
def pad(m, d): t = tt(d); e = np.minimum(1, t / .4) * np.minimum(1, (d - t) / .4); return sum(np.sin(2 * np.pi * hz(m) * c * t) for c in (1, 1.004, .996)) * e / 3
def shaker(): return bp(noise(.06), 5000, 12000) * np.exp(-tt(.06) * 70)
def tom(f=110): t = tt(.35); return sweep(f * (1 + .8 * np.exp(-t * 30)), np.exp(-t * 11))
# Effects
def boing(): t = tt(.75); return sweep(170 + 110 * np.exp(-t * 3) * (1 + .5 * np.sin(2 * np.pi * 13 * t)), np.exp(-t * 4.5)) + .4 * sweep(340 + 220 * np.exp(-t * 3) * (1 + .5 * np.sin(2 * np.pi * 13 * t)), np.exp(-t * 6))
def pop(): t = tt(.12); return sweep(300 + 900 * (t / .12) ** .6, np.exp(-t * 34)) + bp(noise(.12), 1500, 7000) * np.exp(-t * 90) * .5
def whoosh(): d = .5; t = tt(d); return bp(noise(d), 350, 4500) * np.sin(np.pi * t / d) ** 2.5 * 1.4
def splat(): t = tt(.4); return bp(noise(.4), 150, 2600) * np.exp(-t * 14) * 1.3 + sweep(160 * np.exp(-t * 7) + 50, np.exp(-t * 10))
def squeak(): t = tt(.22); return sweep(1100 + 700 * np.sin(np.pi * t / .22) + 40 * np.sin(2 * np.pi * 45 * t), np.sin(np.pi * t / .22) ** .7) * .5
def thud(): t = tt(.4); return sweep(75 + 120 * np.exp(-t * 45), np.exp(-t * 11)) * 1.3 + bp(noise(.4), 200, 1800) * np.exp(-t * 45) * .6
def sparkle(): x = np.zeros(int(1.4 * SR)); [x.__setitem__(slice(int(i * .06 * SR), int(i * .06 * SR) + len(b)), x[int(i * .06 * SR):int(i * .06 * SR) + len(b)] + b * .4) for i, b in enumerate(bell(m, .8) for m in (84, 88, 91, 96, 100, 103))]; return x
def gulp(): t = tt(.3); return sweep(190 + 260 * np.clip((t - .1) / .2, 0, 1) ** 2 - 60 * np.sin(np.pi * np.clip(t / .1, 0, 1)), np.sin(np.pi * t / .3) ** .6)
def sizzle(): d = 1.1; t = tt(d); return bp(noise(d), 3000, 11000) * np.minimum(1, t / .05) * np.exp(-t * 2.4) * (.7 + .3 * np.sin(2 * np.pi * 31 * t)) * .8
def slide_up(): d = .6; t = tt(d); return sweep(350 * 2 ** (1.8 * t / d) + 12 * np.sin(2 * np.pi * 7 * t), np.sin(np.pi * t / d) ** .5) * .55
def slide_down(): d = .7; t = tt(d); return sweep(1200 * 2 ** (-1.9 * t / d) + 12 * np.sin(2 * np.pi * 7 * t), np.sin(np.pi * t / d) ** .5) * .55
def drum(): x = np.zeros(int(.75 * SR)); [x.__setitem__(slice(int(a * SR), int(a * SR) + len(tom(f))), x[int(a * SR):int(a * SR) + len(tom(f))] + tom(f)) for a, f in ((0, 150), (.14, 150), (.32, 95))]; return x
FX = dict(boing=boing, pop=pop, whoosh=whoosh, splat=splat, squeak=squeak, thud=thud, sparkle=sparkle, gulp=gulp, sizzle=sizzle, slide_up=slide_up, slide_down=slide_down, drum=drum)
# Music: whole bars only. 4 beats a bar, tempo chosen so the bars fill the video exactly.
mood = P.get("mood", "playful"); bpm = dict(playful=120, sneaky=100, sweet=90, epic=130)[mood]
bars = max(2, round(D * bpm / 240)); bars += bars % 2; B = D / bars / 4; root = 60 + int(rng.integers(-3, 4))
major, minor = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 11]; scale = minor if mood in ("sneaky", "epic") else major
prog = [[0, 3, 4, 0], [0, 5, 3, 4], [0, 1, 4, 0], [0, 4, 5, 3]][int(rng.integers(0, 4))]
note = lambda k: root + scale[k % 7] + 12 * (k // 7)
motif = [int(x) for x in rng.choice([0, 2, 4, 5, 7, 9], 8)]; rest = rng.random(8) < (.5 if mood == "sneaky" else .28); rest[0] = False
for b in range(bars):
    c = prog[b % 4] if b < bars - 1 else 4; t0 = b * 4 * B; chord = [c, c + 2, c + 4]
    if mood in ("sweet", "epic"): [put(M, pad(note(k) - (0 if mood == "sweet" else 12), 4 * B + .4), t0, .07) for k in chord]
    for i in range(4):
        put(M, bass(note(c if i % 2 == 0 else c + 4) - 24), t0 + i * B, .42)
        if mood != "sweet":
            [put(M, pluck(note(k), .3), t0 + (i + .5) * B, .10, .25) for k in chord]; put(M, shaker(), t0 + (i + .5) * B, .10, -.3)
        if mood == "epic": put(M, tom(80), t0 + i * B, .3)
    for i in range(8):
        if rest[i] or (b % 4 == 3 and i > 5): continue
        n = note(motif[i] + (c if b % 2 else 0)) + 12; put(M, bell(n, .9) if mood == "sweet" else pluck(n, .45), t0 + (i + (.12 if i % 2 else 0)) * B / 2, .20 if mood == "sweet" else .26, .2 * (-1) ** i)
for s in P.get("sounds", []): put(F, FX[s["kind"]](), max(0, float(s["at"])), .8, float(rng.uniform(-.2, .2)), wrap=False)
# The music steps back under each effect.
env = np.convolve(np.abs(F).max(0)[::480], np.hanning(24) / 12, "same"); duck = 1 / (1 + 2.2 * np.interp(np.arange(N), np.arange(len(env)) * 480, env))
def room(X):  # short echoes that wrap round
    Y = X.copy()
    for ms, g in ((31, .16), (47, .11), (83, .07)): Y += np.roll(X[::-1], int(ms * SR / 1000), 1) * g
    return Y
y = np.tanh(room(M) * duck * .8 + F * .9); y /= max(1e-6, np.abs(y).max()) * 1.12
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y.T * 32767).astype("<i2").tobytes()); w.close()
