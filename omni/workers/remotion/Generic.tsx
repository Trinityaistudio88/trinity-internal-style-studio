// Data-driven reel for unattended jobs. Every scene is a layout plus text; images are optional plates with a slow camera move.
import React from 'react'
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { B, head, inOut, sans, tw } from './kit'
export type Scene = { start: number; end: number; layout: string; text: string; accent?: string; items?: string[]; image?: string; pictures?: { src: string; w: number; h: number; seconds?: number }[]; fill?: boolean }
export type GenericProps = { scenes: Scene[]; images: { src: string }[]; logo?: { src: string; tone: string } | null; audio?: string }
// One orange idea per line, only when the director named it.
const Line: React.FC<{ s: Scene }> = ({ s }) => { const i = s.accent ? s.text.toLowerCase().indexOf(s.accent.toLowerCase()) : -1; return i < 0 ? <>{s.text}</> : <>{s.text.slice(0, i)}<span style={{ color: B.orange }}>{s.text.slice(i, i + s.accent!.length)}</span>{s.text.slice(i + s.accent!.length)}</> }
// A clip that is a little short is slowed down, never stretched past half speed.
const Media: React.FC<{ x: { src: string; seconds?: number }; len: number; style: React.CSSProperties }> = ({ x, len, style }) => x.seconds ? <OffthreadVideo src={x.src} muted playbackRate={Math.max(0.5, Math.min(1, x.seconds / (len / 30)))} style={style} /> : <Img src={x.src} style={style} />
// Black studio with one warm light that drifts, as the brand bible asks.
const Stage: React.FC<{ children: React.ReactNode; light: [number, number] }> = ({ children, light }) => <AbsoluteFill style={{ background: B.black }}><AbsoluteFill style={{ background: `radial-gradient(70% 40% at ${light[0]}% ${light[1]}%, #2a1407 0%, #120a05 40%, #000 100%)` }} />{children}</AbsoluteFill>
// The owner's own pictures are shown whole and in their own shape, with only a small move so the scene is alive.
const Pictures: React.FC<{ s: Scene; len: number; n: number }> = ({ s, len, n }) => {
  const f = useCurrentFrame(), p = s.pictures!, q = tw(f, len - 8, len, 0, 1, inOut), items = s.items?.slice(0, 3) ?? [], cols = p.length > 1 && p.every((x) => x.h > x.w) && p.length < 4 ? p.length : p.length === 4 ? 2 : 1, rows = Math.ceil(p.length / cols), size = Math.min(118, Math.max(70, 2100 / Math.max(10, s.text.length)))
  const W = 912, H = items.length ? 760 : 1000, gap = 20, cw = (W - gap * (cols - 1)) / cols, ch = (H - gap * (rows - 1)) / rows
  return <AbsoluteFill style={{ opacity: 1 - q }}>
    <div style={{ position: 'absolute', left: 84, right: 84, top: 270, bottom: 350, display: 'flex', flexDirection: 'column', gap: 44, justifyContent: 'center' }}>
      <div style={{ fontFamily: head, fontWeight: 800, fontSize: size * 0.88, lineHeight: 1.0, letterSpacing: '-0.035em', color: B.white, textWrap: 'balance', transform: `translateY(${n === 0 ? 0 : tw(f, 0, 18, 60, 0)}px)`, opacity: n === 0 ? 1 : tw(f, 0, 12, 0, 1) }}><Line s={s} /></div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${cw}px)`, gap, justifyContent: 'center' }}>{p.map((x, i) => { const k = Math.min(cw / x.w, ch / x.h), a = n === 0 ? 0 : 4 + i * 5; return <div key={i} style={{ display: 'grid', placeItems: 'center', opacity: n === 0 && i === 0 ? 1 : tw(f, a, a + 14, 0, 1), transform: `translateY(${n === 0 && i === 0 ? 0 : tw(f, a, a + 22, 90, 0)}px) scale(${0.965 + (f / len) * 0.035})` }}><Media x={x} len={len} style={{ width: x.w * k, height: x.h * k, borderRadius: 18, boxShadow: '0 40px 80px rgba(0,0,0,.5)' }} /></div> })}</div>
      {items.map((t, i) => { const a = 14 + i * 12; return <div key={i} style={{ paddingTop: 20, borderTop: `2px solid rgba(255,106,0,${0.45 * tw(f, a, a + 12, 0, 1)})`, fontFamily: sans, fontWeight: 480, fontSize: 42, lineHeight: 1.28, color: B.white, opacity: tw(f, a, a + 12, 0, 1) }}>{t}</div> })}
    </div></AbsoluteFill>
}
const S: React.FC<{ s: Scene; len: number; n: number }> = ({ s, len, n }) => {
  const clip = s.fill ? s.pictures?.[0] : undefined
  const f = useCurrentFrame(), q = tw(f, len - 8, len, 0, 1, inOut), size = Math.min(170, Math.max(84, 2300 / Math.max(10, s.text.length)))
  return <AbsoluteFill style={{ opacity: 1 - q }}>
    {s.image && <AbsoluteFill style={{ transform: `scale(${1.06 + (f / len) * 0.07}) translateX(${(n % 2 ? 1 : -1) * (f / len) * 14}px)` }}><Media x={clip ?? { src: s.image }} len={len} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /><AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,.05) 40%, rgba(0,0,0,.88) 84%)` }} /></AbsoluteFill>}
    <div style={{ position: 'absolute', left: 84, right: 84, ...(s.fill ? { bottom: 420 } : { top: s.items?.length ? 300 : 340 + (n % 2) * 200 }), fontFamily: head, fontWeight: 800, fontSize: size * 0.88, lineHeight: 0.99, letterSpacing: '-0.035em', color: B.white, textWrap: 'balance', transform: `translateY(${n === 0 ? 0 : tw(f, 0, 18, 70, 0)}px)`, opacity: n === 0 ? 1 : tw(f, 0, 12, 0, 1) }}><Line s={s} /></div>
    {s.items?.slice(0, 5).map((t, i) => { const a = 12 + i * Math.min(24, (len - 30) / s.items!.length); return <div key={i} style={{ position: 'absolute', left: 84, right: 84, top: 700 + i * 168, paddingTop: 26, borderTop: `2px solid rgba(255,106,0,${0.45 * tw(f, a, a + 12, 0, 1)})`, fontFamily: sans, fontWeight: 480, fontSize: 56, lineHeight: 1.2, letterSpacing: '-0.015em', color: B.white, opacity: tw(f, a, a + 12, 0, 1), transform: `translateX(${tw(f, a, a + 18, 60, 0)}px)` }}>{t}</div> })}
  </AbsoluteFill>
}
export const Generic: React.FC<GenericProps> = ({ scenes, images, logo, audio }) => { const f = useCurrentFrame(); return <Stage light={[50 + Math.sin(f / 60) * 20, 60 + Math.cos(f / 80) * 14]}>
  {scenes.map((s, i) => { const a = Math.round(s.start * 30), len = Math.round(s.end * 30) - a; return <Sequence key={i} from={a} durationInFrames={len}>{s.pictures?.length && !s.fill ? <Pictures s={s} len={len} n={i} /> : <S s={{ ...s, image: (s.fill ? s.pictures![0].src : s.image) ?? images[i % Math.max(1, images.length)]?.src }} len={len} n={i} />}</Sequence> })}
  {logo && <div style={{ position: 'absolute', left: 84, top: 150, height: 84, display: 'flex', alignItems: 'center', ...(logo.tone === 'dark' ? { background: B.white, padding: '0 20px', borderRadius: 14 } : {}) }}><Img src={logo.src} style={{ maxHeight: 64, maxWidth: 340, objectFit: 'contain' }} /></div>}
  {audio && <Audio src={staticFile(audio)} />}</Stage> }
