// Turns one plain sentence into a brief, a preflight and a costed plan. Deterministic first; Claude writes the creative parts.
import { filmProblems } from './cinema.ts'
import { Store, id, now, sha, stable, type Row } from './db.ts'
import { DEFAULT_MODE, MODES, SPECS, CANON, type Format, type Mode } from './policy.ts'
import { select, load, library, matchReferences, fromClaude } from './skills.ts'
import { route } from './governance.ts'
import { findReusable } from './assets.ts'
import { chooseLook, isSetLook, lookById, lookProblems } from './looks.ts'
import { resolveImages, type OwnImage } from './images.ts'
import { gains, learned } from './learning.ts'
import { PERSON } from './brand.ts'
import { IMAGE_FIELDS, PHOTO_FIELDS, isReinvention, isStrictPlan, planProblems } from './engine.ts'
import { TEMPLATES, askedTemplate, slidesFor } from './templates.ts'
import { wantsLtx } from './ltx.ts'
import { readSite, type SiteInfo } from './site-rules.ts'
import { pickTechniques, techniqueText } from './packs.ts'
import { chooseCover, COVERS, coverProblems } from './covers.ts'
export type Brief = { instruction: string; format: Format; platforms: string[]; seconds?: number; slides?: number; method?: 'A' | 'B' | 'C' | 'D'; audience: string; objective: string; mode: Mode; inferred: string[]; style?: string; images?: OwnImage[]; cover?: string; template?: string; motion?: 'ltx'; look?: string; lookWhy?: string; site?: SiteInfo }
export function interpret(instruction: string, o: Partial<Brief> = {}): Brief {
  const t = instruction.toLowerCase(), inferred: string[] = [], has = (rx: RegExp) => rx.test(t)
  const pick = <T>(k: string, given: T | undefined, v: T): T => { if (given !== undefined) return given; inferred.push(k); return v }
  const film = has(/\b(cinematic|product|tv) (commercial|film|ad reel)\b|\bstart[- ]frame|\bstoryboard\b/)
  const format: Format = film && !has(/web ?site|landing page/) ? 'reel' : has(/3d (web)?site|immersive/) ? 'website3d' : has(/web ?site|landing page|web page/) ? 'website' : has(/\b(instagram|facebook|ig) stor(y|ies)\b|\bstor(y|ies) (template|post|design)\b|\bas a story\b/) ? 'story' : has(/\b(wide|web|linkedin|youtube|facebook) (banner|header|cover)\b|\bbanner\b|youtube thumbnail/) ? 'banner' : has(/carousel|slides?\b/) ? 'carousel' : has(/reel|short|tiktok|video/) ? 'reel'
    : has(/rebrand|brand identity|branding/) ? 'branding' : has(/reinvent/) ? 'product' : has(/advert|campaign|\bad\b/) ? 'ad' : has(/how|explain|teach/) ? 'reel' : has(/\b(three|four|five|six|seven|\d+) (ways|tips|steps|ideas|mistakes)/) ? 'carousel' : 'static'
  const f = pick('format', o.format, format), secs = Math.max(0, ...[...t.matchAll(/(\d+)[- ]?(?:s\b|sec)/g)].map((m) => +m[1])), sl = t.match(/(\d+)[- ]slide/)
  const template = !f.startsWith('website') ? o.template ?? askedTemplate(instruction) : undefined, run = template && f === 'reel' ? TEMPLATES[template].seconds : undefined
  const teach = has(/how|explain|teach|ways|tips|guide/)
  return {
    instruction, format: f, platforms: pick('platforms', o.platforms, f === 'reel' ? ['instagram', 'tiktok', 'youtube'] : f.startsWith('website') ? [] : f === 'story' ? ['instagram', 'facebook'] : ['instagram']),
    seconds: f === 'reel' ? Math.min(pick('duration', o.seconds, secs || (run ? Math.round((run[0] + run[1]) / 2) : isReinvention(t) ? 29 : 25)), 60) : undefined, slides: f === 'carousel' ? Math.min(Math.max(pick('slides', o.slides, sl ? +sl[1] : 7), 2), 10) : undefined,
    ...(template ? { template } : {}), ...(f === 'reel' && (o.motion === 'ltx' || wantsLtx(instruction)) ? { motion: 'ltx' as const } : {}),
    method: f === 'reel' ? pick('method', o.method, teach ? 'A' : 'B') : undefined,
    audience: pick('audience', o.audience, has(/entrepreneur|business|founder/) ? 'Entrepreneurs and small business owners' : 'People curious about using AI in their work'),
    objective: pick('objective', o.objective, teach ? 'Teach one useful thing and earn a save' : 'Create desire and recognition'), mode: pick('mode', o.mode, isReinvention(t) && (f === 'reel' || has(/cinematic|flagship|commercial/)) ? 'FLAGSHIP' : DEFAULT_MODE), inferred,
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
  const order = ['subject', 'setting', 'elements', 'composition', 'lighting', 'materials', 'details', 'camera', 'palette', 'look', 'feeling', 'aspect', 'space', 'negative'], seen = new Set<string>(), problems: string[] = []
  // A set look is written out in full by finish(), so its short name stays out of the text. A written-out
  // shared look has no set to expand, so it rides in the prompt like any other field.
  const keys = [...order.filter((k) => typeof brief[k] === 'string' && brief[k] && !(k === 'look' && isSetLook(brief[k]))), ...Object.keys(brief).filter((k) => k !== 'look' && !order.includes(k) && typeof brief[k] === 'string' && brief[k])]; problems.push(...lookProblems(brief))
  const parts = keys.map((k) => { const kept = String(brief[k]).split(/[,;]\s*/).map((x) => x.trim()).filter((x) => { const n = x.toLowerCase(); if (!x || (k !== 'negative' && seen.has(n))) return false; if (k !== 'negative') seen.add(n); return true }); return kept.length ? `${k}: ${kept.join(', ')}` : '' }).filter(Boolean)
  const positive = keys.filter((k) => k !== 'negative').map((k) => brief[k]).join(' ')
  if (/\b(logo|wordmark|headline|caption|text reading)\b/i.test(positive)) problems.push('Text and logos are composited later, never generated')
  if (/\b(mostly|dominant|entirely|full) orange|orange (background|wall|room)/i.test(positive)) problems.push('Orange is an accent, not the background')
  if (PERSON.test(positive)) problems.push('People are never generated. Use the owner\'s own photo, or show only the product')
  return { prompt: parts.join('\n'), problems }
}
const REQUIRED: Record<string, string[]> = {
  image: [...IMAGE_FIELDS], photo: [...PHOTO_FIELDS],
  reel: ['concept', 'direction', 'script', 'scenes', 'audio', 'continuity'], carousel: ['concept', 'direction', 'copy', 'hierarchy', 'layout'],
  website: ['concept', 'objective', 'architecture', 'designSystem', 'components', 'responsive'], static: ['concept', 'direction', 'copy', 'hierarchy'],
}
export function preflight(b: Brief, c: Row, assets: Need[], pictures = false, strict = isStrictPlan(b, c)): { ok: boolean; problems: string[]; hash: string } {
  const k = b.format.startsWith('website') ? 'website' : REQUIRED[b.format] ? b.format : 'static', p: string[] = []
  for (const f of REQUIRED[k]) if (!c[f] || (Array.isArray(c[f]) && !c[f].length)) p.push(`missing ${f}`)
  for (const a of assets.filter((x) => x.how === 'generate')) {
    if (!a.provider) p.push(`${a.key}: no authorized image provider is connected`)
    for (const f of strict ? REQUIRED.image : REQUIRED.photo) if (!c.images?.[a.key]?.[f]) p.push(`${a.key}: image brief lacks ${f}`)
    p.push(...optimizePrompt(c.images?.[a.key] ?? {}).problems.map((x) => `${a.key}: ${x}`))
  }
  const keys = new Set([...assets.map((a) => a.key), ...(b.images ?? []).map((x) => x.key)])
  for (const a of assets) for (const f of a.from ?? []) if (!keys.has(f)) p.push(`${a.key} depends on unknown ${f}`)
  if (b.format === 'reel') {
    if (b.method === 'C') p.push('generative video is not authorized')
    let t = 0
    for (const x of (c.scenes ?? []) as { start: number; end: number; text?: string }[]) { if (Math.abs(x.start - t) > 0.01 || x.end <= x.start) p.push(`scene timing breaks at ${x.start}s`); t = x.end }
    if (Math.abs(t - (b.seconds ?? 0)) > 0.5) p.push(`scenes run ${t}s, brief asks ${b.seconds}s`)
    p.push(...filmProblems(c.scenes ?? []))
  }
  p.push(...planProblems(b, c, assets, pictures, strict))
  if (b.cover) p.push(...coverProblems(b.cover, c.cover ?? {}))
  const slides = c.template ? slidesFor(c.template) : b.slides
  if (b.format === 'carousel' && slides && (c.copy?.length ?? 0) !== slides) p.push(`copy covers ${c.copy?.length ?? 0} of ${slides} slides`)
  return { ok: !p.length, problems: p, hash: sha(stable({ b, c, assets })) }
}
export const titleOf = (t: string) => (t.split('\n').map((l) => l.replace(/^[#*\s>-]+|[*\s]+$/g, '')).find(Boolean) ?? 'Untitled').slice(0, 80)
// The rules from the START HERE tab: a style the owner names always wins, and otherwise the last three lead styles are not repeated.
export function chooseStyle(s: Store, instruction: string, format: Format, asked?: string) {
  const all = library(s), norm = (x: string) => x.toLowerCase().trim()
  const by = (x: string) => all.find((k) => k.id === norm(x) || (k.code && norm(k.code) === norm(x)) || (k.code === 'ST1-ST4' && /^st[1-4]$/i.test(x.trim())))
  if (asked) { const k = by(asked); if (!k) throw new Error(`The style ${asked} is not in your library`); return { ...k, why: 'You chose this style' } }
  const m = instruction.match(/\b(ST\d{1,2}|P\d{2})\b/); if (m) { const k = by(m[1]); if (k) return { ...k, why: `Your prompt names ${m[1]}` } }
  if (!all.length) return null
  const recent = s.all("select json_extract(plan,'$.brief.style') c from production_plans where version=1 order by created_at desc, rowid desc limit 3").map((r) => r.c as string)
  // When every fitting style was used lately, the one used longest ago comes back.
  const fit = select(s, instruction, format, 12).filter((h) => { const c = by(h.id)?.code; return c && !COVERS.some((x) => x.code === c) }), age = (h: { id: string }) => { const i = recent.indexOf(by(h.id)!.code!); return i < 0 ? 9 : i }, hit = [...fit].sort((a, b) => age(b) - age(a))[0]; if (!hit && !/\b(reinvent|redesign|rebrand)/i.test(instruction)) return null
  // The owner chose the coffee paste reel as the model for every product reinvention reel.
  const st40 = by('ST44') ?? by('ST40'); if (st40 && ['reel', 'product', 'branding', 'ad'].includes(format) && isReinvention(instruction)) return { ...st40, why: 'Your model for product reinventions' }
  if (!hit) return null
  return { ...by(hit.id)!, why: hit.why }
}
const recentReferences = (s: Store) => new Set(s.all("select plan from production_plans where version=1 and created_at>?", new Date(Date.now() - 30 * 864e5).toISOString()).flatMap((r) => (JSON.parse(r.plan).references ?? []).map((x: Row) => x.id as string)))
export function createCampaign(s: Store, instruction: string, o: Omit<Partial<Brief>, 'images' | 'site'> & { authorized?: boolean; publishAt?: string; images?: unknown; site?: unknown } = {}) {
  const { images, style, look, site, ...rest } = o, b = interpret(instruction, rest); if (b.format === 'website3d') b.site = readSite(site)
  const own = resolveImages(s, images, b.format); if (own.length) b.images = own
  if (MODES[b.mode].needsAuthorization && !o.authorized) throw new Error('EXPERIMENTAL mode needs explicit authorization')
  // Carousels, posts and reels get one of the owner's thumbnail styles. Choosing ST26 to ST33 as the style means that cover.
  const wanted = style?.match(/^st(2[6-9]|3[0-3])\b/i)?.[0] ?? instruction.match(/\bST(2[6-9]|3[0-3])\b/)?.[0], coverCode = wanted?.toUpperCase(), blocked = COVERS.find((c) => c.code === coverCode && c.needs); if (blocked) throw new Error(`${blocked.name} needs ${blocked.needs}. Add one, or choose another cover.`)
  // A picture the owner wants whole on the first slide wins over an automatic cover.
  const firstSlide = b.format === 'carousel' && b.images?.some((x) => x.use === 'show' && /first|slide 1\b/i.test(x.note) && !/cover|thumbnail/i.test(x.note))
  if (wanted || (b.format === 'carousel' && !firstSlide && !b.template) || b.format === 'reel') b.cover = chooseCover(instruction, s.all("select json_extract(plan,'$.brief.cover') c from production_plans where version=1 and json_extract(plan,'$.brief.cover') is not null order by created_at desc, rowid desc limit 8").map((r) => r.c), coverCode)?.code
  if (b.format === 'reel') { const l = chooseLook(instruction, s.all("select json_extract(plan,'$.brief.look') c from production_plans where version=1 and json_extract(plan,'$.brief.look') is not null order by created_at desc, rowid desc limit 12").map((r) => r.c), look, gains(s, 'look')); b.look = l.id; b.lookWhy = l.why }
  const max = MODES[b.mode].maxSkills, chosen = chooseStyle(s, instruction.replace(/\bST(2[6-9]|3[0-3])\b/g, ''), b.format, wanted && style ? undefined : style), hits = select(s, instruction, b.format, max + 6), packed = hits.filter((k) => fromClaude(s, k.id)).slice(0, 2), found = hits.filter((k) => packed.includes(k) || !fromClaude(s, k.id)).slice(0, max), named = chosen && { id: chosen.id, name: chosen.name, why: chosen.why }
  if (chosen) b.style = chosen.code ?? chosen.id
  const skills = [...(named ? [named] : []), ...found.filter((k) => k.id !== chosen?.id && !COVERS.some((c) => k.id.startsWith(c.code.toLowerCase() + '-')) && (!chosen?.code || !/^(st|p)\d+/.test(k.id)))].slice(0, max), references = matchReferences(s, instruction, b.format, 2, recentReferences(s)), techniques = pickTechniques(s, instruction, b.format), brief = id('brf'), cmp = id('cmp')
  return s.tx(() => {
    s.insert('creative_briefs', { id: brief, instruction, inferred: b, created_at: now() })
    s.insert('campaigns', { id: cmp, name: titleOf(instruction), brief_id: brief, mode: b.mode, status: 'PRODUCTION', publish_at: o.publishAt, created_at: now() })
    s.insert('production_plans', { id: id('pln'), campaign_id: cmp, version: 1, plan: { brief: b, skills, techniques, references, policy: CANON }, created_at: now() })
    for (const k of [...skills, ...techniques]) s.insert('skill_execution_logs', { id: id('skl'), skill_id: k.id, campaign_id: cmp, reason: k.why, created_at: now() })
    return { campaign: cmp, brief: b, skills }
  })
}
// A supplied product picture may guide an image tool. The owner's own face, the brand's posts and the logo never leave as a reference.
export const canGuide = (s: Store, x: OwnImage) => x.use !== 'logo' && !x.seconds && !PERSON.test(`${x.name} ${x.note}`) && !/\b(daniela|me|my face|myself|portrait|headshot|team|logo)\b/i.test(`${x.name} ${x.note}`) && !String(s.get('select asset_key from asset_versions where id=?', x.asset)?.asset_key ?? 'brand/').startsWith('brand/')
const lookNote = (id: string) => { const l = lookById(id)!; return `The reel is drawn in the ${l.name} design: ${l.feel}. Write scenes that suit it. This look is intended${l.dark ? '' : ', including its light ground'}.` }
export const ownFiles = (s: Store, b: Brief) => (b.images ?? []).map((x) => ({ key: x.key, use: x.use, note: x.note, name: x.name, width: x.width, height: x.height, ...(x.seconds ? { clip: true, seconds: x.seconds } : {}), file: x.sheet ?? (s.get('select location from asset_versions where id=?', x.asset)!.location as string) }))
// Each worker gets only what its task needs.
export function contextFor(s: Store, campaign: string, role: 'director' | 'image' | 'renderer' | 'reviewer' | 'publisher'): Row {
  const p = s.get('select plan from production_plans where campaign_id=? order by version desc', campaign)
  if (!p) throw new Error('unknown campaign')
  const plan = JSON.parse(p.plan)
  switch (role) {
    // The lead style and every numbered style arrive complete. Long manuals are shortened and say so.
    case 'director': return { brief: { ...plan.brief, images: undefined }, ...(plan.brief.look ? { design: lookNote(plan.brief.look) } : {}), ...((l) => (l.length ? { whatWorked: l } : {}))(learned(s)), canon: CANON, skills: plan.skills.map((k: Row, i: number) => load(s, k.id, 2, undefined, i === 0 || /^(st|p)\d+/.test(k.id))), techniques: techniqueText(s, (plan.techniques ?? []).map((t: Row) => t.id)), references: (plan.references ?? []).map(({ id, type, what, use, prompt }: Row) => ({ id, type, what, use, prompt })), images: ownFiles(s, plan.brief), ...(plan.brief.cover ? { cover: { ...COVERS.find((c) => c.code === plan.brief.cover)!, topic: undefined } } : {}) }
    case 'image': return { palette: CANON.colors, images: plan.creative?.images ?? {}, spec: SPECS[plan.brief.format as Format] }
    case 'renderer': return { spec: SPECS[plan.brief.format as Format], canon: CANON, scenes: plan.creative?.scenes, copy: plan.creative?.copy }
    case 'reviewer': return { objective: plan.brief.objective, ...(plan.brief.look ? { design: lookNote(plan.brief.look) } : {}), audience: plan.brief.audience, format: plan.brief.format, seconds: plan.creative?.scenes?.at(-1)?.end ?? plan.brief.seconds, ...(plan.creative?.stages ? { order: plan.brief.instruction, site: { brand: plan.creative.brand, palette: plan.creative.palette, type: plan.creative.type, concept: plan.creative.concept, details: plan.brief.site } } : { canon: CANON }), ...(plan.brief.cover ? { cover: `${plan.brief.format === 'reel' ? 'The separate cover picture' : 'Slide 1'} follows the owner's thumbnail style ${plan.brief.cover}, ${COVERS.find((c) => c.code === plan.brief.cover)!.name}: warm white or orange ground, Inter Black and Instrument Serif. That look is correct there and wrong on every other slide or scene.` } : {}), ownerImages: ownFiles(s, plan.brief).filter((x) => x.use !== 'inspire') }
    case 'publisher': return { platforms: plan.brief.platforms, captions: plan.creative?.captions ?? {} }
  }
}
