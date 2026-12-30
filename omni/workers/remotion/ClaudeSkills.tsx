import React from 'react'
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from 'remotion'
import T from './timeline.json'
import { C, Rise, Stage, face, ink, inOut, sans, serif, soft, tw } from './kit'
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], LEAN = [-5, 3.5, -2.5, 4.5, -1.2], OFF = [[-22, 30], [20, -4], [-14, -28], [16, -52], [0, -76]]
const ASK = 'Short sentences.\nNo jargon.\nEnd with one clear ask.'
const FILE = ['---', 'name: brand-voice', 'description: Use when writing', '  posts or emails for our brand', '---', '1. Keep sentences short.', '2. Skip the jargon.', '3. End with one clear ask.']
const NAMES = ['meeting-notes', 'invoice-check', 'weekly-report', 'brand-voice', 'slide-builder', 'client-brief', 'data-cleanup']
const WHEN = ['after a call', 'before invoicing', 'every Friday', 'writing posts or emails', 'making a deck', 'a new client starts', 'cleaning a messy sheet']
// The finished Skill, drawn the same way every time it appears.
export const SkillFace: React.FC<{ rows?: React.ReactNode }> = ({ rows }) => <div style={{ padding: '46px 58px' }}><div style={{ fontFamily: sans, fontWeight: 560, fontSize: 38, color: soft, display: 'flex', alignItems: 'center', gap: 16 }}><span style={{ width: 14, height: 34, borderRadius: 4, background: C.orange }} />Skill</div>
  <div style={{ fontFamily: serif, fontSize: 150, lineHeight: 1, color: ink, letterSpacing: '-0.02em', marginTop: 8 }}>brand-voice</div>{rows ?? <div style={{ fontFamily: sans, fontWeight: 480, fontSize: 48, lineHeight: 1.36, color: ink, marginTop: 28 }}>Short sentences. No jargon.<br />End with one clear ask.</div>}</div>

const Note: React.FC<{ day: string }> = ({ day }) => <div style={face}><div style={{ padding: '50px 58px' }}>
  <div style={{ fontFamily: sans, fontWeight: 500, fontSize: 38, color: soft }}>{day}</div>
  <div style={{ fontFamily: sans, fontWeight: 480, fontSize: 70, lineHeight: 1.3, color: ink, marginTop: 26, whiteSpace: 'pre' }}>{ASK}</div></div></div>

const Hook: React.FC = () => {
  const f = useCurrentFrame()
  if (f >= T.flip + 14) return null
  return <><Rise still text={'You keep\nteaching Claude\nthe same thing.'} italic="same" at={0} until={T.once[0] - 1} size={136} y={262} />
    <div style={{ position: 'absolute', left: 100, top: 880, width: 880, height: 500, perspective: 1800 }}>{DAYS.map((d, i) => {
      const at = T.drops[i], p = i === 0 ? tw(f, -14, 6, 0, 1) : tw(f, at - 9, at + 3, 0, 1, inOut), hit = f >= at + 2 ? Math.exp(-(f - at - 2) / 5) * Math.sin((f - at) * 0.9) : 0
      const g = tw(f, T.collapse, T.collapse + 20, 1, 0, inOut), turn = tw(f, T.flip - 6, T.flip + 14, 0, 90, inOut)
      if (p <= 0) return null
      return <div key={d} style={{ position: 'absolute', inset: 0, opacity: Math.min(1, p * 3), transform: `translate(${OFF[i][0] * g}px, ${OFF[i][1] * g + (1 - p) * 1150}px) rotateY(${turn}deg) rotate(${(LEAN[i] + hit * 1.4) * g + (1 - p) * 14}deg) scale(${1 + (1 - p) * 0.28})` }}><Note day={d} /></div>
    })}</div></>
}
// One card carries the story: it is the Skill in "once" and "inside", and it comes back at the end.
const SkillCard: React.FC = () => {
  const f = useCurrentFrame(), a = T.flip + 14, z = T.inside[1]
  if (f < a || f >= z - 4) return null
  const open = tw(f, T.inside[0] - 4, T.inside[0] + 24, 0, 1, inOut), turn = tw(f, a, a + 18, -90, 0), leave = tw(f, z - 22, z - 4, 0, 1, inOut)
  const typed = Math.max(0, (f - T.typeStart) * T.typeRate); let used = 0
  const hl = tw(f, 252, 276, 0, 1)
  return <div style={{ position: 'absolute', left: 84, top: 880 - 170 * open, width: 912, height: 500 + 250 * open, perspective: 1800 }}>
    <div style={{ ...face, transform: `rotateY(${turn}deg) translateY(${leave * 1300}px)` }}>
      <div style={{ position: 'absolute', inset: 0, opacity: tw(f, T.inside[0] - 4, T.inside[0] + 3, 1, 0) }}><SkillFace /></div>
      <div style={{ position: 'absolute', inset: 0, opacity: tw(f, T.inside[0] + 3, T.inside[0] + 13, 0, 1) }}>
        <div style={{ height: 92, borderBottom: '2px solid rgba(26,23,20,.16)', display: 'flex', alignItems: 'center', paddingLeft: 52, fontFamily: sans, fontWeight: 550, fontSize: 38, color: ink }}>SKILL.md</div>
        <div style={{ fontFamily: sans, fontWeight: 460, padding: '34px 52px', fontSize: 48, lineHeight: 1.5, color: ink, whiteSpace: 'pre' }}>{FILE.map((l, i) => {
          const n = Math.max(0, Math.min(l.length, Math.floor(typed - used))); used += l.length; const cur = typed < used && n > 0, k = i === 2 ? 13 : i === 3 ? 2 : l.length, shown = l.slice(0, n)
          return <div key={i} style={{ height: '1.5em', color: l === '---' ? soft : ink }}>{shown.slice(0, k)}<span style={{ backgroundImage: `linear-gradient(${C.orange}, ${C.orange})`, backgroundRepeat: 'no-repeat', backgroundPosition: '0 96%', backgroundSize: `${hl * 100}% 6px`, paddingBottom: 6 }}>{shown.slice(k)}</span>{cur && <span style={{ display: 'inline-block', width: '0.12em', height: '1em', marginLeft: 4, background: soft, verticalAlign: '-0.12em' }} />}</div>
        })}</div></div></div></div>
}
const Labels: React.FC = () => {
  const f = useCurrentFrame()
  return <><Rise text={'Teach it once.'} italic="once." at={T.once[0] + 5} until={T.inside[0] - 2} size={158} y={330} /><Rise text={'That is a Skill.'} at={T.flip + 6} until={T.inside[0] - 2} size={158} y={490} />
    {[['A name.', 204, 0], ['When to use it.', 226, 1], ['The steps.', 256, 2]].map(([t, at, i]) => <Rise key={i as number} text={t as string} italic={i === 1 ? 'When to use it.' : undefined} at={at as number} until={T.inside[1] - 16} size={118} y={252 + (i as number) * 124} />)}</>
}
const Drawer: React.FC = () => {
  const f = useCurrentFrame(), a = T.drawer[0], z = T.drawer[1]
  if (f < a - 8 || f > z + 10) return null
  const inn = tw(f, a - 8, a + 22, 0, 1), go = tw(f, z - 10, z + 8, 0, 1, inOut), scan = tw(f, T.scan[0], T.scan[1], -0.6, 3, (x) => x), pick = tw(f, T.pick, T.pick + 26, 0, 1)
  const req = 'Write Friday’s post', n = Math.max(0, Math.min(req.length, Math.floor((f - a - 14) * 0.7)))
  return <AbsoluteFill style={{ transform: `translateX(${go * -1080}px)` }}><Rise text={'Claude reads\nthe labels.'} italic="labels." at={a + 2} until={T.pick - 10} size={136} y={262} /><Rise text={'It opens only\nthe one it needs.'} italic="one" at={T.pick + 2} size={136} y={262} />
    <div style={{ position: 'absolute', left: 84, top: 606, height: 104, padding: '0 44px', borderRadius: 52, border: '1px solid rgba(245,239,227,.3)', background: 'rgba(245,239,227,.07)', display: 'flex', alignItems: 'center', fontFamily: sans, fontWeight: 480, fontSize: 42, color: C.ivory, opacity: tw(f, a + 8, a + 18, 0, 1) }}>{req.slice(0, n)}{n < req.length && <span style={{ width: 4, height: 46, marginLeft: 4, background: C.gold }} />}</div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 724, height: 800, perspective: 1500, perspectiveOrigin: '50% 12%', opacity: Math.min(1, inn * 2) }}><div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `translateY(${(1 - inn) * 700}px)` }}>
      {NAMES.map((name, i) => { const me = name === 'brand-voice', near = Math.max(0, 1 - Math.abs(scan - i) * 1.1) * (f < T.pick + 10 ? 1 : 0), up = me ? pick : 0, behind = i < 3 ? pick : 0
        return <div key={name} style={{ position: 'absolute', left: 110, top: 70 + i * 88, width: 860, height: me ? 420 : 178, zIndex: i, transform: `translateZ(${-430 + i * 72 + up * 60}px) translateY(${-near * 22 - up * 236 + behind * 90}px) rotateX(${-9 + up * 7}deg)` }}>
          <div style={{ ...face, zIndex: 0 }}>
            <div style={{ position: 'absolute', left: 44, top: 22, fontFamily: sans, fontWeight: 560, right: 44, fontSize: 44, color: ink, display: 'flex', alignItems: 'center', gap: 22 }}>{me && <span style={{ width: 16 * up, height: 38, borderRadius: 4, background: C.orange, marginRight: up ? 0 : -22 }} />}{name}<span style={{ marginLeft: 'auto', whiteSpace: 'nowrap', fontWeight: 500, fontSize: 37, color: ink }}>{WHEN[i]}</span></div>
            <div style={{ position: 'absolute', inset: 0, background: '#2b1d10', opacity: me && up ? 0 : Math.max(0, 0.3 - i * 0.03 + pick * 0.22 - near * 0.4) }} />{me && <div style={{ fontFamily: sans, fontWeight: 460, position: 'absolute', left: 82, top: 100, fontSize: 46, lineHeight: 1.45, color: ink, opacity: up, whiteSpace: 'pre' }}>{'1. Keep sentences short.\n2. Skip the jargon.\n3. End with one clear ask.'}</div>}
          </div></div> })}
    </div></div></AbsoluteFill>
}
const pen = { fill: 'none', stroke: ink, strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }, lab: React.CSSProperties = { fontFamily: sans, fontWeight: 540, color: ink, position: 'absolute' }
// Each picture shows the thing to look for: the switch and its name, the folder and its file, the three buttons in order.
const Art: React.FC<{ i: number; t: number }> = ({ i, t }) => {
  if (i === 0) { const on = tw(t, 24, 38, 0, 1, inOut); return <><div style={{ ...lab, left: 56, top: 326, fontSize: 60, lineHeight: 1.22 }}>Code execution<br />and file creation</div><svg viewBox="0 0 260 150" width="260" style={{ position: 'absolute', right: 56, top: 326 }}><rect x="5" y="5" width="250" height="140" rx="70" {...pen} fill={on > 0.5 ? C.orange : 'transparent'} /><circle cx={76 + on * 108} cy="75" r="50" fill={on > 0.5 ? C.ivory : ink} /></svg></> }
  if (i === 1) { const z = tw(t, 14, 30, 0, 1, inOut), zip = tw(t, 30, 36, 0, 1); return <><svg viewBox="0 0 800 460" width="800" style={{ position: 'absolute', left: 56, top: 100 }}>
      <g transform={`translate(0 ${z * 196 + 16})`}><rect x="250" y="20" width="330" height="176" rx="14" {...pen} fill="#FFFDF8" /><text x="415" y="98" textAnchor="middle" fontFamily={sans} fontSize="50" fontWeight="560" fill={ink}>SKILL.md</text></g>
      <path d="M130 196h190l44 44h336v190H130z" {...pen} fill="#EADFCB" /><text x="415" y="356" textAnchor="middle" fontFamily={serif} fontSize="86" fill={ink}>brand-voice<tspan fill={ink} opacity={zip}>.zip</tspan></text></svg></> }
  return <>{['Plugins', 'Add', 'Upload plugin'].map((w, k) => { const p = tw(t, k * 9, 8 + k * 9, 0, 1), last = k === 2; return <div key={w} style={{ ...lab, left: 196, top: 56 + k * 122, width: 640, height: 104, borderRadius: 18, border: `4px solid ${ink}`, background: last && p > 0.6 ? ink : 'transparent', color: last && p > 0.6 ? C.ivory : ink, fontSize: 52, display: 'flex', alignItems: 'center', paddingLeft: 40, opacity: 0.25 + 0.75 * p }}>{w}</div> })}<div style={{ ...lab, left: 196, top: 456, width: 640, height: 116, borderRadius: 18, background: '#EADFCB', border: `4px solid ${ink}`, fontFamily: serif, fontSize: 70, display: 'flex', alignItems: 'center', paddingLeft: 40, transform: `translateY(${(1 - tw(t, 30, 40, 0, 1)) * 220}px)` }}>brand-voice.zip<svg viewBox="0 0 60 50" width="60" style={{ marginLeft: 'auto', marginRight: 34 }}><path d="M8 26l16 16 28-34" fill="none" stroke={C.orange} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="80" strokeDashoffset={80 * (1 - tw(t, 40, 48, 0, 1))} /></svg></div></>
}
const STEPS = [['Switch it on', 'Open Settings, then Capabilities.\nTurn this on.'], ['Write and zip it', 'Name the folder after your Skill.\nPut SKILL.md inside, then zip it.'], ['Upload it', 'Open Plugins, tap Add, then\nUpload plugin. Choose your zip.']]
const Steps: React.FC = () => {
  const f = useCurrentFrame(), z = T.steps[1]
  if (f < T.steps[0] - 10 || f > z + 8) return null
  return <>{STEPS.map(([h, b], i) => { const a = (i ? T.step[i] : T.steps[0]) - 10, e = T.step[i + 1] ?? z, t = f - a - 10
    if (f < a || f > e + 8) return null
    const p = tw(f, a, a + 18, 0, 1, inOut), q = tw(f, e - 10, e + 8, 0, 1, inOut)
    return <AbsoluteFill key={i} style={{ transform: `translateX(${(1 - p) * 1080 - q * 1080}px)` }}>
      <div style={{ position: 'absolute', left: 84, top: 262, fontFamily: serif, fontSize: 164, lineHeight: 1, letterSpacing: '-0.02em', color: C.ivory, whiteSpace: 'nowrap' }}>{h}</div>
      <div style={{ position: 'absolute', left: 88, top: 474, fontFamily: sans, fontWeight: 430, fontSize: 48, lineHeight: 1.42, color: C.ivory, whiteSpace: 'pre' }}>{b}</div>
      <div style={{ position: 'absolute', left: 84, top: 690, width: 912, height: 640, perspective: 1800 }}><div style={{ ...face, transform: `rotateY(0deg)` }}><div style={{ position: 'absolute', left: 56, top: 34, fontFamily: serif, fontSize: 150, lineHeight: 1, color: ink }}>{i + 1}</div><Art i={i} t={t} /></div></div></AbsoluteFill> })}
    <div style={{ position: 'absolute', left: 88, top: 1400, display: 'flex', gap: 14, opacity: tw(f, T.steps[0] + 8, T.steps[0] + 20, 0, 1) * (1 - tw(f, z - 8, z + 4, 0, 1)) }}>{[0, 1, 2].map((i) => <div key={i} style={{ width: 292, height: 5, borderRadius: 3, background: 'rgba(245,239,227,.18)' }}><div style={{ height: 5, borderRadius: 3, background: C.gold, width: `${tw(f, T.step[i], T.step[i + 1] ?? z, 0, 100, (x) => x)}%` }} /></div>)}</div></>
}
const Payoff: React.FC = () => {
  const f = useCurrentFrame(), a = T.payoff[0]
  if (f < a - 6) return null
  const p = tw(f, a - 6, a + 26, 0, 1), sweep = tw(f, a + 34, a + 84, -60, 160, inOut), drift = tw(f, a, 900, 0, 1, (x) => x)
  return <><Rise text={'Teach it once.\nUse it every time.'} italic="every" at={a + 6} size={140} y={330} lh={1.04} />
    <div style={{ position: 'absolute', left: 84, top: 760, width: 912, height: 564, perspective: 1800 }}><div style={{ ...face, transform: `translateY(${(1 - p) * 700}px) rotateX(${(1 - p) * 40 + 4 - drift * 3}deg) rotateY(${-13 + drift * 13}deg)` }}>
      <SkillFace rows={<div style={{ marginTop: 26 }}>{['Friday’s post', 'Client email', 'Newsletter'].map((w, k) => { const v = tw(f, a + 30 + k * 18, a + 42 + k * 18, 0, 1); return <div key={w} style={{ display: 'flex', alignItems: 'center', gap: 26, height: 84, borderTop: '2px solid rgba(26,23,20,.16)', fontFamily: sans, fontWeight: 520, fontSize: 48, color: ink, opacity: 0.25 + 0.75 * v }}><svg viewBox="0 0 60 50" width="48"><path d="M8 26l16 16 28-34" fill="none" stroke={ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="80" strokeDashoffset={80 * (1 - v)} /></svg>{w}<span style={{ marginLeft: 'auto', fontWeight: 440, fontSize: 38, color: soft }}>in your voice</span></div> })}</div>} />
      <div style={{ position: 'absolute', top: -200, bottom: -200, width: 150, left: `${sweep}%`, transform: 'rotate(16deg)', background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent)' }} /></div></div>
    <div style={{ position: 'absolute', left: 84, top: 1380, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: sans, fontSize: 48, fontWeight: 540, color: C.ivory, opacity: tw(f, a + 36, a + 52, 0, 1) }}><span>Save this for your first Skill</span><span style={{ fontFamily: serif, fontSize: 72, color: C.gold }}>Trinity</span></div></>
}
export const ClaudeSkills: React.FC<{ silent?: boolean }> = ({ silent }) => {
  const f = useCurrentFrame()
  return <Stage light={[50 + Math.sin(f / 110) * 14, 50 + Math.cos(f / 140) * 6]}><AbsoluteFill style={{ transform: `scale(${1 + Math.sin(f / 90) * 0.006})` }}><Hook /><Labels /><SkillCard /><Drawer /><Steps /><Payoff /></AbsoluteFill>{!silent && <Audio src={staticFile('claude-skills.wav')} />}</Stage>
}

// Cover: says what the reel teaches. Everything important sits inside the 4:5 area the profile grid shows.
export const Cover: React.FC = () => <Stage light={[50, 58]}><div style={{ position: 'absolute', left: 84, top: 330, fontFamily: serif, fontSize: 214, lineHeight: 0.92, letterSpacing: '-0.025em', color: C.ivory, whiteSpace: 'nowrap' }}>How to use<br />Claude <em>Skills</em></div>
  <div style={{ position: 'absolute', left: 90, top: 772, fontFamily: sans, fontWeight: 480, fontSize: 52, color: C.ivory }}>Teach it once. Use it every time.</div>
  {[[-4, 30, 0.45], [2.6, 14, 0.25], [-1.2, 0, 0]].map(([d, y, o], i) => <div key={i} style={{ position: 'absolute', left: 100, top: 950 + y, width: 880, height: 500, transform: `rotate(${d}deg)` }}><div style={face}>{i === 2 && <SkillFace />}<div style={{ position: 'absolute', inset: 0, background: '#2b1d10', opacity: o }} /></div></div>)}
  <div style={{ position: 'absolute', left: 88, right: 84, top: 1530, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontFamily: sans, fontWeight: 520, fontSize: 44, color: C.ivory }}><span>3 steps in 30 seconds</span><span style={{ fontFamily: serif, fontSize: 68, color: C.gold }}>Trinity</span></div></Stage>
