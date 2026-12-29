// Turns one plain sentence into a brief, a preflight and a costed plan. Deterministic first; Claude writes the creative parts.
import { Store, id, now, sha, stable, type Row } from './db.ts'
import { DEFAULT_MODE, MODES, SPECS, CANON, type Format, type Mode } from './policy.ts'
import { select, load } from './skills.ts'
import { route } from './governance.ts'
import { findReusable } from './assets.ts'
export type Brief = { instruction: string; format: Format; platforms: string[]; seconds?: number; slides?: number; method?: 'A' | 'B' | 'C' | 'D'; audience: string; objective: string; mode: Mode; inferred: string[] }
export function interpret(instruction: string, o: Partial<Brief> = {}): Brief {
  const t = instruction.toLowerCase(), inferred: string[] = [], has = (rx: RegExp) => rx.test(t)
  const pick = <T>(k: string, given: T | undefined, v: T): T => { if (given !== undefined) return given; inferred.push(k); return v }
  const format: Format = has(/3d (web)?site|immersive/) ? 'website3d' : has(/web ?site|landing page|web page/) ? 'website' : has(/carousel|slides?\b/) ? 'carousel' : has(/reel|short|tiktok|video/) ? 'reel'
    : has(/rebrand|brand identity|branding/) ? 'branding' : has(/reinvent/) ? 'product' : has(/advert|campaign|\bad\b/) ? 'ad' : has(/how|explain|teach/) ? 'reel' : has(/\b(three|four|five|six|seven|\d+) (ways|tips|steps|ideas|mistakes)/) ? 'carousel' : 'static'
  const f = pick('format', o.format, format), secs = Math.max(0, ...[...t.matchAll(/(\d+)[- ]?(?:s\b|sec)/g)].map((m) => +m[1])), sl = t.match(/(\d+)[- ]slide/)
  const teach = has(/how|explain|teach|ways|tips|guide/)
  return {
    instruction, format: f, platforms: pick('platforms', o.platforms, f === 'reel' ? ['instagram', 'tiktok', 'youtube'] : f.startsWith('website') ? [] : ['instagram']),
    seconds: f === 'reel' ? Math.min(pick('duration', o.seconds, secs || 25), 60) : undefined, slides: f === 'carousel' ? Math.min(Math.max(pick('slides', o.slides, sl ? +sl[1] : 7), 2), 10) : undefined,
    method: f === 'reel' ? pick('method', o.method, teach ? 'A' : 'B') : undefined,
    audience: pick('audience', o.audience, has(/entrepreneur|business|founder/) ? 'Entrepreneurs and small business owners' : 'People curious about using AI in their work'),
    objective: pick('objective', o.objective, teach ? 'Teach one useful thing and earn a save' : 'Create desire and recognition'), mode: pick('mode', o.mode, DEFAULT_MODE), inferred,
  }
}
export type Need = { key: string; description: string; how: 'generate' | 'deterministic' | 'reuse'; from?: string[]; provider?: string; assetId?: string; width: number; height: number }
export function planAssets(s: Store, b: Brief, wanted: { key: string; description: string; from?: string[]; synthetic?: boolean }[]): Need[] {
  const sp = SPECS[b.format]; let budget = MODES[b.mode].maxGenerated
  return wanted.map((w) => {
    const base = { ...w, width: sp.w, height: sp.h }
    if (!w.synthetic) return { ...base, how: 'deterministic' as const, provider: 'renderer' }
    const r = findReusable(s, { kind: 'image', description: w.description, width: sp.w, height: sp.h })
    if (r) return { ...base, how: 'reuse' as const, assetId: r.id }
    if (budget-- <= 0) throw new Error(`${b.mode} mode allows ${MODES[b.mode].maxGenerated} generated assets. Derive more scenes from fewer masters.`)
    return { ...base, how: 'generate' as const, provider: route(s, 'image')?.provider }
  })
}
// Orders an image brief the way image models read best, drops repeats and refuses instructions that break the canon.
export function optimizePrompt(brief: Row): { prompt: string; problems: string[] } {
  const order = ['subject', 'composition', 'camera', 'lighting', 'materials', 'palette', 'aspect', 'negative'], seen = new Set<string>(), problems: string[] = []
  const keys = [...order.filter((k) => brief[k]), ...Object.keys(brief).filter((k) => !order.includes(k))]
  const parts = keys.map((k) => { const kept = String(brief[k]).split(/[,;]\s*/).map((x) => x.trim()).filter((x) => { const n = x.toLowerCase(); if (!x || (k !== 'negative' && seen.has(n))) return false; if (k !== 'negative') seen.add(n); return true }); return kept.length ? `${k}: ${kept.join(', ')}` : '' }).filter(Boolean)
  const positive = keys.filter((k) => k !== 'negative').map((k) => brief[k]).join(' ')
  if (/\b(logo|wordmark|headline|caption|text reading)\b/i.test(positive)) problems.push('Text and logos are composited later, never generated')
  if (/\b(mostly|dominant|entirely|full) orange|orange (background|wall|room)/i.test(positive)) problems.push('Orange is limited to 5% of the image')
  return { prompt: parts.join('\n'), problems }
}
const REQUIRED: Record<string, string[]> = {
  image: ['subject', 'composition', 'camera', 'lighting', 'materials', 'palette', 'aspect', 'negative'],
  reel: ['concept', 'direction', 'script', 'scenes', 'audio', 'continuity'], carousel: ['concept', 'direction', 'copy', 'hierarchy', 'layout'],
  website: ['concept', 'objective', 'architecture', 'designSystem', 'components', 'responsive'], static: ['concept', 'direction', 'copy', 'hierarchy'],
}
export function preflight(b: Brief, c: Row, assets: Need[]): { ok: boolean; problems: string[]; hash: string } {
  const k = b.format.startsWith('website') ? 'website' : REQUIRED[b.format] ? b.format : 'static', p: string[] = []
  for (const f of REQUIRED[k]) if (!c[f] || (Array.isArray(c[f]) && !c[f].length)) p.push(`missing ${f}`)
  for (const a of assets.filter((x) => x.how === 'generate')) {
    if (!a.provider) p.push(`${a.key}: no authorized image provider is connected`)
    for (const f of REQUIRED.image) if (!c.images?.[a.key]?.[f]) p.push(`${a.key}: image brief lacks ${f}`)
    p.push(...optimizePrompt(c.images?.[a.key] ?? {}).problems.map((x) => `${a.key}: ${x}`))
  }
  const keys = new Set(assets.map((a) => a.key))
  for (const a of assets) for (const f of a.from ?? []) if (!keys.has(f)) p.push(`${a.key} depends on unknown ${f}`)
  if (b.format === 'reel') {
    if (b.method === 'C') p.push('generative video is not authorized')
    let t = 0
    for (const x of (c.scenes ?? []) as { start: number; end: number; text?: string }[]) { if (Math.abs(x.start - t) > 0.01 || x.end <= x.start) p.push(`scene timing breaks at ${x.start}s`); t = x.end }
    if (Math.abs(t - (b.seconds ?? 0)) > 0.5) p.push(`scenes run ${t}s, brief asks ${b.seconds}s`)
  }
  if (b.format === 'carousel' && (c.copy?.length ?? 0) !== b.slides) p.push(`copy covers ${c.copy?.length ?? 0} of ${b.slides} slides`)
  return { ok: !p.length, problems: p, hash: sha(stable({ b, c, assets })) }
}
export const titleOf = (t: string) => (t.split('\n').map((l) => l.replace(/^[#*\s>-]+|[*\s]+$/g, '')).find(Boolean) ?? 'Untitled').slice(0, 80)
export function createCampaign(s: Store, instruction: string, o: Partial<Brief> & { authorized?: boolean; publishAt?: string } = {}) {
  const b = interpret(instruction, o)
  if (MODES[b.mode].needsAuthorization && !o.authorized) throw new Error('EXPERIMENTAL mode needs explicit authorization')
  const skills = select(s, instruction, b.format, MODES[b.mode].maxSkills), brief = id('brf'), cmp = id('cmp')
  return s.tx(() => {
    s.insert('creative_briefs', { id: brief, instruction, inferred: b, created_at: now() })
    s.insert('campaigns', { id: cmp, name: titleOf(instruction), brief_id: brief, mode: b.mode, status: 'PRODUCTION', publish_at: o.publishAt, created_at: now() })
    s.insert('production_plans', { id: id('pln'), campaign_id: cmp, version: 1, plan: { brief: b, skills, policy: CANON }, created_at: now() })
    for (const k of skills) s.insert('skill_execution_logs', { id: id('skl'), skill_id: k.id, campaign_id: cmp, reason: k.why, created_at: now() })
    return { campaign: cmp, brief: b, skills }
  })
}
// Each worker gets only what its task needs.
export function contextFor(s: Store, campaign: string, role: 'director' | 'image' | 'renderer' | 'reviewer' | 'publisher'): Row {
  const p = s.get('select plan from production_plans where campaign_id=? order by version desc', campaign)
  if (!p) throw new Error('unknown campaign')
  const plan = JSON.parse(p.plan)
  switch (role) {
    case 'director': return { brief: plan.brief, canon: CANON, skills: plan.skills.map((k: Row) => load(s, k.id, 2)) }
    case 'image': return { palette: CANON.colors, images: plan.creative?.images ?? {}, spec: SPECS[plan.brief.format as Format] }
    case 'renderer': return { spec: SPECS[plan.brief.format as Format], canon: CANON, scenes: plan.creative?.scenes, copy: plan.creative?.copy }
    case 'reviewer': return { objective: plan.brief.objective, audience: plan.brief.audience, format: plan.brief.format, seconds: plan.creative?.scenes?.at(-1)?.end ?? plan.brief.seconds, canon: CANON }
    case 'publisher': return { platforms: plan.brief.platforms, captions: plan.creative?.captions ?? {} }
  }
}
