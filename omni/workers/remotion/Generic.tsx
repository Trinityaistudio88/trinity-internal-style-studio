// Data-driven reel for unattended jobs, finished like a film: every scene moves, cuts carry light, words rise, and one grain sits over it all.
import React from 'react'
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { B, head, inOut, sans, tw } from './kit'
import { LOOKS, LookReel } from './Looks'
type Pic = { src: string; w: number; h: number; seconds?: number }
export type Scene = { start: number; end: number; layout: string; text: string; accent?: string; items?: string[]; image?: string; pictures?: Pic[]; fill?: boolean; move?: string; film?: unknown }
export type GenericProps = { scenes: Scene[]; images: { src: string }[]; logo?: { src: string; tone: string } | null; audio?: string; look?: string }
const OUT = 7
// Words rise out of a hidden line, one after another. The accent words glow. The first scene is readable from its first frame.
const Line: React.FC<{ s: Scene; n: number; at?: number }> = ({ s, n, at = 2 }) => {
  const f = useCurrentFrame(), a = s.accent ? s.text.toLowerCase().indexOf(s.accent.toLowerCase()) : -1, z = a + (s.accent?.length ?? 0); let pos = 0
  return <>{s.text.split(/(\s+)/).map((w, i) => { const p = pos; pos += w.length; if (!w.trim()) return ' '; const hot = a >= 0 && p < z && p + w.length > a, d = at + (i / 2) * 2.4, k = n === 0 ? 1 : tw(f, d, d + 17, 0, 1)
    return <span key={i} style={{ display: 'inline-block', overflow: 'hidden', padding: '0.08em 0.06em 0.2em', margin: '-0.08em -0.06em -0.2em', verticalAlign: 'top' }}><span style={{ display: 'inline-block', transform: `translateY(${(1 - k) * 125}%) rotate(${(1 - k) * 5}deg)`, transformOrigin: '0 100%', ...(hot ? { color: B.orange, textShadow: `0 0 ${34 + Math.sin(f / 11) * 10}px rgba(255,106,0,.42)` } : {}) }}>{w}</span></span> })}</>
}
const size = (t: string) => Math.min(172, Math.max(84, 3500 / Math.max(10, t.length)))
// The longest word always fits the line.
const fit = (t: string, k = 1) => Math.min(size(t) * k, 912 / (Math.max(...t.split(/\s+/).map((w) => w.length)) * 0.62))
const H: React.FC<{ s: Scene; n: number; k?: number; style?: React.CSSProperties }> = ({ s, n, k, style }) => <div style={{ fontFamily: head, fontWeight: 800, fontSize: fit(s.text, k), lineHeight: 0.97, letterSpacing: '-0.04em', color: B.white, textWrap: 'balance', textShadow: s.fill ? '0 6px 40px rgba(0,0,0,.65)' : undefined, ...style }}><Line s={s} n={n} /></div>
// A clip that is a little short is slowed down, never stretched past half speed.
const Media: React.FC<{ x: { src: string; seconds?: number }; len: number; style: React.CSSProperties }> = ({ x, len, style }) => x.seconds ? <OffthreadVideo src={x.src} muted playbackRate={Math.max(0.5, Math.min(1, x.seconds / (len / 30)))} style={style} /> : <Img src={x.src} style={style} />
// The black studio: a warm light that drifts, a slow beam, dust in the air and a floor that catches the glow.
const DUST = Array.from({ length: 34 }, (_, i) => ({ x: (i * 387) % 1080, y: (i * 911) % 1920, r: 1.2 + (i % 5) * 0.9, v: 0.35 + (i % 7) * 0.13, o: 0.12 + (i % 4) * 0.09 }))
const Studio: React.FC = () => { const f = useCurrentFrame(), x = 50 + Math.sin(f / 70) * 22, y = 58 + Math.cos(f / 90) * 12
  return <AbsoluteFill style={{ background: B.black }}>
    <AbsoluteFill style={{ background: `radial-gradient(62% 34% at ${x}% ${y}%, #331705 0%, #150a03 46%, transparent 100%)` }} />
    <AbsoluteFill style={{ background: 'linear-gradient(100deg, transparent 38%, rgba(255,150,80,.055) 49%, rgba(255,150,80,.02) 55%, transparent 64%)', transform: `translateX(${Math.sin(f / 110) * 320}px) scale(1.6)` }} />
    <svg width="1080" height="1920" style={{ position: 'absolute' }}>{DUST.map((d, i) => <circle key={i} cx={d.x + Math.sin(f / 50 + i) * 22} cy={(((d.y - f * d.v) % 1920) + 1920) % 1920} r={d.r} fill="#FFB27A" opacity={d.o * (0.6 + 0.4 * Math.sin(f / 23 + i * 2))} />)}</svg>
  </AbsoluteFill> }
// Light that crosses the frame on a cut, then the grain and the lens edge that make everything one picture.
const Leak: React.FC<{ cuts: number[] }> = ({ cuts }) => { const f = useCurrentFrame(), c = cuts.find((c) => f >= c - 6 && f <= c + 11); if (c === undefined) return null; const k = tw(f, c - 6, c, 0, 1, inOut) * tw(f, c + 1, c + 11, 1, 0); return <AbsoluteFill style={{ mixBlendMode: 'screen', opacity: k * 0.62, background: `radial-gradient(90% 46% at ${tw(f, c - 6, c + 11, -10, 112, (t) => t)}% ${30 + (c % 5) * 10}%, #FF8A30 0%, rgba(255,90,0,.42) 38%, transparent 78%)` }} /> }
const Lens: React.FC = () => { const f = useCurrentFrame(); return <><AbsoluteFill style={{ background: 'radial-gradient(75% 62% at 50% 48%, transparent 56%, rgba(0,0,0,.5) 100%)' }} />
  <AbsoluteFill style={{ opacity: 0.13, mixBlendMode: 'overlay' }}><svg width="1300" height="2140" style={{ position: 'absolute', left: -((f * 71) % 200), top: -((f * 113) % 200) }}><filter id="gr"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter><rect width="100%" height="100%" filter="url(#gr)" /></svg></AbsoluteFill></> }
// Each scene arrives with a short push through focus and leaves the same way, so cuts feel like one camera.
const Shot: React.FC<{ len: number; n: number; last: boolean; children: React.ReactNode }> = ({ len, n, last, children }) => { const f = useCurrentFrame(), i = n === 0 ? 1 : tw(f, 0, 12, 0, 1), o = last ? 0 : tw(f, len - OUT, len, 0, 1, (t) => t * t); return <AbsoluteFill style={{ transform: `scale(${1.09 - 0.09 * i + 0.07 * o})`, filter: i < 0.98 || o > 0.02 ? `blur(${(1 - i) * 13 + o * 9}px)` : undefined, opacity: (0.35 + 0.65 * i) * (1 - o * 0.5) }}>{children}</AbsoluteFill> }
// The halo from the brand bible: one ring of light that draws itself behind the words when a scene has no picture.
const Halo: React.FC<{ n: number; len: number }> = ({ n, len }) => { const f = useCurrentFrame(), r = 430, c = 2 * Math.PI * r, k = n === 0 ? 1 : tw(f, 0, 34, 0, 1), [x, y] = [[640, 900], [820, 1180], [260, 760], [760, 620]][n % 4]
  return <svg width="1080" height="1920" style={{ position: 'absolute', overflow: 'visible' }}><defs><filter id="hb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="26" /></filter><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF6A00" /><stop offset=".55" stopColor="#FF6A00" stopOpacity=".28" /><stop offset="1" stopColor="#FF6A00" stopOpacity="0" /></linearGradient></defs>
    <g transform={`translate(${x} ${y}) rotate(${-120 + n * 70 + f * 0.35}) scale(${1 + (f / len) * 0.09})`} fill="none" stroke="url(#hg)" strokeLinecap="round" strokeDasharray={`${c * k} ${c}`}><circle r={r} strokeWidth="26" filter="url(#hb)" opacity=".75" /><circle r={r} strokeWidth="5" /></g></svg> }
const Items: React.FC<{ items: string[]; from: number; every: number; fs: number }> = ({ items, from, every, fs }) => { const f = useCurrentFrame(); return <>{items.map((t, i) => { const a = from + i * every, k = tw(f, a, a + 16, 0, 1); return <div key={i} style={{ position: 'relative', paddingTop: 26, fontFamily: sans, fontWeight: 480, fontSize: fs, lineHeight: 1.22, letterSpacing: '-0.015em', color: B.white, opacity: k, transform: `translateY(${(1 - k) * 46}px)` }}><div style={{ position: 'absolute', left: 0, top: 0, height: 2, width: `${k * 100}%`, background: `linear-gradient(90deg, ${B.orange}, rgba(255,106,0,.08))`, boxShadow: '0 0 16px rgba(255,106,0,.5)' }} />{t}</div> })}</> }
// Two frames of one shot: a single camera move runs through both while the first melts into the second behind a passing light.
const MOVE: Record<string, (k: number) => string> = { push: (k) => `scale(${1.03 + k * 0.13})`, pull: (k) => `scale(${1.16 - k * 0.13})`, left: (k) => `scale(1.12) translateX(${(0.5 - k) * -90}px)`, right: (k) => `scale(1.12) translateX(${(0.5 - k) * 90}px)`, rise: (k) => `scale(1.12) translateY(${(k - 0.5) * 130}px)`, sink: (k) => `scale(1.12) translateY(${(0.5 - k) * 130}px)`, still: (k) => `scale(${1.02 + k * 0.03})` }
const Frames: React.FC<{ s: Scene; len: number }> = ({ s, len }) => { const f = useCurrentFrame(), [a, b] = s.pictures!, k = f / Math.max(1, len - 1), m = b ? tw(f, len * 0.36, len * 0.72, 0, 1, inOut) : 0, img: React.CSSProperties = { position: 'absolute', width: '100%', height: '100%', objectFit: 'cover' }
  return <AbsoluteFill style={{ transform: (MOVE[s.move ?? ''] ?? MOVE.push)(k) }}><Img src={a.src} style={img} />{b && <Img src={b.src} style={{ ...img, opacity: m, filter: `blur(${(1 - m) * 7}px)` }} />}{b && <AbsoluteFill style={{ mixBlendMode: 'screen', opacity: Math.sin(m * Math.PI) * 0.3, background: `linear-gradient(105deg, transparent ${m * 120 - 40}%, #fff1e0 ${m * 120 - 15}%, transparent ${m * 120 + 10}%)` }} />}</AbsoluteFill> }
// The owner's own pictures are shown whole and in their own shape, with only a small move so the scene is alive.
const Pictures: React.FC<{ s: Scene; len: number; n: number }> = ({ s, len, n }) => {
  const f = useCurrentFrame(), p = s.pictures!, items = s.items?.slice(0, 3) ?? [], cols = p.length > 1 && p.every((x) => x.h > x.w) && p.length < 4 ? p.length : p.length === 4 ? 2 : 1, rows = Math.ceil(p.length / cols)
  const W = 912, Ht = items.length ? 740 : 1000, gap = 20, cw = (W - gap * (cols - 1)) / cols, ch = (Ht - gap * (rows - 1)) / rows
  return <div style={{ position: 'absolute', left: 84, right: 84, top: 250, bottom: 350, display: 'flex', flexDirection: 'column', gap: 46, justifyContent: 'center' }}>
    <H s={s} n={n} k={0.74} />
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${cw}px)`, gap, justifyContent: 'center' }}>{p.map((x, i) => { const k = Math.min(cw / x.w, ch / x.h), a = 3 + i * 5, first = n === 0 && i === 0; return <div key={i} style={{ display: 'grid', placeItems: 'center', opacity: first ? 1 : tw(f, a, a + 12, 0, 1), transform: `translateY(${first ? 0 : tw(f, a, a + 24, 120, 0)}px) scale(${0.955 + (f / len) * 0.045})` }}><Media x={x} len={len} style={{ width: x.w * k, height: x.h * k, borderRadius: 16, boxShadow: '0 50px 110px rgba(0,0,0,.7), 0 0 90px rgba(255,106,0,.16)' }} /></div> })}</div>
    {items.length > 0 && <div style={{ display: 'grid', gap: 22 }}><Items items={items} from={14} every={12} fs={42} /></div>}
  </div>
}
const S: React.FC<{ s: Scene; len: number; n: number }> = ({ s, len, n }) => {
  const f = useCurrentFrame(), clip = s.fill ? s.pictures?.[0] : undefined, items = s.items?.slice(0, 5) ?? []
  return <>
    {!s.image && <AbsoluteFill style={{ opacity: items.length ? 0.4 : 1 }}><Halo n={n} len={len} /></AbsoluteFill>}
    {clip && s.move && !clip.seconds ? <Frames s={s} len={len} /> : s.image && <AbsoluteFill style={clip?.seconds ? {} : { transform: `scale(${1.05 + (f / len) * 0.09}) translateX(${(n % 2 ? 1 : -1) * (f / len) * 16}px)` }}><Media x={clip ?? { src: s.image }} len={len} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></AbsoluteFill>}
    {s.image && <AbsoluteFill style={{ background: s.fill ? 'linear-gradient(180deg, rgba(0,0,0,.2) 0%, transparent 26%, transparent 54%, rgba(0,0,0,.86) 86%)' : 'linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,.2) 40%, rgba(0,0,0,.88) 84%)' }} />}
    <div style={{ position: 'absolute', left: 84, right: 84, ...(s.fill && !items.length ? { bottom: 326 } : { top: 230, bottom: 380, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 70 }) }}>
      {s.text && <H s={s} n={n} k={s.fill ? 0.8 : 1.08} />}
      {items.length > 0 && <div style={{ display: 'grid', gap: 40 }}><Items items={items} from={10} every={Math.min(24, (len - 30) / items.length)} fs={56} /></div>}
    </div>
  </>
}
export const Generic: React.FC<GenericProps> = ({ scenes, images, logo, audio, look }) => { const own = !!look && look in LOOKS; return <AbsoluteFill style={{ background: B.black }}>{!own && <Studio />}
  {scenes.map((s, i) => { const a = Math.round(s.start * 30), len = Math.round(s.end * 30) - a; const x = { ...s, image: (s.fill ? s.pictures![0].src : s.image) ?? images[i % Math.max(1, images.length)]?.src }; if (own) return <Sequence key={i} from={a} durationInFrames={len}><LookReel look={look!} s={x} len={len} n={i} total={scenes.length} /></Sequence>; return <Sequence key={i} from={a} durationInFrames={len}><Shot len={len} n={i} last={i === scenes.length - 1}>{s.pictures?.length && !s.fill ? <Pictures s={s} len={len} n={i} /> : <S s={x} len={len} n={i} />}</Shot></Sequence> })}
  {!own && <><Leak cuts={scenes.slice(1).map((s) => Math.round(s.start * 30))} /><Lens /></>}
  {logo && <div style={{ position: 'absolute', left: 84, top: 150, height: 84, display: 'flex', alignItems: 'center', ...(logo.tone === 'dark' ? { background: B.white, padding: '0 20px', borderRadius: 14 } : {}) }}><Img src={logo.src} style={{ maxHeight: 64, maxWidth: 340, objectFit: 'contain' }} /></div>}
  {audio && <Audio src={staticFile(audio)} />}</AbsoluteFill> }
