// Data-driven reel for unattended jobs. Every scene is a layout plus text; images are optional plates with a slow camera move.
import React from 'react'
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { C, Stage, inOut, sans, serif, tw } from './kit'
export type Scene = { start: number; end: number; layout: string; text: string; items?: string[]; image?: string }
export type GenericProps = { scenes: Scene[]; images: { src: string }[]; audio?: string }
const S: React.FC<{ s: Scene; len: number; n: number }> = ({ s, len, n }) => {
  const f = useCurrentFrame(), q = tw(f, len - 8, len, 0, 1, inOut), size = Math.min(170, Math.max(84, 2300 / Math.max(10, s.text.length)))
  return <AbsoluteFill style={{ opacity: 1 - q }}>
    {s.image && <AbsoluteFill style={{ transform: `scale(${1.06 + (f / len) * 0.07}) translateX(${(n % 2 ? 1 : -1) * (f / len) * 14}px)` }}><Img src={s.image} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /><AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(10,10,10,.82) 0%, rgba(10,10,10,.15) 45%, rgba(10,10,10,.75) 100%)` }} /></AbsoluteFill>}
    <div style={{ position: 'absolute', left: 84, right: 84, top: s.items?.length ? 270 : 300 + (n % 2) * 240, fontFamily: serif, fontSize: size, lineHeight: 1.02, letterSpacing: '-0.018em', color: C.ivory, textWrap: 'balance', transform: `translateY(${n === 0 ? 0 : tw(f, 0, 18, 70, 0)}px)`, opacity: n === 0 ? 1 : tw(f, 0, 12, 0, 1) }}>{s.text}</div>
    {s.items?.slice(0, 5).map((t, i) => { const a = 12 + i * Math.min(24, (len - 30) / s.items!.length); return <div key={i} style={{ position: 'absolute', left: 84, right: 84, top: 760 + i * 146, paddingTop: 26, borderTop: `2px solid rgba(201,162,75,${0.45 * tw(f, a, a + 12, 0, 1)})`, fontFamily: sans, fontWeight: 480, fontSize: 46, lineHeight: 1.3, color: C.ivory, opacity: tw(f, a, a + 12, 0, 1), transform: `translateX(${tw(f, a, a + 18, 60, 0)}px)` }}>{t}</div> })}
  </AbsoluteFill>
}
export const Generic: React.FC<GenericProps> = ({ scenes, images, audio }) => { const f = useCurrentFrame(); return <Stage light={[50 + Math.sin(f / 60) * 20, 60 + Math.cos(f / 80) * 14]}>
  {scenes.map((s, i) => { const a = Math.round(s.start * 30), len = Math.round(s.end * 30) - a; return <Sequence key={i} from={a} durationInFrames={len}><S s={{ ...s, image: s.image ?? images[i % Math.max(1, images.length)]?.src }} len={len} n={i} /></Sequence> })}
  {audio && <Audio src={staticFile(audio)} />}</Stage> }
