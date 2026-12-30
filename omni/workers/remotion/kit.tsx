import React from 'react'
import { AbsoluteFill, Easing, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from 'remotion'
export const C = { obsidian: '#0A0A0A', charcoal: '#1A1714', raised: '#26211C', ivory: '#F5EFE3', dim: '#A79F92', orange: '#E86A17', gold: '#C9A24B' }
// Brand bible 1.0. C stays for the earlier Claude Skills film; new pieces use B and the headline face.
export const B = { black: '#000000', graphite: '#161616', orange: '#FF6A00', white: '#F4F3EF', smoke: '#B3B3B3' }
export const serif = 'TriSerif', sans = 'TriSans', head = 'TriHead'
const wait = delayRender('fonts')
Promise.all([new FontFace(serif, `url(${staticFile('instrument-serif-latin-400-normal.woff2')})`), new FontFace(serif, `url(${staticFile('instrument-serif-latin-400-italic.woff2')})`, { style: 'italic' }), new FontFace(head, `url(${staticFile('archivo-latin-800-normal.woff2')})`, { weight: '800' }), new FontFace(sans, `url(${staticFile('inter-latin-wght-normal.woff2')})`, { weight: '100 900' })]
  .map((f) => f.load().then((x) => document.fonts.add(x)))).then(() => continueRender(wait))
export const out = Easing.bezier(0.16, 1, 0.3, 1), inOut = Easing.bezier(0.7, 0, 0.2, 1)
export const tw = (f: number, a: number, b: number, x: number, y: number, easing = out) => interpolate(f, [a, b], [x, y], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing })
// Words rise out of a hidden line, one after another.
export const Rise: React.FC<{ text: string; at: number; until?: number; size: number; italic?: string; y: number; align?: 'left' | 'center'; still?: boolean; color?: string; x?: number; w?: number; lh?: number }> = ({ text, at, until, size, italic, y, align = 'left', still, color = C.ivory, x = 84, w = 912, lh = 1 }) => {
  const f = useCurrentFrame(); let n = 0
  return <div style={{ position: 'absolute', left: x, width: w, top: y, fontFamily: serif, fontSize: size, lineHeight: lh, letterSpacing: '-0.018em', color, textAlign: align }}>
    {text.split('\n').map((l, i) => <div key={i} style={{ whiteSpace: 'nowrap' }}>{l.split(' ').map((word, k) => {
      const d = at + n++ * 3, p = still ? 1 : tw(f, d, d + 20, 0, 1), q = until ? tw(f, until, until + 12, 0, 1, inOut) : 0
      return <span key={k} style={{ display: 'inline-block', overflow: 'hidden', padding: '0.06em 0.05em 0.16em', margin: '-0.06em -0.05em -0.16em', marginRight: '0.17em', verticalAlign: 'top' }}>
        <span style={{ display: 'inline-block', transform: `translateY(${(1 - p) * 135 - q * 135}%)`, fontStyle: italic && italic.split(' ').includes(word) ? 'italic' : 'normal' }}>{word}</span></span>
    })}</div>)}
  </div>
}
export const Stage: React.FC<{ children: React.ReactNode; light?: [number, number] }> = ({ children, light = [50, 42] }) => <AbsoluteFill style={{ background: C.obsidian }}>
  <AbsoluteFill style={{ background: `radial-gradient(75% 48% at ${light[0]}% ${light[1]}%, #2b241d 0%, ${C.charcoal} 38%, ${C.obsidian} 100%)` }} />
  {children}
  <AbsoluteFill style={{ opacity: 0.15, mixBlendMode: 'overlay' }}><svg width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter><rect width="100%" height="100%" filter="url(#g)" /></svg></AbsoluteFill>
</AbsoluteFill>
export const ink = '#1A1714', soft = '#6A6055'
export const face: React.CSSProperties = { position: 'absolute', inset: 0, borderRadius: 22, color: ink, background: 'linear-gradient(158deg, #FBF6EC 0%, #F5EFE3 45%, #E4DBCB 100%)', boxShadow: '0 60px 100px rgba(0,0,0,.62), 0 6px 16px rgba(0,0,0,.4), inset 0 2px 0 rgba(255,255,255,.75)', overflow: 'hidden' }
