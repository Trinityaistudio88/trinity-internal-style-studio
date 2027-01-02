// One month of content: which days get a piece, and where every piece stands.
import { motionPrompt } from './engine.ts'
import { Store, type Row } from './db.ts'
import { enqueue } from './queue.ts'
import { titleOf } from './director.ts'
import { resolveImages } from './images.ts'
import type { Format } from './policy.ts'
import { RUBRIC_VERSION } from './sentinel.ts'
export type Slot = { index: number; date: string; time: string; format: Format; topic: string; hook?: string; prompt?: string; by?: string }
const FORMATS = ['reel', 'carousel', 'static', 'ad']
// rhythm: weekday (1 Monday to 7 Sunday) to format. Ideas fill the days in order; an idea may ask for its own format.
export function slots(start: string, weeks: number, rhythm: Record<string, string>, time: string, ideas: { text: string; format?: string }[] = []): Slot[] {
  if (!/^\d{4}-\d\d-\d\d$/.test(start) || Number.isNaN(+new Date(start + 'T12:00:00Z'))) throw new Error('Choose a start date')
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 6) throw new Error('Plan between 1 and 6 weeks')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Choose a time')
  const out: Slot[] = [], day = new Date(start + 'T12:00:00Z')
  for (let i = 0; i < weeks * 7; i++, day.setUTCDate(day.getUTCDate() + 1)) {
    const f = rhythm[String(day.getUTCDay() || 7)]; if (!f) continue
    if (!FORMATS.includes(f)) throw new Error('Unknown format ' + f)
    const idea = ideas[out.length], text = idea?.text.trim() ?? '', long = text.includes('\n') || text.length > 90
    out.push({ index: out.length, date: day.toISOString().slice(0, 10), time, format: (idea?.format && FORMATS.includes(idea.format) ? idea.format : f) as Format, topic: text ? titleOf(text) : '', ...(long ? { prompt: text } : {}) })
  }
  if (!out.length) throw new Error('Choose at least one day of the week')
  if (ideas.length > out.length) throw new Error(`You gave ${ideas.length} ideas for ${out.length} days. Add days or weeks.`)
  return out
}
export function planMonth(s: Store, a: Row) {
  const x = slots(String(a.start ?? ''), a.weeks, a.rhythm ?? {}, String(a.time ?? ''), a.ideas ?? []), open = x.filter((v) => !v.topic).length
  if (!open || !a.fill) return { slots: x, open }
  if (!String(a.theme ?? '').trim()) throw new Error('Tell Claude what the month is about, so it can fill the empty days')
  return { slots: x, open, job: enqueue(s, 'plan', { theme: a.theme, audience: a.audience, slots: x, ask: a.ask ?? 0 }).id }
}
const STEP: Record<string, string> = { produce: 'waiting', direct: 'planning', image: 'images', clip: 'images', siteplan: 'planning', siteclip: 'images', sitefix: 'fixing', render: 'making', review: 'checking', correct: 'fixing', prepare: 'checking' }
const latestPrepare = "select * from production_jobs p where type='prepare' and status='done' and campaign_id=? and not exists (select 1 from production_jobs l where l.campaign_id=p.campaign_id and l.rowid>p.rowid and l.type in ('correct','render','review','prepare'))"
export const currentBatch = (s: Store, campaign: string) => { const p = s.get(latestPrepare, campaign); return p ? JSON.parse(p.output) as { publications: Row[]; batch: string; missing: string[] } : null }
// The idea behind a piece, and the clips the owner can film or generate for it.
const made = (s: Store, id: string) => { const p = s.get('select plan from production_plans where campaign_id=? order by version desc', id), plan = p ? JSON.parse(p.plan) : null, c = plan?.creative ?? null; return { concept: c?.concept ?? null, look: plan?.brief.look ?? null, lookWhy: plan?.brief.lookWhy ?? null, edited: plan?.edited ?? null, different: c?.whyDifferent ?? null, shots: Array.isArray(c?.shots) ? c.shots.map((x: Row) => ({ ...x, prompt: x.lens && c.scenes?.[x.index] ? motionPrompt(x, +(c.scenes[x.index].end - c.scenes[x.index].start).toFixed(1)) : null })) : [], captions: c ? Object.fromEntries((plan.brief.platforms as string[]).map((k) => { const x = c.captions?.[k], y = typeof x === 'string' ? { caption: x } : x ?? {}; return [k, { caption: y.caption ?? '', hashtags: y.hashtags ?? [] }] })) : {}, innovation: c?.innovation ?? null, planScore: plan?.planScore ?? null, pictures: s.all("select asset_key,checksum,params from asset_versions a where campaign_id=? and kind='image' and invalidated=0 and version=(select max(version) from asset_versions b where b.asset_key=a.asset_key)", id).map((a) => ({ key: a.asset_key.split('/').at(-1), checksum: a.checksum, ...(({ score, tries }) => ({ score, tries }))(JSON.parse(a.params ?? '{}')) })) } }
const filmed = (s: Store, id: string) => !!JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', id)?.plan ?? '{}').creative?.stages
export function pieces(s: Store, only?: string) {
  const out = s.all(`select c.*, b.inferred from campaigns c join creative_briefs b on b.id=c.brief_id ${only ? 'where c.id=?' : ''} order by coalesce(c.publish_at,c.created_at) limit 300`, ...(only ? [only] : [])).map((c) => {
    const jobs = s.all('select id,type,status,error,output from production_jobs where campaign_id=? order by rowid', c.id), last = jobs.at(-1), b = JSON.parse(c.inferred), site = b.format.startsWith('website')
    const files = s.all("select asset_key,kind,checksum,width,height from asset_versions a where campaign_id=? and kind in ('video','slide','site','cover') and invalidated=0 and version=(select max(version) from asset_versions v where v.asset_key=a.asset_key) order by length(asset_key),asset_key", c.id)
    const review = jobs.filter((j) => j.type === 'review' && j.status === 'done').at(-1), gate = review ? JSON.parse(review.output) : null, batch = currentBatch(s, c.id)
    const posts = batch ? s.all('select id,platform,status,error,publish_at from publication_jobs where batch_hash=?', batch.batch) : [], open = jobs.find((j) => ['running', 'queued'].includes(j.status)), stuck = jobs.find((j) => ['dead', 'blocked', 'waiting_owner', 'paused'].includes(j.status))
    const approved = !!batch && !!s.get("select id from owner_approvals where batch_hash=? and decision='approved'", batch.batch)
    // Three failed tries without one accepted post: the owner must see that, not "about to be scheduled".
    const refused = approved && !posts.length && s.get("select count(*) n from system_events where kind='publish_retry' and json_extract(detail,'$.batch')=?", batch.batch)!.n >= 3 ? s.get("select json_extract(detail,'$.error') e from system_events where kind='publish_alert' and json_extract(detail,'$.batch')=? order by created_at desc", batch.batch)?.e ?? 'It could not be sent' : null
    const state = c.status === 'REJECTED' ? 'away' : refused || posts.some((p) => ['FAILED', 'UNCERTAIN'].includes(p.status)) ? 'send_problem' : posts.length && posts.every((p) => p.status === 'PUBLISHED') ? 'live' : posts.length ? 'scheduled' : approved ? 'approved' : batch ? 'approve'
      : stuck ? (stuck.status === 'paused' ? 'paused' : stuck.type === 'image' && stuck.status === 'waiting_owner' ? 'needs_image' : 'stopped') : open ? STEP[open.type] ?? 'waiting' : site && gate?.advance ? 'finished' : gate?.publish ? 'finished' : gate ? 'below_gate' : 'waiting'
    return { id: c.id, title: c.name, format: b.format, platforms: b.platforms, publishAt: c.publish_at, createdAt: c.created_at, state, lowest: gate?.lowest ?? null, problems: gate?.problems ?? [], error: stuck?.error ?? posts.find((p) => p.error)?.error ?? refused, job: stuck?.id ?? null, files, last: last?.type ?? null, ...(only ? { ...made(s, c.id), site: b.format === 'website3d' && filmed(s, c.id) && files.some((f) => f.kind === 'site'), batch: approved || c.status === 'REJECTED' ? null : batch, posts, findings: files.flatMap((f) => s.all("select unit,stage,score,findings from quality_reviews where asset_checksum=? and rubric_version=? order by score", f.checksum, RUBRIC_VERSION).map((r) => ({ file: f.asset_key.split('/').at(-1), unit: r.unit, stage: r.stage, score: r.score, findings: JSON.parse(r.findings) }))) } : {}) }
  })
  if (!only) for (const j of s.all("select id,input,status,error,created_at from production_jobs where type='produce' and status<>'done' order by rowid limit 300")) { const i = JSON.parse(j.input); out.push({ id: j.id, title: titleOf(i.instruction), format: i.format ?? 'reel', platforms: i.platforms ?? [], publishAt: i.publishAt ?? null, createdAt: j.created_at, state: ['queued', 'running'].includes(j.status) ? 'waiting' : 'stopped', lowest: null, problems: [], error: j.error, job: j.id, files: [], last: 'produce' }) }
  return out
}
// The owner can put a piece away. Its files stay, nothing can be posted, and it can come back.
export function putAway(s: Store, campaign: string, back: boolean, reason = '') {
  const p = pieces(s, campaign)[0]; if (!p) throw new Error('Unknown piece')
  if (back ? p.state !== 'away' : p.state === 'away') return { state: p.state }
  if (!back && ['approved', 'scheduled', 'live', 'send_problem'].includes(p.state)) throw new Error('This piece is already approved. Use the emergency stop, or remove it in GoHighLevel.')
  s.tx(() => { if (!back) s.run("update production_jobs set status='cancelled' where campaign_id=? and status in ('queued','dead','paused','blocked','waiting_owner')", campaign); s.run('update campaigns set status=? where id=?', back ? 'REVIEW' : 'REJECTED', campaign); s.event(back ? 'owner_restored' : 'owner_rejected', { campaign, reason: String(reason ?? '').slice(0, 400) }) })
  return { state: pieces(s, campaign)[0].state }
}
// The owner can ask for a change at any time before approving. The changed piece goes through every check again.
export function askChange(s: Store, campaign: string, note: string, images?: Row[]) {
  const p = pieces(s, campaign)[0]; if (!p) throw new Error('Unknown piece')
  note = String(note ?? '').trim() || (images?.length ? 'Add the new images where they fit best.' : '')
  if (!note) throw new Error('Write what you want changed')
  const film = p.format === 'website3d' && filmed(s, campaign); if (p.format.startsWith('website') && !film) throw new Error('Changes to websites are not automatic yet')
  if (!['approve', 'below_gate', 'finished'].includes(p.state)) throw new Error(['approved', 'scheduled', 'live', 'send_problem'].includes(p.state) ? 'This piece is already approved' : 'This piece is still being made')
  if (images?.length) { const own = JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', campaign)!.plan).brief.images ?? []; resolveImages(s, [...own.map((x: Row) => ({ id: x.asset, use: x.use })).filter((x: Row) => x.use !== 'logo' || !images.some((i) => i.use === 'logo')), ...images], p.format) }
  const type = film ? 'sitefix' : 'correct', n = s.get('select count(*) n from production_jobs where type=? and campaign_id=?', type, campaign)!.n
  return enqueue(s, type, { campaign, round: n + 1, note, ...(images?.length ? { images } : {}) }, { campaign })
}
