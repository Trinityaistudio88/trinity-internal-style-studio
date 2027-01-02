// What every reel template shares: words that rise, light, grain and a few measures.
import React from 'react'
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion'
import { B, head, inOut, tw } from './kit'
export type TemplateProps = { id: string; seconds: number; words: string[]; pics: string[]; items?: string[]; bits?: string[]; logo?: string; tone?: string; ratio?: number; audio?: string }
export type P = TemplateProps
export type Css = React.CSSProperties
export const PAPER = '#F4F3EF', INK = '#0A0A0A', lin = (t: number) => t
export const abs = (s: Css): Css => ({ position: 'absolute', ...s })
export const cover: Css = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' }
export const big = (size: number, s: Css = {}): Css => ({ fontFamily: head, fontWeight: 800, fontSize: size, lineHeight: 0.92, letterSpacing: '-0.045em', wordSpacing: '0.09em', ...s })
// The size at which the longest line of capitals still fits the width.
export const fit = (lines: string[], w: number, max: number) => Math.min(max, w / (Math.max(...lines.map((l) => l.length)) * 0.72))
export const Up: React.FC<{ children: React.ReactNode; at: number; d?: number; style?: Css }> = ({ children, at, d = 16, style }) => { const f = useCurrentFrame(), k = at <= 0 ? 1 : tw(f, at, at + d, 0, 1)
  return <div style={{ overflow: 'hidden', padding: '0.05em 0.05em 0.14em', margin: '-0.05em -0.05em -0.14em', ...style }}><div style={{ transform: `translateY(${(1 - k) * 112}%)` }}>{children}</div></div> }
export const Logo: React.FC<{ src?: string; at?: number; size?: number; style?: Css }> = ({ src, at = 0, size = 92, style }) => { const f = useCurrentFrame(); return src ? <Img src={src} style={{ height: size, opacity: at ? tw(f, at, at + 14, 0, 1) : 1, ...style }} /> : null }
export const Edge = () => <AbsoluteFill style={{ background: 'radial-gradient(80% 66% at 50% 48%, transparent 55%, rgba(0,0,0,.45) 100%)' }} />
// A slow band of light across a photograph, and fine grain that changes every frame, so stills read as filmed.
export const Sweep: React.FC<{ from: number; len: number; o?: number }> = ({ from, len, o = 0.5 }) => { const f = useCurrentFrame(), x = tw(f, from, from + len, -40, 140, lin); return f < from || f > from + len ? null : <AbsoluteFill style={{ mixBlendMode: 'soft-light', opacity: o, background: `linear-gradient(108deg, transparent ${x - 20}%, #fff1dc ${x}%, transparent ${x + 20}%)` }} /> }
export const Grain = () => { const f = useCurrentFrame(); return <AbsoluteFill style={{ opacity: 0.07, mixBlendMode: 'overlay' }}><svg width="1080" height="1920"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={f % 12} /><feColorMatrix type="saturate" values="0" /></filter><rect width="1080" height="1920" filter="url(#grain)" /></svg></AbsoluteFill> }
export const Bits: React.FC<{ src: string[]; n: number; paint: (i: number, f: number) => { x: number; y: number; s: number; r: number; o?: number; blur?: number } }> = ({ src, n, paint }) => { const f = useCurrentFrame()
  return <>{Array.from({ length: src.length ? n : 0 }, (_, i) => { const q = paint(i, f); return <Img key={i} src={src[i % src.length]} style={abs({ left: q.x, top: q.y, width: q.s, height: q.s, marginLeft: -q.s / 2, marginTop: -q.s / 2, objectFit: 'contain', transform: `rotate(${q.r}deg)`, opacity: q.o ?? 1, filter: q.blur ? `blur(${q.blur}px)` : undefined })} /> })}</> }

export const lum = (c = '#000000') => { const n = parseInt(c.slice(1), 16); return (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 }
export const pop = (g: number) => 0.1 * Math.pow(0.72, g)
