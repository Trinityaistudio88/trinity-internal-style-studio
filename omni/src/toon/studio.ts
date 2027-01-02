// The animation studio: original cartoon characters only. Its records are separate from Trinity's (t), but the
// sign-ins and the monthly limit are the same ones, so everything paid or signed in goes through the main records (main).
import { join } from 'node:path'
import { Store, id, now, type Row } from '../db.ts'
import { LTX, connected, rules, spent } from '../budget.ts'
import { control, setControl } from '../brain.ts'
import { currentBatch } from '../month.ts'
import { BOGOTA_OFFSET } from '../policy.ts'
import { approve, prepare, publishingStopped, toonAccounts, type Ghl } from '../publishing.ts'
import { enqueue, requeue } from '../queue.ts'
import { saveReview } from '../sentinel.ts'
import { CANON } from './canon.ts'
export const openToon = (data: string) => new Store(join(data, 'toon.db')), toonDir = (data: string) => join(data, 'toon')
export const SHOT = 10, SHOTS = 3, SECONDS = SHOT * SHOTS, FREE_AFTER = 5, MAX_CAST = 6, MAX_WAITING = 4
export const MODELS = { 'ltx-2-3-fast': 'Lower cost', 'ltx-2-5-fast': 'Higher cost' } as const
export type ToonModel = keyof typeof MODELS
export const PLATFORMS = ['instagram', 'youtube'] as const
export type Settings = { days: number[]; time: string; model: ToonModel | null; share: number; askMe: boolean; together: string | null }
const START: Settings = { days: [2, 5], time: '17:00', model: null, share: 17, askMe: true, together: null }
export const read = (s: Store, k: string) => JSON.parse(s.get('select value from studio_settings where id=?', k)?.value ?? 'null')
export const write = (s: Store, k: string, v: unknown) => { s.run('insert into studio_settings (id,value,updated_at) values (?,?,?) on conflict(id) do update set value=excluded.value,updated_at=excluded.updated_at', k, JSON.stringify(v), now()) }
export const settings = (t: Store): Settings => ({ ...START, ...read(t, 'toon'), ...(read(t, 'toon-auto-opt-in-v1') === true ? {} : { askMe: true }) })
export function setSettings(t: Store, a: Row): Settings {
  const c = { ...settings(t) } as Row
  for (const [k, v] of Object.entries(a)) {
    const ok = k === 'days' ? Array.isArray(v) && v.length > 0 && v.length <= 7 && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 6) : k === 'time' ? /^([01]\d|2[0-3]):[0-5]\d$/.test(v) : k === 'share' ? typeof v === 'number' && v >= 0 && v <= 25 : k === 'askMe' ? typeof v === 'boolean' : false
    if (!ok) throw new Error('Invalid setting ' + k)
    c[k] = k === 'days' ? [...new Set(v as number[])].sort() : v
  }
  t.tx(() => { write(t, 'toon', c); if (Object.hasOwn(a, 'askMe')) write(t, 'toon-auto-opt-in-v1', a.askMe === false) }); return settings(t)
}

// ---- Characters ----
export type Character = { id: string; name: string; notes: string; images: string[]; sheet: string | null }
export const cast = (t: Store): Character[] => read(t, 'cast') ?? []
const picture = (t: Store, x: unknown) => { const a = t.get("select id from asset_versions where id=? and kind='upload' and invalidated=0 and provider='owner'", String(x ?? '')); if (!a) throw new Error('One of the pictures is no longer here. Add it again.'); return a.id as string }
export function saveCharacter(t: Store, a: Row): Character {
  const l = cast(t), old = l.find((c) => c.id === a.id), name = String(a.name ?? '').trim().slice(0, 40), images = [...new Set((Array.isArray(a.images) ? a.images : []).map((x: unknown) => picture(t, x)))] as string[]
  if (a.id && !old) throw new Error('This character is no longer here')
  if (!name) throw new Error('Give the character a name')
  if (!images.length || images.length > 4) throw new Error('Add 1 to 4 pictures of the character')
  if (l.some((c) => c.id !== a.id && c.name.toLowerCase() === name.toLowerCase())) throw new Error('Another character already has this name')
  if (!old && l.length >= MAX_CAST) throw new Error(`The studio works with up to ${MAX_CAST} characters`)
  const notes = (String(a.notes ?? '').trim() || CANON[name] || '').slice(0, 900), same = !!old && old.name === name && old.notes === notes && old.images.join() === images.join(), c: Character = { id: old?.id ?? id('chr'), name, notes, images, sheet: same ? old.sheet : null }
  write(t, 'cast', old ? l.map((x) => (x.id === c.id ? c : x)) : [...l, c])
  if (!c.sheet) enqueue(t, 'toon_sheet', { character: c.id, images, name, notes, at: now() })
  return c
}
export function removeCharacter(t: Store, cid: string) { write(t, 'cast', cast(t).filter((c) => c.id !== cid)); return { ok: true } }
export function setTogether(t: Store, x: string | null) { write(t, 'toon', { ...settings(t), together: x ? picture(t, x) : null }); return { ok: true } }

// ---- Money: one counter with Trinity, and a share of it for animation ----
export const toonSpent = (main: Store) => Math.round((main.get("select coalesce(sum(case when cost_usd is null then reserved_usd else cost_usd end),0) n from paid_calls where campaign_id like 'toon!_%' escape '!' and month=?", new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 7))!.n as number) * 1e4) / 1e4
export const shotUsd = (m: ToonModel) => LTX[m] * SHOT
// Null when the next shot can be paid for. Otherwise the reason in plain words.
export function moneyReason(main: Store, t: Store, usd: number): string | null {
  const r = rules(main), share = settings(t).share
  if (!connected(main)['ltx-video']) return 'LTX video is not connected yet'
  if (!r.on['ltx-video']) return 'LTX video is switched off in the AI Manager'
  if (control(main).production !== 'on') return 'The main studio is stopped, and it pays for the video shots'
  if (toonSpent(main) + usd > share + 1e-9) return `The animation share of $${share} for this month is used up`
  if (spent(main) + usd > r.limit + 1e-9) return `The monthly limit of $${r.limit} is used up`
  return null
}

// ---- Time ----
// Free posting times in Bogotá, at least 90 minutes from now, so there is time to send.
export function nextSlots(t: Store, n: number, from = Date.now()): string[] {
  const c = settings(t), out: string[] = [], used = new Set([...t.all("select publish_at from campaigns where publish_at is not null and status not in ('DROPPED','HELD')"), ...t.all("select publish_at from content_calendar where status='PLANNED'")].map((r) => +new Date(r.publish_at)))
  for (let d = 0; out.length < n && d < 200; d++) {
    const day = new Date(from - 5 * 36e5 + d * 864e5); if (!c.days.includes(day.getUTCDay())) continue
    const at = new Date(`${day.toISOString().slice(0, 10)}T${c.time}:00${BOGOTA_OFFSET}`); if (+at < from + 90 * 60_000 || used.has(+at)) continue
    out.push(at.toISOString())
  }
  return out
}

// ---- Episodes ----
// MAKING, READY (waits for a yes), HELD (a check failed), DROPPED, OWNER_OK, AUTO_OK
export const planOf = (t: Store, c: string) => JSON.parse(t.get('select plan from production_plans where campaign_id=? order by version desc', c)!.plan) as Row
export function savePlan(t: Store, c: string, plan: Row) { const v = (t.get('select max(version) v from production_plans where campaign_id=?', c)?.v ?? 0) + 1; t.insert('production_plans', { id: id('pln'), campaign_id: c, version: v, plan, created_at: now() }) }
export const status = (t: Store, c: string, s?: string): string => { if (s) t.run('update campaigns set status=? where id=?', s, c); return t.get('select status from campaigns where id=?', c)?.status }
export function newEpisode(t: Store, idea: Row, o: { publishAt?: string | null; calendar?: string; test?: boolean; model: ToonModel; twinOf?: string; plan?: Row }): string {
  const c = id('toon'); t.insert('campaigns', { id: c, name: String(idea.title).slice(0, 120), mode: 'SMART', status: 'MAKING', publish_at: o.publishAt ?? null, created_at: now() })
  savePlan(t, c, { ...(o.plan ?? {}), idea, model: o.model, ...(o.test ? { test: true } : {}), ...(o.twinOf ? { twinOf: o.twinOf } : {}), brief: { format: 'reel', platforms: [...PLATFORMS] } })
  if (o.calendar) t.run("update content_calendar set status='MAKING',campaign_id=? where id=?", c, o.calendar)
  return c
}
export function hold(t: Store, c: string, why: string) { status(t, c, 'HELD'); write(t, 'why:' + c, why); t.event('toon_held', { campaign: c, why }); return { held: why } }
export const ownerYes = (t: Store) => t.get("select count(*) n from campaigns where status='OWNER_OK'")!.n as number
export const autoOn = (t: Store) => !settings(t).askMe && ownerYes(t) >= FREE_AFTER
// Writes the exact posts for the current video, time and accounts.
export function preparePosts(t: Store, c: string) {
  const base = process.env.TRI_PUBLIC_URL, secret = process.env.TRI_MEDIA_SECRET; if (!base || !secret) throw new Error('The public address for videos is not set on the server')
  const out = prepare(t, c, { base, secret, seconds: SECONDS })
  t.insert('production_jobs', { id: id('job'), campaign_id: c, type: 'prepare', input: {}, output: out, status: 'done', attempts: 1, max_attempts: 1, idempotency_key: id('prepare'), run_after: 0, created_at: now(), updated_at: now() }); return out
}
function release(t: Store, c: string, by: 'owner' | 'auto', at = Date.now()) {
  const row = t.get('select * from campaigns where id=?', c)!
  if (!row.publish_at || +new Date(row.publish_at) < at + 15 * 60_000) t.run('update campaigns set publish_at=? where id=?', nextSlots(t, 1, at)[0], c)
  const p = preparePosts(t, c); if (!p.publications.length) throw new Error('Choose the Instagram and YouTube accounts for your characters first')
  if (by === 'auto' && p.missing.length) throw new Error('Not every account is connected')
  approve(t, p.publications, by === 'owner' ? 'owner' : `owner rule: posts by itself after ${FREE_AFTER} approved videos`); status(t, c, by === 'owner' ? 'OWNER_OK' : 'AUTO_OK')
  return { publishAt: t.get('select publish_at from campaigns where id=?', c)!.publish_at as string, missing: p.missing }
}
// Your yes covers the video and words you saw. A posting time that has passed moves to the next free one.
export function approveEpisode(t: Store, c: string, seen: string, anyway = false, at = Date.now()) {
  const s = status(t, c), b = currentBatch(t, c); if (!['READY', 'HELD'].includes(s) || !b) throw new Error('This video is not waiting for your answer')
  if (b.batch !== seen) throw new Error('This video changed since you opened it. Look at it again.')
  if (publishingStopped(t)) throw new Error('Posting is stopped. Start the studio first.')
  if (s === 'HELD') {
    if (!anyway) throw new Error('This video did not pass a check')
    const v = videoOf(t, c)!; saveReview(t, v.checksum, 'creative', 'owner', [{ unit: 'whole', score: 100, findings: ['The owner chose to post it'] }], true)
  }
  return release(t, c, 'owner', at)
}
// The end of the line. A video with a failed check is kept for you to look at and never posts by itself.
export function finish(t: Store, c: string, failed: string | null = null) {
  const plan = planOf(t, c); if (!t.get('select publish_at from campaigns where id=?', c)!.publish_at) t.run('update campaigns set publish_at=? where id=?', nextSlots(t, 1)[0], c)
  const p = preparePosts(t, c); if (failed) return hold(t, c, failed)
  status(t, c, 'READY')
  if (plan.test || !autoOn(t) || publishingStopped(t) || p.missing.length) return { waiting: 'your yes' }
  return { posts: release(t, c, 'auto').publishAt }
}
export const videoOf = (t: Store, c: string) => t.get("select * from asset_versions where campaign_id=? and kind='video' and invalidated=0 order by version desc", c)
export function drop(t: Store, c: string) { if (!['READY', 'HELD', 'MAKING'].includes(status(t, c))) throw new Error('This video was already approved'); status(t, c, 'DROPPED'); t.run("update content_calendar set status='REMOVED' where campaign_id=?", c); return { ok: true } }
export function remake(t: Store, c: string) {
  if (!['READY', 'HELD'].includes(status(t, c))) throw new Error('This video cannot be made again now')
  const p = planOf(t, c), row = t.get('select publish_at from campaigns where id=?', c)!; drop(t, c)
  const n = newEpisode(t, p.idea, { publishAt: nextSlots(t, 1)[0] ?? row.publish_at, model: settings(t).model ?? p.model }); enqueue(t, 'toon_direct', { campaign: n }, { campaign: n }); return { campaign: n }
}

// ---- The first video, made with both qualities ----
export function startTest(main: Store, t: Store) {
  const l = cast(t); if (!l.length) throw new Error('Add your characters first'); if (l.some((c) => !c.sheet)) throw new Error('Claude is still studying your characters. Try again in a few minutes.')
  if (t.get("select id from production_jobs where type='toon_ideas' and status in ('queued','running') and json_extract(input,'$.test')=1") || t.all("select id from campaigns where status='MAKING'").some((c) => planOf(t, c.id).test)) throw new Error('The test is already being made')
  const why = moneyReason(main, t, (shotUsd('ltx-2-3-fast') + shotUsd('ltx-2-5-fast')) * SHOTS); if (why) throw new Error(why)
  return enqueue(t, 'toon_ideas', { test: true, n: 1, at: now() })
}
// Choosing a quality is also the start signal for the automatic work.
export function choose(t: Store, c: string) {
  const p = planOf(t, c); if (!p.test) throw new Error('This is not a test video'); if (!videoOf(t, c)) throw new Error('This video is not finished')
  write(t, 'toon', { ...settings(t), model: p.model })
  const pair = p.twinOf ?? c; for (const x of t.all("select id from campaigns where status in ('READY','HELD','MAKING')")) if (x.id !== c && (x.id === pair || planOf(t, x.id).twinOf === pair)) status(t, x.id, 'DROPPED')
  setControl(t, { autopilot: true, production: 'on', publishing: 'on' }); return { model: p.model }
}
export const stop = (t: Store) => ({ ...setControl(t, { production: 'paused', publishing: 'stopped' }), alreadyScheduled: t.get("select count(*) n from publication_jobs where status='SCHEDULED'")!.n })
export const start = (t: Store) => setControl(t, { production: 'on', publishing: 'on' })

// ---- Accounts ----
export async function accounts(main: Store, t: Store, ghl: Ghl) {
  const mine = new Set(t.all('select account_id from platform_destinations where verified_at is not null').map((r) => r.account_id)), trinity = new Set(main.all('select distinct account_id from publication_jobs').map((r) => r.account_id))
  return (await ghl.accounts()).flatMap((a) => { const p = PLATFORMS.find((x) => a.platform.toLowerCase().includes(x)); return p ? [{ id: a.id, name: a.name, platform: p, chosen: mine.has(a.id), trinity: trinity.has(a.id) }] : [] })
}
export async function claim(main: Store, t: Store, ghl: Ghl, a: Row) {
  const all = await accounts(main, t, ghl), want: Row[] = []
  for (const p of PLATFORMS) { if (!a[p]) continue; const x = all.find((y) => y.id === a[p] && y.platform === p); if (!x) throw new Error('This account is not connected in GoHighLevel'); if (x.trinity) throw new Error(`Trinity already posts to ${x.name}. Choose another account for your characters.`); want.push(x) }
  t.tx(() => { t.run('update platform_destinations set verified_at=null'); for (const x of want) t.run('insert into platform_destinations (id,platform,account_id,label,verified_at) values (?,?,?,?,?) on conflict(platform,account_id) do update set verified_at=excluded.verified_at,label=excluded.label', id('dst'), x.platform, x.id, x.name ?? x.platform, now()) })
  // Trinity never posts to an account that was ever given to the characters.
  write(main, 'toon_accounts', [...new Set([...toonAccounts(main), ...want.map((x) => x.id)])])
  return { chosen: want.map((x) => x.name) }
}

// ---- The clock ----
export function tick(main: Store, t: Store, at = Date.now()) {
  const c = control(t), k = settings(t); if (!c.autopilot || c.production !== 'on' || !k.model || !cast(t).length || cast(t).some((x) => !x.sheet)) return null
  const from = new Date(at).toISOString(), week = new Date(at + 7 * 864e5).toISOString(), soon = new Date(at + 5 * 864e5).toISOString()
  const have = t.get("select count(*) n from content_calendar where status<>'REMOVED' and publish_at>? and publish_at<=?", from, week)!.n as number, short = Math.min(k.days.length - have, nextSlots(t, 7, at).filter((x) => x <= week).length)
  let planned = false
  if (short > 0) planned = !enqueue(t, 'toon_ideas', { n: short }, { key: 'toon_ideas:' + new Date(at - 5 * 36e5).toISOString().slice(0, 10) }).duplicate
  let started = 0, waiting = t.get("select count(*) n from campaigns where status in ('READY','MAKING')")!.n as number
  for (const r of t.all("select * from content_calendar where status='PLANNED' and publish_at<=? order by publish_at", soon)) {
    // Videos that wait for your yes are not piled up: that would only spend money.
    if (waiting >= MAX_WAITING || moneyReason(main, t, shotUsd(k.model) * SHOTS)) break
    if (+new Date(r.publish_at) < at + 36e5) { t.run("update content_calendar set publish_at=? where id=?", nextSlots(t, 1, at)[0], r.id); continue }
    const e = newEpisode(t, JSON.parse(r.raw), { publishAt: r.publish_at, calendar: r.id, model: k.model }); enqueue(t, 'toon_direct', { campaign: e }, { campaign: e }); started++; waiting++
  }
  return { planned, started }
}
// Work that paused for a limit goes on by itself once the limit is gone.
export function toonWake(main: Store, t: Store) {
  let n = 0; const resting = main.get("select count(*) n from subscription_entitlements where provider in ('claude-code','codex-image') and suspended=1")!.n > 0
  for (const j of t.all("select id,error,campaign_id from production_jobs where status='paused'")) { const money = /^Money: /.test(j.error ?? ''); if (money ? !moneyReason(main, t, shotUsd(j.campaign_id ? planOf(t, j.campaign_id).model : 'ltx-2-5-fast')) : !resting) n += requeue(t, j.id) }
  return n
}

// ---- What the page shows ----
export function addViews(t: Store, a: Row) {
  const p = t.get("select id from publication_jobs where campaign_id=? and platform=? and status in ('SCHEDULED','PUBLISHED')", a.campaign, a.platform); if (!p) throw new Error('This video was not posted there')
  if (!Number.isInteger(a.views) || a.views < 0) throw new Error('Type the number of views')
  t.run("delete from performance_metrics where publication_id=? and metric='views'", p.id); t.insert('performance_metrics', { id: id('met'), publication_id: p.id, metric: 'views', value: a.views, source: 'owner', captured_at: now() }); return { ok: true }
}
export const results = (t: Store) => t.all("select c.id,c.name title,sum(m.value) views from performance_metrics m join publication_jobs p on p.id=m.publication_id join campaigns c on c.id=p.campaign_id where m.metric='views' group by c.id order by views desc limit 20")
const STEP: Record<string, string> = { toon_direct: 'Writing the story', toon_picture: 'Drawing', toon_clip: 'Animating', toon_edit: 'Adding sound', toon_review: 'Last check' }
export function view(main: Store, t: Store) {
  const k = settings(t), c = control(t), img = (x: string) => t.get('select checksum from asset_versions where id=?', x)?.checksum ?? null, ghl = t.all('select platform,label from platform_destinations where verified_at is not null')
  const episodes = t.all("select * from campaigns where status<>'DROPPED' order by coalesce(publish_at,created_at) desc limit 60").map((e) => {
    const p = planOf(t, e.id), v = videoOf(t, e.id), j = t.get("select type,status,error,id from production_jobs where campaign_id=? and type<>'prepare' order by rowid desc", e.id), b = currentBatch(t, e.id), posts = b ? t.all('select platform,status,error from publication_jobs where batch_hash=?', b.batch) : [], views = Object.fromEntries(t.all("select p.platform,m.value from performance_metrics m join publication_jobs p on p.id=m.publication_id where p.campaign_id=? and m.metric='views'", e.id).map((x) => [x.platform, x.value]))
    const failed = b ? t.get("select json_extract(detail,'$.error') e from system_events where kind='publish_alert' and json_extract(detail,'$.batch')=? order by rowid desc", b.batch)?.e : null
    return { id: e.id, title: p.story?.title ?? e.name, gag: p.idea?.gag ?? '', status: e.status, publishAt: e.publish_at, test: !!p.test, pair: p.test ? p.twinOf ?? e.id : null, model: p.model, video: v?.checksum ?? null, still: t.get("select checksum from asset_versions where campaign_id=? and kind='image' and invalidated=0 order by asset_key", e.id)?.checksum ?? null, caption: b?.publications?.[0]?.caption ?? p.story?.caption ?? '', batch: b?.batch ?? null, why: read(t, 'why:' + e.id), step: e.status === 'MAKING' ? STEP[j?.type ?? ''] ?? 'Waiting' : null, job: j && ['dead', 'paused', 'waiting_owner', 'blocked'].includes(j.status) && e.status === 'MAKING' ? { id: j.id, status: j.status, error: j.error } : null, posts, sendProblem: posts.find((x) => x.error)?.error ?? (posts.length ? null : failed) ?? null, views }
  })
  return { running: c.production === 'on' && c.publishing === 'on', autopilot: c.autopilot, settings: k, cast: cast(t).map((x) => ({ ...x, pictures: x.images.map(img) })), together: k.together ? { id: k.together, picture: img(k.together) } : null, accounts: ghl, yes: ownerYes(t), need: FREE_AFTER, auto: autoOn(t), money: { spent: toonSpent(main), share: k.share, total: spent(main), limit: rules(main).limit, problem: moneyReason(main, t, 0.01) }, test: { usd: +((shotUsd('ltx-2-3-fast') + shotUsd('ltx-2-5-fast')) * SHOTS).toFixed(2), thinking: !!t.get("select id from production_jobs where type='toon_ideas' and status in ('queued','running') and json_extract(input,'$.test')=1") }, models: Object.fromEntries(Object.entries(MODELS).map(([m, n]) => [m, { name: n, usd: +(shotUsd(m as ToonModel) * SHOTS).toFixed(2) }])), planned: t.all("select id,topic title,publish_at from content_calendar where status='PLANNED' order by publish_at"), stuck: t.all("select id,type,status,error,input from production_jobs where campaign_id is null and status in ('dead','waiting_owner','blocked','paused') and updated_at>? order by rowid desc", new Date(Date.now() - 2 * 864e5).toISOString()).filter((j) => { const i = JSON.parse(j.input); return j.type !== 'toon_sheet' || cast(t).some((x) => x.id === i.character && !x.sheet && x.images.join() === i.images.join() && x.notes === i.notes && x.name === i.name) }).map(({ input: _, ...j }) => j), episodes, results: results(t) }
}
export const sameWords = (a: string, b: string, tokens: (x: string) => string[]) => { const x = new Set(tokens(a)), y = new Set(tokens(b)); return [...x].filter((w) => y.has(w)).length / (Math.min(x.size, y.size) || 1) }
