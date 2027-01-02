// The editor: the owner changes words, pictures, colours, order and design by hand. No AI is used, and every check runs again on the result.
import { COVERS, coverProblems } from './covers.ts'
import { Store, id, now, type Row } from './db.ts'
import { enqueue } from './queue.ts'
import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { evidence } from './inspect.ts'
import { dataUri, logoTone, resolveImages } from './images.ts'
import { lookById } from './looks.ts'
import { pieces } from './month.ts'
import { bogota } from './publishing.ts'
import { SPECS, type Format } from './policy.ts'
import { ALIGNS, GROUNDS, PLACES, SIZE } from './slidekit.ts'
const OPEN = ['approve', 'below_gate', 'finished', 'stopped', 'paused'], LAYOUTS = ['hook', 'statement', 'list', 'steps', 'quote', 'cta']
const latest = (s: Store, c: string) => s.get('select * from production_plans where campaign_id=? order by version desc', c)
const why = (p: Row | undefined) => !p ? 'Unknown piece' : p.format.startsWith('website') ? 'Websites are not edited here yet' : ['approved', 'scheduled', 'live', 'send_problem'].includes(p.state) ? 'This piece is already approved' : !OPEN.includes(p.state) || !p.files.length ? 'This piece is still being made' : null
// Everything the editor needs to draw the piece exactly as the renderer does.
export async function editable(s: Store, campaign: string) {
  const p = pieces(s, campaign)[0], row = latest(s, campaign), plan = row && JSON.parse(row.plan), c = plan?.creative, no = why(p) ?? (c ? null : 'This piece is still being made')
  if (!plan || !c) return { locked: no }
  const pic = (key: string, a: Row | undefined, more: Row = {}) => a && { key, checksum: a.checksum, w: a.width, h: a.height, ...more }, sp = SPECS[plan.brief.format as Format]
  const own = ((plan.brief.images ?? []) as Row[]).filter((x) => x.use === 'show').map((x) => pic(x.key, s.get('select checksum,width,height from asset_versions where id=?', x.asset), { id: x.asset, name: x.name, note: x.note, ...(x.seconds ? { seconds: x.seconds } : {}) }))
  const made = s.all("select asset_key,checksum,width,height from asset_versions a where campaign_id=? and kind='image' and invalidated=0 and version=(select max(version) from asset_versions b where b.asset_key=a.asset_key)", campaign).map((a) => pic(String(a.asset_key).split('/').at(-1)!, a, { made: true, name: 'Made by the studio' }))
  const logo = (plan.brief.images ?? []).find((x: Row) => x.use === 'logo')
  return { locked: no, version: row!.version, format: plan.brief.format, w: sp.w, h: sp.h, copy: c.copy ?? null, scenes: plan.brief.format === 'reel' ? c.scenes : null, look: plan.brief.look ?? null, cover: plan.brief.cover ? { ...(await coverFace(plan.brief.cover, own.length ? s.all(`select id,location from asset_versions where id in (${own.map(() => '?').join(',')})`, ...own.map((x: any) => x.id)) : [], own as Row[])), code: plan.brief.cover, face: COVERS.find((x) => x.code === plan.brief.cover)!.face, help: COVERS.find((x) => x.code === plan.brief.cover)!.fields, fields: c.cover ?? {} } : null, images: [...own, ...made].filter(Boolean), logo: logo ? pic(logo.key, s.get('select checksum,width,height from asset_versions where id=?', logo.asset), { tone: await logoTone(s.get('select location from asset_versions where id=?', logo.asset)!.location) }) : null }
}
// A cover with a face uses the picture marked as cover, or the approved portrait.
async function coverFace(code: string, files: Row[], own: Row[]) { if (!COVERS.find((x) => x.code === code)!.face) return {}; const { coverPhoto, PORTRAIT } = await import('./render.ts'), f = coverPhoto(own.map((x) => ({ ...x, use: 'show', location: files.find((y) => y.id === x.id)?.location }))) ?? PORTRAIT; return existsSync(f) ? { photo: await dataUri(f, 900) } : {} }
const txt = (v: unknown, max: number) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max)
export function saveEdit(s: Store, a: Row) {
  const no = why(pieces(s, a.campaign)[0]); if (no) throw new Error(no)
  const row = latest(s, a.campaign)!, plan = JSON.parse(row.plan), c = plan.creative, b = plan.brief; if (!c) throw new Error('This piece is still being made')
  if (a.version !== row.version) throw new Error('This piece changed since you opened it. Open the editor again.')
  if (a.images?.length) { const have = (b.images ?? []) as Row[], add = resolveImages(s, a.images, b.format, Math.max(0, ...have.map((x) => +x.key.slice(4) || 0))).filter((x) => !have.some((y) => y.asset === x.asset)); b.images = [...have, ...add] }
  // A picture may be named by its key or, when it was just added, by its own id.
  const keys = new Set<string>([...((b.images ?? []) as Row[]).filter((x) => x.use === 'show').map((x) => x.key), ...s.all("select asset_key from asset_versions where campaign_id=? and kind='image' and invalidated=0", a.campaign).map((x) => String(x.asset_key).split('/').at(-1)!)])
  const pics = (v: unknown) => (Array.isArray(v) ? v : []).map((k) => { const y = ((b.images ?? []) as Row[]).find((x) => x.asset === k)?.key ?? k; if (!keys.has(y)) throw new Error('That picture is not part of this piece'); return y as string }).slice(0, 4)
  if (b.format === 'reel') {
    const sc = (Array.isArray(a.scenes) ? a.scenes : []) as Row[]; if (!sc.length || sc.length > 20) throw new Error('A reel needs between 1 and 20 scenes')
    let t = 0; c.scenes = sc.map((x, i) => {
      const secs = Math.round(Math.min(20, Math.max(1, Number(x.seconds) || 0)) * 10) / 10, text = txt(x.text, 160); if (!text) throw new Error(`Scene ${i + 1} has no words`)
      const old = (c.scenes as Row[])[x.from], images = pics(x.images), start = +t.toFixed(2); t = +(t + secs).toFixed(2)
      return { start, end: t, layout: LAYOUTS.includes(x.layout) ? x.layout : 'statement', text, ...(txt(x.accent, 60) ? { accent: txt(x.accent, 60) } : {}), ...(x.items?.length ? { items: (x.items as string[]).map((y) => txt(y, 90)).filter(Boolean).slice(0, 6) } : {}), ...(images.length ? { images } : {}), show: x.show === 'full' ? 'full' : 'framed', ...(x.crop ? { crop: true } : {}), ...(old?.film && !images.length && x.film !== false ? { film: old.film } : {}), ...(old?.motion && images.length === 1 && images[0] === old.images?.[0] ? { motion: old.motion } : {}) }
    }); if (t < 5 || t > 60) throw new Error(`The reel would be ${t} seconds. Keep it between 5 and 60.`); b.seconds = t
    if (a.look !== undefined && a.look !== null) { if (!lookById(a.look)) throw new Error('Unknown design'); b.look = a.look }
  } else {
    const cp = (Array.isArray(a.copy) ? a.copy : []) as Row[], many = b.format === 'carousel'; if (many ? cp.length < 2 || cp.length > 10 : cp.length !== 1) throw new Error(many ? 'A carousel needs between 2 and 10 slides' : 'This piece has one picture')
    c.copy = cp.map((x, i) => { const title = txt(x.title, 160), one = (l: readonly string[], v: unknown) => l.includes(v as string) && v !== l[0] ? v as string : undefined; if (!title) throw new Error(`Slide ${i + 1} has no headline`)
      return { title, body: txt(x.body, 420), ...(txt(x.accent, 60) ? { accent: txt(x.accent, 60) } : {}), images: pics(x.images), show: x.show === 'full' ? 'full' : 'framed', ...(x.crop ? { crop: true } : {}), ...(one(GROUNDS, x.ground) ? { ground: x.ground } : {}), ...(one(ALIGNS, x.align) ? { align: x.align } : {}), ...(one(PLACES, x.place) ? { place: x.place } : {}), ...(Number(x.size) && +x.size !== 1 ? { size: Math.min(SIZE[1], Math.max(SIZE[0], +x.size)) } : {}) } })
    if (many) b.slides = cp.length
  }
  if (a.cover === null) { delete b.cover; delete c.cover } else if (a.cover && b.cover) { const bad = coverProblems(b.cover, a.cover); if (bad.length) throw new Error('Cover: ' + bad.join('; ')); c.cover = a.cover }
  plan.edited = now()
  s.tx(() => {
    // Work that stopped halfway belongs to the older version.
    s.run("update production_jobs set status='cancelled' where campaign_id=? and status in ('dead','paused','blocked','waiting_owner')", a.campaign)
    s.insert('production_plans', { id: id('pln'), campaign_id: a.campaign, version: row.version + 1, plan, preflight: row.preflight, created_at: now() })
    s.event('owner_edit', { campaign: a.campaign, version: row.version + 1 })
  })
  return enqueue(s, 'render', { campaign: a.campaign, plan: row.version + 1 }, { campaign: a.campaign })
}
// The words under the post and its day. The media stays the same, so only the batch is prepared again and an earlier approval no longer fits it.
export function saveWords(s: Store, a: Row) {
  const p = pieces(s, a.campaign)[0], no = why(p); if (no) throw new Error(no)
  const row = latest(s, a.campaign)!, plan = JSON.parse(row.plan); if (!plan.creative) throw new Error('This piece is still being made')
  const caps = { ...(plan.creative.captions ?? {}) }; for (const [k, v] of Object.entries((a.captions ?? {}) as Row)) { if (!plan.brief.platforms.includes(k)) throw new Error('This piece does not go to ' + k); const old = typeof caps[k] === 'string' ? { caption: caps[k] } : caps[k] ?? {}, words = txt(v.caption, 2200); if (!words) throw new Error('A caption cannot be empty'); caps[k] = { ...old, caption: words, hashtags: (Array.isArray(v.hashtags) ? v.hashtags : []).map((h: any) => txt(h, 60).replace(/^#+/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, 30) } }
  const when = a.publishAt ? bogota(String(a.publishAt)) : p.publishAt; if (when && +new Date(when) < Date.now() + 300_000) throw new Error('Choose a time that has not passed')
  plan.creative.captions = caps
  s.tx(() => { s.insert('production_plans', { id: id('pln'), campaign_id: a.campaign, version: row.version + 1, plan, preflight: row.preflight, created_at: now() }); s.run('update campaigns set publish_at=? where id=?', when, a.campaign); s.run('update content_calendar set publish_at=? where campaign_id=?', when, a.campaign); s.event('owner_words', { campaign: a.campaign, version: row.version + 1, publishAt: when }) })
  return ['approve', 'finished'].includes(p.state) && when ? enqueue(s, 'prepare', { campaign: a.campaign, plan: row.version + 1 }, { campaign: a.campaign }) : { saved: true }
}
// An editable copy for PowerPoint, Keynote, Google Slides or Canva. Words and pictures stay separate objects; the drawn parts of a cover are one picture.
export async function slidesFile(s: Store, campaign: string): Promise<{ name: string; data: Buffer }> {
  const { measureSlides, slideInput } = await import('./render.ts'), row = latest(s, campaign), plan = row && JSON.parse(row.plan); if (!plan?.creative?.copy || SPECS[plan.brief.format as Format]?.kind !== 'images') throw new Error('Only carousels and posts can be saved as slides')
  const sp = SPECS[plan.brief.format as Format], m = await measureSlides(slideInput(s, campaign, plan), sp), P = (await import('pptxgenjs')).default as any, d = new P(), k = 96 // 96 slide pixels to the inch
  d.defineLayout({ name: 'S', width: sp.w / k, height: sp.h / k }); d.layout = 'S'; d.title = s.get('select name from campaigns where id=?', campaign)!.name
  for (const x of m) { const v = d.addSlide(); v.addImage({ data: 'data:image/png;base64,' + x.back.toString('base64'), x: 0, y: 0, w: sp.w / k, h: sp.h / k })
    for (const q of x.pics) v.addImage({ data: q.src, x: q.x / k, y: q.y / k, w: q.w / k, h: q.h / k })
    for (const t of x.texts) v.addText(t.runs.map((r) => ({ text: r.text, options: { color: r.color, ...(r.under ? { underline: { color: 'FF6A00', style: 'heavy' } } : {}) } })), { x: t.x / k, y: t.y / k, w: (t.w + 24) / k, h: t.h / k, margin: 0, fontFace: t.font, bold: t.bold, italic: t.italic, fontSize: +(t.size * 0.75).toFixed(1), charSpacing: +(t.spacing * 0.75).toFixed(2), align: t.align, valign: 'top', lineSpacingMultiple: +(t.line / t.size / 1.2).toFixed(2), rotate: 0, fit: 'none' }) }
  return { name: plan.brief.format + '.pptx', data: (await d.write({ outputType: 'nodebuffer' })) as Buffer }
}
// Everything about one finished piece in one folder: the files in order, the words for each place, picture descriptions, and what the checks measured.
export async function packageFile(s: Store, campaign: string): Promise<{ name: string; data: Buffer }> {
  const p = pieces(s, campaign)[0] as Row | undefined, row = latest(s, campaign), plan = row && JSON.parse(row.plan), files = ((p?.files ?? []) as Row[]).filter((f) => f.kind !== 'site'); if (!p || !plan?.creative || !files.length) throw new Error('There are no finished files yet')
  const Z = (await import('jszip')).default, z = new Z(), seen: Record<string, number> = {}
  const list = files.map((f) => { const n = (seen[f.kind] = (seen[f.kind] ?? 0) + 1), a = s.get('select location from asset_versions where checksum=?', f.checksum)!, name = (f.kind === 'slide' ? 'slide-' + String(n).padStart(2, '0') : f.kind) + extname(a.location); if (!existsSync(a.location)) throw new Error('A file of this piece is missing on the server'); z.file(name, readFileSync(a.location)); return { name, kind: f.kind, width: f.width, height: f.height, sha256: f.checksum, ...(f.kind === 'slide' ? { description: [plan.creative.copy?.[n - 1]?.title, plan.creative.copy?.[n - 1]?.body].filter(Boolean).join('. ') } : {}) } })
  const words = Object.entries(p.captions as Record<string, Row>).map(([k, v]) => `${k.toUpperCase()}\n${[v.caption, (v.hashtags as string[]).map((h) => '#' + String(h).replace(/^#/, '')).join(' ')].filter(Boolean).join('\n\n')}`).join('\n\n----------\n\n')
  z.file('captions.txt', words + '\n'); z.file('manifest.json', JSON.stringify({ title: p.title, format: p.format, platforms: p.platforms, publishAt: p.publishAt, state: p.state, planVersion: row!.version, design: p.look, files: list }, null, 2))
  z.file('quality.json', JSON.stringify({ lowestScore: p.lowest, neededToPost: 99, note: p.lowest == null ? 'No independent score yet' : undefined, reviews: p.findings, measured: evidence(s, campaign) }, null, 2))
  return { name: (p.title as string).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) + '.zip', data: await z.generateAsync({ type: 'nodebuffer' }) }
}
