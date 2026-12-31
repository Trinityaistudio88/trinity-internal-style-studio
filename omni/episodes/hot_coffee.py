#!/usr/bin/env python3
"""Episode 1, "The Hot Coffee": animates the owner's three-panel storyboard with no paid service.
Soft masks move ears, brows and bodies; eyelids are painted; sound is synthesized here.
    python3 hot_coffee.py storyboard.jpg out.mp4            # full episode
    python3 hot_coffee.py storyboard.jpg out.mp4 --shot basket.mp4   # sequence 2 comes from a 10 s video clip
    python3 hot_coffee.py storyboard.jpg out.png --still 7  # one frame at 7 s, to check by eye
Coordinates are pixels of the 1600x853 storyboard."""
import math, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

FPS, W, H, K, PAD = 30, 1080, 1920, 2, 60          # K: working scale; PAD: blurred strip above and below
PANELS = [(3, 531), (539, 1061), (1070, 1598)]

def ease(t, a, b):                                  # 0 before a, 1 after b, smooth between
    x = min(max((t - a) / (b - a), 0.0), 1.0); return x * x * (3 - 2 * x)
def pulse(t, a, d):                                 # one smooth up-and-down of length d
    return math.sin(math.pi * (t - a) / d) if a < t < a + d else 0.0

class Panel:
    def __init__(self, board, i):
        x0, x1 = PANELS[i]
        self.x0 = x0
        p = board.crop((x0, 3, x1, 850)); p = p.resize((p.width * K, p.height * K), Image.LANCZOS)
        # a soft, blurred copy of the panel behind it gives the wide shots head and foot room, blended with no hard edge
        full = p.resize((p.width, p.height + 2 * PAD * K), Image.BICUBIC).filter(ImageFilter.GaussianBlur(18))
        ramp = np.ones(p.height, np.float32); ramp[:40] = np.linspace(0, 1, 40); ramp[-40:] = np.linspace(1, 0, 40)
        full.paste(p, (0, PAD * K), Image.fromarray((ramp * 255).astype(np.uint8)[:, None].repeat(p.width, 1)))
        self.im = full
    def pt(self, x, y):                             # storyboard pixel -> working pixel
        return ((x - self.x0) * K, (y - 3 + PAD) * K)

# ---- soft-mask warps: each moves only what is inside its ellipse, fading out smoothly ----
def warp(img, ops):
    a = np.asarray(img, np.float32); out = a.copy(); h, w = a.shape[:2]
    boxes = []
    for o in ops:
        cx, cy = o['c']; rx, ry = o['r']
        boxes.append((max(int(cx - rx * 1.7), 0), max(int(cy - ry * 1.7), 0), min(int(cx + rx * 1.7) + 1, w), min(int(cy + ry * 1.7) + 1, h)))
    if not ops: return img
    bx0, by0 = min(b[0] for b in boxes), min(b[1] for b in boxes); bx1, by1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    ys, xs = np.mgrid[by0:by1, bx0:bx1].astype(np.float32); sx, sy = xs.copy(), ys.copy()
    for o in ops:
        cx, cy = o['c']; rx, ry = o['r']
        m = np.exp(-(((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2) ** 3)
        px, py = o.get('pivot', o['c'])
        if 'move' in o: sx -= m * o['move'][0]; sy -= m * o['move'][1]
        if 'turn' in o:
            r = math.radians(-o['turn']); c, s = math.cos(r), math.sin(r); dx, dy = xs - px, ys - py
            sx += m * (c * dx - s * dy - dx); sy += m * (s * dx + c * dy - dy)
        if 'stretch' in o:
            fx, fy = o['stretch']; sx += m * ((xs - px) / fx - (xs - px)); sy += m * ((ys - py) / fy - (ys - py))
    sx = np.clip(sx, 0, w - 1.001); sy = np.clip(sy, 0, h - 1.001)
    ix, iy = sx.astype(np.int32), sy.astype(np.int32); fx, fy = (sx - ix)[..., None], (sy - iy)[..., None]
    out[by0:by1, bx0:bx1] = (a[iy, ix] * (1 - fx) * (1 - fy) + a[iy, ix + 1] * fx * (1 - fy)
                             + a[iy + 1, ix] * (1 - fx) * fy + a[iy + 1, ix + 1] * fx * fy)
    return Image.fromarray((out + 0.5).astype(np.uint8))

# ---- eyes: painted at 4x inside a small tile, then laid back with soft edges ----
S = 4
def tile(img, c, rx, ry):
    box = (int(c[0] - rx * 1.8), int(c[1] - ry * 2.6), int(c[0] + rx * 1.8), int(c[1] + ry * 2.6))
    t = img.crop(box).resize(((box[2] - box[0]) * S, (box[3] - box[1]) * S), Image.BICUBIC)
    return box, t, ((c[0] - box[0]) * S, (c[1] - box[1]) * S)

def open_eye(img, c, tilt, rx, ry, k, look=(0.0, 0.0), lid=(70, 38, 30), iris=(150, 80, 22), big=0.62):
    """Opens a closed eye: k 0..1. An almond with sclera, iris, pupil, glint and a dark upper lid."""
    if k <= 0.03: return img
    R, Y = rx * K, ry * K * k
    box, t, (x, y) = tile(img, c, R, ry * K)
    n = 40; us = [-1 + 2 * i / n for i in range(n + 1)]
    slope = math.tan(math.radians(tilt))
    top = [(x + u * R * S, y + (u * R * slope - Y * (1 - u * u) ** 0.8) * S) for u in us]
    bot = [(x + u * R * S, y + (u * R * slope + Y * 0.75 * (1 - u * u) ** 0.8) * S) for u in us]
    shape = Image.new('L', t.size, 0); ImageDraw.Draw(shape).polygon(top + bot[::-1], fill=255)
    eye = Image.new('RGB', t.size, (232, 205, 178)); d = ImageDraw.Draw(eye)
    d.polygon(top + [(p[0], p[1] + Y * 0.45 * S) for p in top[::-1]], fill=(188, 150, 128))   # lid shadow
    ix, iy, r = x + look[0] * R * S, y + look[1] * ry * K * S, ry * K * big * 1.25 * S
    d.ellipse((ix - r, iy - r, ix + r, iy + r), fill=(78, 36, 10)); d.ellipse((ix - r * .85, iy - r * .75, ix + r * .85, iy + r * .85), fill=iris)
    d.ellipse((ix - r * .5, iy - r * .5, ix + r * .5, iy + r * .5), fill=(22, 10, 6))
    d.ellipse((ix - r * .5, iy - r * .55, ix - r * .12, iy - r * .17), fill=(255, 250, 240))
    eye = eye.filter(ImageFilter.GaussianBlur(S * 0.7))
    t.paste(eye, (0, 0), shape.filter(ImageFilter.GaussianBlur(S * 0.8)))
    line = Image.new('L', t.size, 0); l = ImageDraw.Draw(line)
    l.line(top, fill=255, width=int(3.6 * S), joint='curve'); l.line(bot, fill=110, width=int(1.6 * S), joint='curve')
    t.paste(Image.new('RGB', t.size, lid), (0, 0), line.filter(ImageFilter.GaussianBlur(S * 0.6)))
    img.paste(t.resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS), box[:2])
    return img

def lower_lid(img, c, rx, ry, k, lid=(55, 34, 34)):
    """Brings the upper lid down over an open eye: k 0..1."""
    if k <= 0.03: return img
    R, Y = rx * K, ry * K
    box, t, (x, y) = tile(img, c, R, Y)
    eye = Image.new('L', t.size, 0); ImageDraw.Draw(eye).ellipse((x - R * S, y - Y * S, x + R * S, y + Y * S), fill=255)
    cut = y - Y * S + 2 * Y * S * k
    edge = [(x + u / 20 * R * S, cut - (1 - (u / 20) ** 2) * 0.25 * Y * S + 0.25 * Y * S) for u in range(-20, 21)]
    cover = Image.new('L', t.size, 0); ImageDraw.Draw(cover).polygon([(0, 0), (t.width, 0), (t.width, edge[-1][1])] + edge[::-1] + [(0, edge[0][1])], fill=255)
    m = np.minimum(np.asarray(eye), np.asarray(cover))
    above = img.crop((int(c[0] - R * .6), int(c[1] - Y * 2.0), int(c[0] + R * .6), int(c[1] - Y * 1.45)))
    skin = tuple(int(v) for v in np.median(np.asarray(above).reshape(-1, 3), axis=0))
    t.paste(Image.new('RGB', t.size, skin), (0, 0), Image.fromarray(m).filter(ImageFilter.GaussianBlur(S * 0.8)))
    line = Image.new('L', t.size, 0); ImageDraw.Draw(line).line(edge, fill=255, width=int(3 * S), joint='curve')
    line = Image.fromarray(np.minimum(np.asarray(line), np.asarray(eye.filter(ImageFilter.MaxFilter(9)))))
    t.paste(Image.new('RGB', t.size, lid), (0, 0), line.filter(ImageFilter.GaussianBlur(S * 0.6)))
    img.paste(t.resize((box[2] - box[0], box[3] - box[1]), Image.LANCZOS), box[:2])
    return img

def steam(img, at, t, amount):
    if amount <= 0: return img
    m = Image.new('L', (img.width // 4, img.height // 4), 0); d = ImageDraw.Draw(m)
    for i in range(9):
        a = (t * 0.38 + i / 9) % 1.0
        x = at[0] / 4 + math.sin(a * 6.5 + i * 2.1) * 7 * a; y = at[1] / 4 - a * 62; r = 2.5 + 6 * a
        d.ellipse((x - r, y - r, x + r, y + r), fill=int(95 * amount * math.sin(math.pi * a)))
    m = m.filter(ImageFilter.GaussianBlur(3.5)).resize(img.size, Image.BICUBIC)
    img.paste((255, 244, 232), (0, 0), m); return img

def shot(img, p, x, y, h):
    """Camera: a 9:16 window h storyboard pixels tall with its top left at (x, y)."""
    w = h * W / H; X, Y = p.pt(x, y)
    X = min(max(X, 0), img.width - w * K); Y = min(max(Y, 0), img.height - h * K)
    f = img.resize((W, H), Image.LANCZOS, box=(X, Y, X + w * K, Y + h * K))
    return f.filter(ImageFilter.UnsharpMask(radius=2.2, percent=70, threshold=2))

# ---- the three sequences: t is seconds from the start of the sequence ----
def seq1(p, t):
    frozen = t >= 4.8
    breathe = 0 if frozen else math.sin(t * 1.9)
    sip = ease(t, 1.6, 4.8); perk = ease(t, 3.0, 3.35); brow = ease(t, 5.3, 5.65) - 0.45 * ease(t, 8.3, 9.0)
    ops = [
        {'c': p.pt(215, 640), 'r': (150 * K, 120 * K), 'stretch': (1 + .006 * breathe, 1 + .010 * breathe)},
        {'c': p.pt(285, 450), 'r': (130 * K, 85 * K), 'move': (-3 * sip * K, -15 * sip * K)},       # mug and hands
        {'c': p.pt(159, 277), 'r': (38 * K, 19 * K), 'move': (0, -9 * brow * K)},                   # Rocco's brows
        {'c': p.pt(222, 262), 'r': (27 * K, 17 * K), 'move': (0, -11 * brow * K)},
        {'c': p.pt(380, 320), 'r': (30 * K, 38 * K), 'turn': 17 * perk - 3 * pulse(t, 7.4, .5), 'pivot': p.pt(408, 285)},   # floppy ear
        {'c': p.pt(490, 305), 'r': (36 * K, 27 * K), 'turn': -13 * perk + 6 * pulse(t, 4.8, .3), 'pivot': p.pt(455, 300)},  # wide ear
        {'c': p.pt(435, 330), 'r': (62 * K, 55 * K), 'move': (0, -5 * perk * K - 4 * pulse(t, 4.8, .25) * K), 'pivot': p.pt(435, 370)},
    ]
    im = warp(p.im, ops)
    lift = (0, -5 * perk - 4 * pulse(t, 4.8, .25))
    open_eye(im, p.pt(447 + lift[0], 315 + lift[1]), -18, 10, 8, ease(t, 3.6, 4.1), (-.15, 0), big=.8)
    o = .85 * ease(t, 5.9, 6.9) - .2 * ease(t, 8.3, 9.2); gaze = ease(t, 7.0, 7.3)
    open_eye(im, p.pt(173, 318 - 2 * brow), -13, 27, 11, o, (.15 + .4 * gaze, .1))
    open_eye(im, p.pt(236, 310 - 2 * brow), -3, 18, 9, o, (.15 + .4 * gaze, .1))
    steam(im, p.pt(318 - 3 * sip, 382 - 15 * sip), t, 1.0)
    push = 0.35 * ease(t, 0, 4.8) + 0.65 * ease(t, 5.2, 10)
    return shot(im, p, 38 + 30 * push, 3 + 45 * push, 847 - 85 * push)

def seq2(p, t):
    bounce = max(pulse(t, a, .5) for a in (0.2, 1.0, 1.8)); big = max(pulse(t, 3.4, .7), pulse(t, 4.3, .7))
    crouch = max(pulse(t, 3.1, .3), pulse(t, 4.05, .25))
    up = 1 + .11 * bounce + .17 * big - .09 * crouch + .012 * math.sin(t * 5) * (1 - ease(t, 8, 8.5))
    wob = math.sin(t * 17) * (pulse(t, 4.0, 1.4)) * 2.2
    slump = ease(t, 6.6, 7.6)
    feet = p.pt(950, 412)
    ops = [
        {'c': p.pt(950, 305), 'r': (118 * K, 108 * K), 'stretch': (1 - (up - 1) * .5, up), 'pivot': feet},
        {'c': p.pt(1030, 292), 'r': (38 * K, 44 * K), 'turn': 13 * bounce + 18 * big - 6 * crouch, 'pivot': p.pt(994, 288)},  # Bean's wide ear
        {'c': p.pt(890, 262), 'r': (36 * K, 34 * K), 'turn': -7 * bounce - 10 * big, 'pivot': p.pt(918, 262)},                # floppy ear and duck
        {'c': p.pt(948, 500), 'r': (118 * K, 90 * K), 'turn': wob, 'pivot': p.pt(948, 580)},                                  # the basket
        {'c': p.pt(672, 260), 'r': (40 * K, 20 * K), 'move': (0, (6 * slump - 5 * pulse(t, 4.6, 1.0)) * K)},
        {'c': p.pt(748, 234), 'r': (34 * K, 19 * K), 'move': (0, (5 * slump - 9 * pulse(t, 4.6, 1.0)) * K)},
        {'c': p.pt(690, 300), 'r': (110 * K, 95 * K), 'move': (0, 5 * slump * K), 'turn': 2.5 * slump, 'pivot': p.pt(690, 400)},  # head sinks on his hand
    ]
    im = warp(p.im, ops)
    k = max(pulse(t, 1.4, .45), pulse(t, 5.9, .55)) * 1.0 + .55 * slump
    lower_lid(im, p.pt(686, 301 + 5 * slump), 25, 12, min(k, 1))
    lower_lid(im, p.pt(755, 279 + 5 * slump), 22, 11, min(k, 1))
    push = ease(t, 6.6, 7.6) - ease(t, 8.6, 9.5)                  # in to the cold cup, then back to both of them
    drift = ease(t, 0, 6)
    return shot(im, p, 547 + 1 * drift, -22 + 55 * push, 900 - 95 * push)

def seq3(p, t):
    frozen = 2.4 <= t
    sip = ease(t, 0.3, 2.4); one = ease(t, 6.4, 6.85); wink = ease(t, 7.6, 8.05)
    breathe = math.sin(t * 2.1)
    ops = [
        {'c': p.pt(1183, 455), 'r': (80 * K, 75 * K), 'move': (-2 * sip * K, -20 * sip * K)},      # held mug and hand
        {'c': p.pt(1250, 225), 'r': (40 * K, 21 * K), 'move': (0, -23 * one * K), 'turn': -9 * one},  # one eyebrow
        {'c': p.pt(1171, 218), 'r': (36 * K, 19 * K), 'move': (0, (3 * one) * K)},
        {'c': p.pt(1455, 455), 'r': (80 * K, 70 * K), 'stretch': (1 + .008 * breathe, 1 - .016 * breathe), 'pivot': p.pt(1455, 540)},
        {'c': p.pt(1548, 438), 'r': (40 * K, 45 * K), 'turn': 3 * breathe + 9 * pulse(t, 2.45, .5) + 7 * wink, 'pivot': p.pt(1494, 434)},
        {'c': p.pt(1488, 512), 'r': (30 * K, 27 * K), 'stretch': (1 + .14 * pulse(t, 2.4, .35), 1 - .18 * pulse(t, 2.4, .35))},   # the duck squeaks
    ]
    im = warp(p.im, ops)
    droop = .5 * ease(t, 8.6, 9.3)
    lower_lid(im, p.pt(1167, 260), 23, 12, max(droop, pulse(t, 5.0, .45)))
    lower_lid(im, p.pt(1240, 278), 25, 12, max(droop, pulse(t, 5.0, .45)))
    open_eye(im, p.pt(1423, 454), 4, 15, 12, wink, (-.2, .05), lid=(80, 40, 22), iris=(176, 96, 24), big=.82)
    steam(im, p.pt(1183 - 2 * sip, 378 - 20 * sip), t, 0.9)
    wide = ease(t, 3.4, 4.7)                                     # tight on Rocco, then the reveal
    if wide < 1:                                                 # rack focus: Bean sharpens as she is found
        soft = im.filter(ImageFilter.GaussianBlur(9))
        m = Image.new('L', im.size, 0); X, Y = p.pt(1465, 560)
        ImageDraw.Draw(m).ellipse((X - 170 * K, Y - 220 * K, X + 170 * K, Y + 190 * K), fill=int(255 * (1 - wide)))
        im.paste(soft, (0, 0), m.filter(ImageFilter.GaussianBlur(60)))
    f = lambda a, b: a + (b - a) * wide
    return shot(im, p, f(1072, 1080), f(100, -28), f(490, 908))

def frame(panels, t):
    i = min(int(t // 10), 2); return (seq1, seq2, seq3)[i](panels[i], t - 10 * i)

# ---- sound: everything is synthesized, so there is nothing to license ----
SR = 48000
rng = np.random.default_rng(7)
def env(n, a=.01, r=.08):
    e = np.ones(n); na, nr = max(int(a * SR), 1), max(int(r * SR), 1); e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr) ** 2; return e
def tone(f0, f1, d, harm=(1, .3, .1), vib=0.0):
    n = int(d * SR); t = np.arange(n) / SR
    f = np.geomspace(f0, f1, n) * (1 + vib * np.sin(2 * np.pi * 24 * t)); ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(a * np.sin((i + 1) * ph) for i, a in enumerate(harm)) * env(n, .012, d * .55)
def noise(d, lo, hi, a=.05, r=.2):
    n = int(d * SR); x = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR)
    x *= np.exp(-((np.log(f + 1) - np.log(math.sqrt(lo * hi))) / np.log(hi / lo)) ** 4 * 6)
    y = np.fft.irfft(x, n); return y / (np.abs(y).max() + 1e-9) * env(n, a, r)
def squeak(up=1.0): return np.concatenate([tone(880 * up, 1750 * up, .13, vib=.03), np.zeros(int(.03 * SR)), tone(1300 * up, 2100 * up, .16, vib=.04)])
def giggle(): return np.concatenate([np.concatenate([tone(1100 + 90 * i, 1500 + 90 * i, .085, vib=.05), np.zeros(int(.035 * SR))]) for i in (0, 2, 1, 3, 2)])
def duck(): return np.concatenate([tone(640, 980, .16, (1, .7, .55, .4, .25)), tone(900, 520, .2, (1, .7, .55, .4, .25))])
def pluck(f, d=.9): n = int(d * SR); t = np.arange(n) / SR; return (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t)) * np.exp(-5.5 * t) * env(n, .004, .1)
def sigh(d=1.1): y = noise(d, 180, 900, d * .25, d * .6); return y + .25 * tone(130, 82, d, (1, .5, .3))
def grumble(d=.8): y = tone(95, 72, d, (1, .7, .45, .3), vib=.06); return y
def creak(d=.45): y = noise(d, 300, 1600, .03, .15); t = np.arange(len(y)) / SR; return y * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * np.cumsum(38 + 40 * t) / SR)))
def thump(): return tone(120, 55, .22, (1, .25)) + .2 * noise(.22, 80, 400, .002, .18)
def pop(): return tone(380, 1200, .07, (1,))
def bird(): return np.concatenate([tone(3100, 3900, .07, (1,)), np.zeros(int(.06 * SR)), tone(3300, 4200, .09, (1,))])

def soundtrack(path):
    mix = np.zeros(30 * SR)
    def at(t, y, g):
        i = int(t * SR); y = y[:len(mix) - i]; mix[i:i + len(y)] += y * g
    # 1: a warm, quiet morning; the motif; then silence before and after the squeak
    at(0.0, noise(4.6, 120, 500, .8, 1.2), .025); at(0.5, bird(), .05); at(2.7, bird(), .04)
    for i, (t, f) in enumerate([(0.2, 196), (1.0, 247), (1.8, 294), (2.6, 392)]): at(t, pluck(f), .16)
    at(1.7, creak(), .10); at(2.2, sigh(1.2), .16)
    at(3.15, pop(), .10); at(4.8, squeak(), .34); at(5.35, pop(), .09); at(7.45, squeak(1.15), .16); at(8.35, sigh(1.3), .22)
    # 2: rule of three, each bigger
    for t, up in ((10.2, 1.0), (11.0, 1.1), (11.8, 1.22)): at(t, pluck(392 * up, .5), .16); at(t + .45, thump(), .12)
    at(10.35, giggle(), .2); at(13.1, creak(.3), .12); at(13.4, squeak(1.1), .2); at(14.0, thump(), .24); at(14.35, squeak(1.3), .2); at(14.9, thump(), .28)
    at(14.0, creak(1.2), .14)
    for i, f in enumerate((523, 659, 784, 1047)): at(15.0 + i * .11, pluck(f, .8), .17)
    at(17.3, sigh(1.6), .26); at(18.9, pluck(147, 1.0), .2); at(19.3, pluck(110, .7), .2)
    # 3: confidence, the duck, silence, the reveal, the eyebrow
    for t, f in ((20.2, 196), (20.8, 247), (21.4, 294)): at(t, pluck(f), .17)
    at(20.6, creak(), .08); at(22.4, duck(), .36)
    at(24.3, pluck(523, 1.0), .18); at(24.55, pluck(659, 1.0), .16); at(24.8, pluck(784, 1.2), .15)
    for t in (25.2, 25.55, 26.05): at(t, pop(), .05)
    at(26.45, tone(240, 480, .3, (1, .4)), .12); at(27.65, squeak(.95), .18); at(28.6, grumble(), .22); at(29.2, pluck(196, .8), .15); at(29.35, pluck(392, .65), .12)
    mix = np.tanh(mix * 1.4)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32000).astype(np.int16).tobytes())

def frames_of(clip):                                # the clip as 30 fps frames filling 1080x1920
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', clip, '-vf', f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}', '-t', '10',
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], check=True, capture_output=True).stdout
    size = W * H * 3; out = [raw[i:i + size] for i in range(0, len(raw) - size + 1, size)]
    assert len(out) >= 9 * FPS, 'the clip must be about 10 seconds long'
    return out

def main():
    board = Image.open(sys.argv[1]).convert('RGB'); assert board.size == (1600, 853), 'this episode is set to the 1600x853 storyboard'
    panels = [Panel(board, i) for i in range(3)]; out = sys.argv[2]
    if '--still' in sys.argv:
        frame(panels, float(sys.argv[sys.argv.index('--still') + 1])).save(out); return
    wav = out + '.wav'; soundtrack(wav)
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', wav,
                           '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-14:TP=-2:LRA=11,aresample=48000',
                           '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    shots = frames_of(sys.argv[sys.argv.index('--shot') + 1]) if '--shot' in sys.argv else []
    for n in range(30 * FPS):
        k = n - 10 * FPS
        ff.stdin.write(shots[min(k, len(shots) - 1)] if shots and 0 <= k < 10 * FPS else frame(panels, n / FPS).tobytes())
    ff.stdin.close(); assert ff.wait() == 0

if __name__ == '__main__': main()
