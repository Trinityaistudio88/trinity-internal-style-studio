import { currentBatch } from './month.ts'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { Store, id, now, sha, stable, type Row } from './db.ts'
import { BOGOTA_OFFSET, TIMEZONE } from './policy.ts'
import { certify } from './sentinel.ts'
export type Platform = 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'linkedin'
export type Pub = { platform: Platform; accountId: string; contentType: 'reel' | 'carousel' | 'static' | 'story'; caption: string; title?: string; hashtags?: string[]; media: { url: string; type: string; checksum: string; width: number; height: number; seconds?: number; altText?: string }[]; cover?: string; publishAt: string }
const LIMITS: Record<Platform, { caption: number; title?: number; tags: number; maxSeconds: number; maxImages: number }> = {
  instagram: { caption: 2200, tags: 30, maxSeconds: 90, maxImages: 10 }, tiktok: { caption: 2200, tags: 30, maxSeconds: 600, maxImages: 10 }, youtube: { caption: 5000, title: 100, tags: 15, maxSeconds: 60, maxImages: 0 },
  facebook: { caption: 2200, tags: 30, maxSeconds: 90, maxImages: 10 }, linkedin: { caption: 3000, tags: 30, maxSeconds: 600, maxImages: 9 },
}
const STORIES: Platform[] = ['instagram', 'facebook']
// A bare local time such as "2027-01-05 09:00" means Bogotá time.
export function bogota(t: string): string {
  const v = /[zZ]|[+-]\d\d:\d\d$/.test(t) ? t : `${t.trim().replace(' ', 'T')}${/T?\d\d:\d\d:\d\d$/.test(t) ? '' : ':00'}${BOGOTA_OFFSET}`
  const d = new Date(v); if (Number.isNaN(+d)) throw new Error('unreadable date ' + t)
  return d.toISOString()
}
export function validate(p: Pub, at = Date.now()): string[] {
  const l = LIMITS[p.platform], e: string[] = [], text = compose(p)
  if (!p.accountId) e.push('no destination account')
  if (text.length > l.caption) e.push(`caption is ${text.length} of ${l.caption} characters`)
  if ((p.hashtags?.length ?? 0) > l.tags) e.push('too many hashtags')
  if (l.title && !p.title) e.push('title required'); if (l.title && (p.title?.length ?? 0) > l.title) e.push('title too long')
  if (!p.media.length) e.push('no media')
  for (const m of p.media) {
    if (!m.url.startsWith('https://')) e.push('media needs a public https address')
    const r = m.width / m.height
    if (p.contentType === 'reel' && Math.abs(r - 9 / 16) > 0.01) e.push('video must be 9:16')
    if (p.contentType === 'story' && Math.abs(r - 9 / 16) > 0.01) e.push('a story must be 9:16')
    if (!['reel', 'story'].includes(p.contentType) && (r < 0.75 - 0.01 || r > 1.92)) e.push('image ratio not supported')
    if (p.contentType === 'reel' && (!m.seconds || m.seconds > l.maxSeconds)) e.push(`video longer than ${l.maxSeconds}s or unknown length`)
  }
  if (p.contentType === 'story' && !STORIES.includes(p.platform)) e.push('stories exist only on Instagram and Facebook'); if (p.contentType === 'story' && p.media.length !== 1) e.push('a story holds one picture')
  if (p.contentType === 'carousel' && (p.media.length < 2 || p.media.length > l.maxImages)) e.push(`carousel needs 2 to ${l.maxImages} images here`)
  if (+new Date(bogota(p.publishAt)) < at + 60_000) e.push('publish time must be in the future')
  return e
}
export const compose = (p: Pub) => [p.caption.trim(), (p.hashtags ?? []).map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ')].filter(Boolean).join('\n\n')
// The approval covers these exact files, words, accounts and times. Any change needs a new approval.
export const batchHash = (pubs: Pub[]) => sha(stable(pubs.map((p) => ({ ...p, publishAt: bogota(p.publishAt) }))))
export function approve(s: Store, pubs: Pub[], by: string) {
  const h = batchHash(pubs)
  if (!by) throw new Error('approval needs the owner')
  if (!s.get('select id from owner_approvals where batch_hash=?', h)) s.insert('owner_approvals', { id: id('apr'), batch_hash: h, asset_checksums: pubs.flatMap((p) => p.media.map((m) => m.checksum)), publications: pubs, decision: 'approved', approved_by: by, created_at: now() })
  return h
}
export function toGhl(p: Pub, status: 'draft' | 'scheduled', userId?: string): Row {
  const video = p.contentType === 'reel', kind = video ? 'reel' : p.contentType === 'story' ? 'story' : 'post', b: Row = { accountIds: [p.accountId], ...(kind === 'story' ? {} : { summary: compose(p) }), type: kind, status, media: p.media.map((m, i) => ({ url: m.url, type: m.type, ...(m.altText ? { altText: m.altText } : {}), ...(video && i === 0 && p.cover ? { thumbnail: p.cover } : {}) })) }
  if (userId) b.userId = userId
  if (status === 'scheduled') b.scheduleDate = bogota(p.publishAt)
  if (p.platform === 'youtube') b.youtubePostDetails = { type: 'short', title: p.title, privacyLevel: 'public' }
  if (p.platform === 'instagram') b.instagramPostDetails = { type: kind, ...(video ? { showOnFeed: true } : {}) }
  if (p.platform === 'tiktok') { b.type = 'post'; b.tiktokPostDetails = { privacyLevel: 'PUBLIC_TO_EVERYONE', enableComment: true, enableDuet: true, enableStitch: true } }
  if (p.platform === 'facebook') b.facebookPostDetails = { type: kind }
  return b
}
export interface Ghl { accounts(): Promise<{ id: string; platform: string; name: string }[]>; create(body: Row): Promise<{ id: string }>; get(postId: string): Promise<Row> }
export class LiveGhl implements Ghl {
  token: string; location: string; f: typeof fetch
  constructor(token: string, location: string, f: typeof fetch = fetch) { this.token = token; this.location = location; this.f = f }
  async call(method: string, path: string, body?: Row, all?: string): Promise<Row> {
    const r = await this.f(`https://services.leadconnectorhq.com/social-media-posting/${all ? path.slice(1) + all : encodeURIComponent(this.location) + path}`, { method, headers: { authorization: `Bearer ${this.token}`, version: '2021-07-28', 'content-type': 'application/json', accept: 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30_000) })
    const t = await r.text()
    if (!r.ok) throw Object.assign(new Error(`GoHighLevel answered ${r.status}`), { status: r.status, ambiguous: r.status >= 500 })
    return t ? JSON.parse(t) : {}
  }
  async accounts() { const r = await this.call('GET', '/accounts'); return (r.results?.accounts ?? []).map((a: Row) => ({ id: a.id ?? a._id, platform: a.platform, name: a.name })) }
  // Account totals for a range of days. Read only.
  async statistics(from: string, to: string) {
    const a = await this.call('GET', '/accounts'), ids = (a.results?.accounts ?? []).filter((x: Row) => x.profileId && x.hasStatisticsPermissions !== false).map((x: Row) => x.profileId); if (!ids.length) throw new Error('No connected account shares its results')
    return this.call('POST', '/statistics', { profileIds: ids, currentRange: { startDate: from, endDate: to } }, `?locationId=${encodeURIComponent(this.location)}`)
  }
  async create(body: Row) { const r = await this.call('POST', '/posts', body), p = r.results?.post?._id ?? r.results?.post?.id; if (!p) throw Object.assign(new Error('GoHighLevel returned no post id'), { ambiguous: true }); return { id: p } }
  async get(postId: string) { const r = await this.call('GET', `/posts/${encodeURIComponent(postId)}`); return r.results?.post ?? r }
}
export async function schedule(s: Store, ghl: Ghl, campaign: string, pubs: Pub[], opt: { draft?: boolean; userId?: string } = {}) {
  const h = batchHash(pubs), connected = await ghl.accounts(), out: Row[] = []
  if (!opt.draft) {
    if (!s.get("select id from owner_approvals where batch_hash=? and decision='approved'", h)) throw new Error('This exact batch has no owner approval')
    const c = certify(s, [...new Set(pubs.flatMap((p) => p.media.map((m) => m.checksum)))])
    if (!c.publish) throw new Error(`Quality gate: lowest score ${c.lowest}. ${c.problems.join(' | ')}`)
  }
  for (const p of pubs) {
    const e = validate(p); if (e.length) throw new Error(`${p.platform}: ${e.join('; ')}`)
    if (!connected.some((a) => a.id === p.accountId && a.platform.toLowerCase().includes(p.platform === 'youtube' ? 'youtube' : p.platform))) throw new Error(`${p.platform}: account ${p.accountId} is not connected in GoHighLevel`)
  }
  for (const p of pubs) {
    if (!opt.draft && publishingStopped(s)) break // the emergency stop also stops a run that has already begun
    const key = sha(stable([p.platform, p.accountId, p.media.map((m) => m.checksum), bogota(p.publishAt), !!opt.draft]))
    const old = s.get('select * from publication_jobs where dedupe_key=?', key)
    if (old && old.status !== 'FAILED') { out.push({ ...old, duplicate: true }); continue }
    const row = old ?? s.insert('publication_jobs', { id: id('pub'), campaign_id: campaign, platform: p.platform, account_id: p.accountId, content_type: p.contentType, caption: compose(p), title: p.title, hashtags: p.hashtags ?? [], media: p.media, cover: p.cover, publish_at: bogota(p.publishAt), timezone: TIMEZONE, batch_hash: h, status: 'SUBMITTING', dedupe_key: key, created_at: now() })
    s.run("update publication_jobs set status='SUBMITTING',error=null where id=?", row.id)
    try {
      const r = await ghl.create(toGhl(p, opt.draft ? 'draft' : 'scheduled', opt.userId))
      s.run('update publication_jobs set status=?,provider_post_id=? where id=?', opt.draft ? 'DRAFT' : 'SCHEDULED', r.id, row.id)
    } catch (err: any) {
      // If the request may have landed, never resend it blindly: that is how duplicate posts happen.
      const st = err.status && !err.ambiguous ? 'FAILED' : 'UNCERTAIN'
      s.run('update publication_jobs set status=?,error=? where id=?', st, String(err.message), row.id); s.event('publish_alert', { id: row.id, status: st, error: err.message })
    }
    out.push(s.get('select * from publication_jobs where id=?', row.id)!)
  }
  return out
}
// "Published" is written only when the platform result says so.
export async function verifyPublished(s: Store, ghl: Ghl, due = false) {
  const out: Row[] = [], failed: Row[] = []
  for (const p of s.all(`select * from publication_jobs where status='SCHEDULED' and provider_post_id is not null${due ? " and datetime(publish_at) between datetime('now','-7 days') and datetime('now')" : ''}`)) {
    let r: Row
    // One post that cannot be read must not hide what happened to the others. Its status stays as it was.
    try { r = await ghl.get(p.provider_post_id) } catch (e: any) { failed.push({ id: p.id, platform: p.platform, status: p.status, error: `Could not check this post: ${e.message}` }); continue }
    const live = r.status === 'published' && !!(r.publishedAt || r.postId)
    const st = live ? 'PUBLISHED' : r.status === 'failed' ? 'FAILED' : r.status === 'deleted' ? 'CANCELLED' : 'SCHEDULED'
    s.insert('publication_results', { id: id('res'), publication_id: p.id, status: st, permalink: r.previewLink ?? null, raw: { status: r.status, error: r.error ?? null }, checked_at: now() })
    s.run('update publication_jobs set status=?,error=? where id=?', st, r.error ?? null, p.id)
    if (st === 'FAILED') s.event('publish_alert', { id: p.id, error: r.error })
    out.push({ id: p.id, platform: p.platform, status: st })
  }
  // When nothing could be read, GoHighLevel itself is away: say that once instead of once per post.
  if (failed.length && !out.length) throw new Error(failed[0].error)
  for (const f of failed) if (!s.get("select id from system_events where kind='publish_alert' and json_extract(detail,'$.id')=? and json_extract(detail,'$.error')=?", f.id, f.error)) s.event('publish_alert', { id: f.id, error: f.error })
  return [...out, ...failed]
}
// GoHighLevel fetches media by address. The link is signed, names one file and expires a week after the post.
export const signature = (secret: string, checksum: string, exp: number) => createHmac('sha256', secret).update(`${checksum}.${exp}`).digest('hex')
export function signedUrl(base: string, secret: string, checksum: string, publishAt: string) { const exp = Math.floor(+new Date(bogota(publishAt)) / 1000) + 7 * 86400; return `${base}/signed/${checksum}/${exp}/${signature(secret, checksum, exp)}` }
export function checkSigned(secret: string, checksum: string, exp: string, sig: string) { const w = Buffer.from(signature(secret, checksum, +exp)), g = Buffer.from(sig); return +exp * 1000 > Date.now() && w.length === g.length && timingSafeEqual(w, g) }
// A link works on the internet only while the owner's approval stands: it must be in an approved batch, exactly as approved, and that batch
// must be the current version of the piece or already on its way. The emergency stop closes every link.
export function isPublic(s: Store, path: string): boolean {
  if (publishingStopped(s)) return false
  return s.all("select a.batch_hash,a.publications,(select j.campaign_id from production_jobs j where j.type='prepare' and json_extract(j.output,'$.batch')=a.batch_hash) c from owner_approvals a where a.decision='approved' and instr(a.publications,?)>0", path).some((a) =>
    (JSON.parse(a.publications) as Pub[]).some((p) => [p.cover, ...p.media.map((m) => m.url)].some((u) => u && new URL(u).pathname === path)) &&
    ((!!a.c && currentBatch(s, a.c)?.batch === a.batch_hash) || !!s.get("select id from publication_jobs where batch_hash=? and status in ('SUBMITTING','SCHEDULED','UNCERTAIN','PUBLISHED')", a.batch_hash)))
}
export function prepare(s: Store, campaign: string, o: { base: string; secret: string; seconds?: number }): { publications: Pub[]; batch: string; missing: string[] } {
  const c = s.get('select * from campaigns where id=?', campaign); if (!c) throw new Error('unknown campaign')
  const plan = JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', campaign)!.plan), f = plan.brief.format as string
  if (f.startsWith('website')) throw new Error('Websites are delivered as a preview, not a social post')
  if (!c.publish_at) throw new Error('This campaign has no publish date')
  const kind = f === 'reel' ? 'video' : 'slide', files = s.all('select * from asset_versions a where campaign_id=? and kind=? and invalidated=0 and version=(select max(version) from asset_versions b where b.asset_key=a.asset_key) order by length(asset_key),asset_key', campaign, kind)
  const front = f === 'reel' ? s.get("select checksum from asset_versions where campaign_id=? and kind='cover' and invalidated=0 order by version desc", campaign) : undefined, missing: string[] = [], publications: Pub[] = []
  const taken = toonAccounts(s)
  for (const platform of plan.brief.platforms as Platform[]) {
    if (f === 'story' && !STORIES.includes(platform)) continue
    // The account the studio has known longest is used, so connecting another one never moves the posts.
    const d = s.all('select * from platform_destinations where platform=? and verified_at is not null order by rowid', platform).find((x) => !taken.includes(x.account_id)); if (!d) { missing.push(platform); continue }
    const cap = plan.creative?.captions?.[platform] ?? {}, text = typeof cap === 'string' ? { caption: cap } : cap
    publications.push({ platform, accountId: d.account_id, contentType: f === 'reel' ? 'reel' : f === 'story' ? 'story' : files.length > 1 ? 'carousel' : 'static', caption: text.caption ?? c.name, ...(text.title || platform === 'youtube' ? { title: String(text.title ?? c.name).slice(0, 100) } : {}), hashtags: text.hashtags ?? [], publishAt: c.publish_at, ...(front ? { cover: signedUrl(o.base, o.secret, front.checksum, c.publish_at) } : {}), media: files.map((a) => ({ url: signedUrl(o.base, o.secret, a.checksum, c.publish_at), type: kind === 'video' ? 'video/mp4' : 'image/png', checksum: a.checksum, width: a.width, height: a.height, ...(kind === 'video' ? { seconds: o.seconds ?? plan.creative?.scenes?.at(-1)?.end } : {}) })) })
  }
  return { publications, batch: batchHash(publications), missing }
}
// Accounts the owner gave to the animation studio. This studio never posts to them.
export const toonAccounts = (s: Store): string[] => JSON.parse(s.get("select value from studio_settings where id='toon_accounts'")?.value ?? '[]')
export async function syncAccounts(s: Store, ghl: Ghl) {
  const seen = await ghl.accounts()
  for (const a of seen) { const p = (['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin'] as const).find((x) => a.platform.toLowerCase().includes(x)); if (!p) continue
    if (s.get('select id from platform_destinations where platform=? and account_id=?', p, a.id)) s.run('update platform_destinations set verified_at=?,label=? where platform=? and account_id=?', now(), a.name, p, a.id); else s.insert('platform_destinations', { id: id('dst'), platform: p, account_id: a.id, label: a.name ?? p, verified_at: now() }) }
  return seen
}
// Sends every approved batch that has not gone out. Safe to run on a timer.
export const publishingStopped = (s: Store) => JSON.parse(s.get("select value from studio_settings where id='control'")?.value ?? '{}').publishing === 'stopped'
// The same problem is reported once in six hours, not at every try.
export function publishAlertOnce(s: Store, error: string) { if (!s.get("select id from system_events where kind='publish_alert' and json_extract(detail,'$.error')=? and created_at>?", error, new Date(Date.now() - 6 * 36e5).toISOString())) s.event('publish_alert', { error }) }
export async function runApproved(s: Store, ghl: Ghl, wait = 0) {
  const out: Row[] = []; if (publishingStopped(s)) return out
  let up = false
  for (const b of s.all("select a.*, j.campaign_id c from owner_approvals a join production_jobs j on j.type='prepare' and json_extract(j.output,'$.batch')=a.batch_hash where a.decision='approved'")) {
    if (publishingStopped(s)) break
    // A piece that was changed after this approval was prepared must be approved again.
    if (currentBatch(s, b.c)?.batch !== b.batch_hash) continue
    const pubs = JSON.parse(b.publications) as Pub[]; if (s.get("select count(*) n from publication_jobs where batch_hash=? and status<>'FAILED'", b.batch_hash)!.n >= pubs.length) continue
    // Three failed sends for one batch is the limit. After that the owner looks at it.
    const tries = s.get("select count(*) n,max(created_at) last from system_events where kind='publish_retry' and json_extract(detail,'$.batch')=?", b.batch_hash)!
    if (tries.n >= 3 || (tries.n && Date.now() - Date.parse(tries.last) < wait)) continue
    // GoHighLevel being away is not a failed try of this batch. Everything approved waits for it to come back.
    if (!up) { try { await ghl.accounts(); up = true } catch (e: any) { publishAlertOnce(s, e.message); out.push({ error: e.message }); break } }
    try { const r = await schedule(s, ghl, b.c, pubs); if (r.some((x) => x.status === 'FAILED')) s.event('publish_retry', { batch: b.batch_hash }); out.push(...r) } catch (e: any) { s.event('publish_retry', { batch: b.batch_hash }); s.event('publish_alert', { batch: b.batch_hash, error: e.message }); out.push({ batch: b.batch_hash, error: e.message }) }
  }
  return out
}
