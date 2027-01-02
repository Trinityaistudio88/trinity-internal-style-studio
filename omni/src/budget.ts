// Paid AI services, inside one monthly limit. The owner authorized $25 a month in total for the four services below, spent automatically.
// Only the gateway holds these keys and only the gateway spends. The worker, where Claude runs, leaves a request here and waits for the result.
// Money is set aside before a request leaves and is only released when the service certainly did not charge. Anything unclear counts as spent.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { Store, now, sha, stable, type Row } from './db.ts'
import { control } from './brain.ts'
export const MONTHLY_MAX_USD = 25
export type Service = 'ltx-video' | 'gemini-api' | 'relaymodels' | 'neokens'
export const SERVICES: Record<Service, { name: string; job: string; does: string }> = {
  'ltx-video': { name: 'LTX video', job: 'video', does: 'Realistic moving shots, made from your pictures' },
  'gemini-api': { name: 'Gemini pictures', job: 'image', does: 'Makes pictures when ChatGPT reaches its limit' },
  relaymodels: { name: 'RelayModels', job: 'text', does: 'Small text jobs when Claude reaches its limit' },
  neokens: { name: 'Neokens', job: 'text', does: 'Small text jobs when Claude reaches its limit' },
}
const NAMES = Object.keys(SERVICES) as Service[]
// LTX prices per second at 1080x1920 and 1920x1080, read on docs.ltx.io/pricing on 2026-12-31. Clips are 6, 8 or 10 seconds.
export const LTX = { 'ltx-2-5-fast': 0.13, 'ltx-2-5-pro': 0.17, 'ltx-2-3-fast': 0.06, 'ltx-2-3-pro': 0.08 } as const
export const CLIP_SECONDS = 6, CLIPS_PER_REEL = 2
// Gemini 3.1 Flash Image, dollars per million tokens. A 2K picture is 1,680 picture tokens, about $0.10; more is set aside for the prompt and references.
const GEMINI = { in: 0.5, text: 3, image: 60, reserve: 0.15 }
export class NotCharged extends Error {}
const month = (t = Date.now()) => new Date(t - 5 * 36e5).toISOString().slice(0, 7), cents = (n: number) => Math.ceil(n * 1e4) / 1e4 + 0
const setting = (s: Store, k: string) => JSON.parse(s.get('select value from studio_settings where id=?', k)?.value ?? 'null'), save = (s: Store, k: string, v: unknown) => s.run('insert into studio_settings (id,value,updated_at) values (?,?,?) on conflict(id) do update set value=excluded.value,updated_at=excluded.updated_at', k, v as any, now())
export const rules = (s: Store): { limit: number; on: Record<Service, boolean> } => { const v = setting(s, 'ai_manager') ?? {}; return { limit: Math.min(MONTHLY_MAX_USD, v.limit ?? MONTHLY_MAX_USD), on: { 'ltx-video': true, 'gemini-api': true, relaymodels: true, neokens: true, ...v.on } } }
export function setRules(s: Store, a: Row) {
  const r = rules(s)
  if (a.limit !== undefined) { const n = Number(a.limit); if (!(n >= 0 && n <= MONTHLY_MAX_USD)) throw new Error(`The limit can be $0 to $${MONTHLY_MAX_USD}. Ask Claude to raise the maximum.`); r.limit = n }
  for (const [k, v] of Object.entries(a.on ?? {})) { if (!(k in SERVICES) || typeof v !== 'boolean') throw new Error('Unknown service'); r.on[k as Service] = v }
  save(s, 'ai_manager', r); s.event('ai_rules', r); return r
}
export const spent = (s: Store, m = month()) => cents(s.get("select coalesce(sum(case when cost_usd is null then reserved_usd else cost_usd end),0) n from paid_calls where month=?", m)!.n - 1e-9)
// What the gateway last reported about its keys. The worker never sees a key, only yes or no.
export const connected = (s: Store): Record<Service, boolean> => ({ 'ltx-video': false, 'gemini-api': false, relaymodels: false, neokens: false, ...setting(s, 'ai_connected') })
export const usable = (s: Store, p: Service, usd = 0.01) => connected(s)[p] && rules(s).on[p] && spent(s) + usd <= rules(s).limit

// ---- The worker's side ----
export const payId = (provider: string, input: Row) => 'paid_' + sha(stable({ provider, input })).slice(0, 32)
// The same request is never paid for twice: it has one id, and a finished one is handed back.
export async function ask(s: Store, provider: Service, campaign: string | null, input: Row, o: { wait?: number; every?: number } = {}): Promise<Row | null> {
  const pid = payId(provider, input), read = () => s.get('select * from paid_calls where id=?', pid), old = read()
  if (old?.status === 'done') { const r = JSON.parse(old.output); if (!r.file || existsSync(r.file)) return r }
  if (!usable(s, provider)) return null
  if (!old) s.insert('paid_calls', { id: pid, provider, campaign_id: campaign, input, status: 'waiting', month: month(), reserved_usd: 0, created_at: now(), updated_at: now() })
  else if (old.status === 'refused') s.run("update paid_calls set status='waiting',error=null,updated_at=? where id=? and status='refused'", now(), pid)
  else if (!['waiting', 'running'].includes(old.status)) return null
  const start = Date.now(), wait = o.wait ?? 20 * 60_000
  for (;;) {
    const r = read()!
    if (r.status === 'done') return JSON.parse(r.output)
    if (['failed', 'refused'].includes(r.status)) return null
    // Nobody picked it up: take it back, so it cannot be paid for after the studio has moved on.
    if (r.status === 'waiting' && Date.now() - start > Math.min(wait, 90_000) && s.run("update paid_calls set status='refused',error='The gateway did not answer',updated_at=? where id=? and status='waiting'", now(), pid)) return null
    if (Date.now() - start > wait) return null
    await new Promise((k) => setTimeout(k, o.every ?? 1500))
  }
}

// ---- The gateway's side ----
type Http = typeof fetch
export type Keys = { ltx?: string; gemini?: string; geminiModel: string; text: Partial<Record<Helper, { key: string; base: string; models: Model[] }>> }
export type Helper = 'relaymodels' | 'neokens'
export type Model = { id: string; in: number; out: number; weight?: number }
// "name=0.2/0.8,other=1/4": dollars per million input and output tokens. A model without both prices is left out, because the limit could not be kept.
export const readModels = (list: string): Model[] => list.split(',').flatMap((x) => { const m = x.trim().match(/^([\w./:@-]{1,80})=(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/); return m && +m[2] > 0 && +m[3] > 0 ? [{ id: m[1], in: +m[2], out: +m[3] }] : [] })
export function keysFrom(e: NodeJS.ProcessEnv): Keys {
  const text: Keys['text'] = {}
  for (const [p, n, home] of [['relaymodels', 'RELAY', 'https://api.relaymodels.com/v1'], ['neokens', 'NEOKENS', 'https://api.v2.neokens.com/v1']] as const) {
    const key = e[n + '_API_KEY'], base = (e[n + '_BASE_URL'] || home).replace(/\/+$/, ''), models = readModels([e[n + '_MODELS'], e[n + '_MODEL'] && `${e[n + '_MODEL']}=${e[n + '_PRICE_IN']}/${e[n + '_PRICE_OUT']}`].filter(Boolean).join(','))
    // Prices come from the service's own public list. Without one the limit cannot be kept, so the service stays locked.
    if (key && /^https:\/\/[a-z0-9.-]+(\/|$)/i.test(base)) text[p] = { key, base, models: models.filter((m, n) => models.findIndex((x) => x.id === m.id) === n) }
  }
  return { ltx: e.LTX_API_KEY || undefined, gemini: e.GEMINI_API_KEY || undefined, geminiModel: e.GEMINI_MODEL || 'gemini-3.1-flash-image', text }
}
export const has = (k: Keys, p: Service) => p === 'ltx-video' ? !!k.ltx : p === 'gemini-api' ? !!k.gemini : !!k.text[p]?.models.length
const MAX_OUT = 6000
// RelayModels charges 4 rubles per million tokens times a model's weight and does not publish how much more written tokens weigh.
// So 0.08 dollars is counted instead of about 0.05, and written tokens eight times: the limit is reached early rather than late.
const RELAY_UNIT = 0.08, RELAY_OUT = 8, NOT_TEXT = /transcribe|image|tts|embed|uncensored|abliterated|-cursor$/i
export const LISTS: Record<Helper, string> = { relaymodels: 'https://relaymodels.com/llms.txt', neokens: 'https://v2.neokens.com/pricing.md' }
export function readPrices(p: Helper, page: string): Model[] {
  return page.split('\n').flatMap((l) => {
    const c = l.split('|').map((x) => x.trim())
    if (p === 'relaymodels') { const w = Number(c[5]?.match(/^×(\d+(?:\.\d+)?)$/)?.[1]); return /^[\w.:@-]+$/.test(c[0]) && w > 0 && c[4] === 'text' && !NOT_TEXT.test(c[0]) ? [{ id: c[0], in: w * RELAY_UNIT, out: w * RELAY_UNIT * RELAY_OUT, weight: w }] : [] }
    // The smallest pack has the highest price per token, so that one is counted.
    const w = Number(c[3]?.match(/^(\d+(?:\.\d+)?)×$/)?.[1]), usd = Number(c[4]?.match(/^\$(\d+(?:\.\d+)?)$/)?.[1]); return /^[\w.:@-]+$/.test(c[2] ?? '') && w > 0 && usd > 0 && !NOT_TEXT.test(c[2]) ? [{ id: c[2], in: usd, out: usd, weight: w }] : []
  })
}
// Reads both price lists and keeps the models this key may use. When a page is away, the last list that was read stays.
export async function refreshPrices(s: Store, k: Keys, http: Http = fetch) {
  const kept = (setting(s, 'ai_prices') ?? {}) as Partial<Record<Helper, Model[]>>
  for (const [p, t] of Object.entries(k.text) as [Helper, NonNullable<Keys['text']['neokens']>][]) {
    try {
      const [page, mine] = await Promise.all([http(LISTS[p], { redirect: 'error', signal: AbortSignal.timeout(30_000) }).then((r) => { if (!r.ok) throw new Error('price list ' + r.status); return r.text() }), http(t.base + '/models', { headers: { authorization: 'Bearer ' + t.key }, redirect: 'error', signal: AbortSignal.timeout(30_000) }).then(async (r) => { if (!r.ok) throw new Error('models ' + r.status); return new Set(((await json(r)).data ?? []).map((x: Row) => x.id)) })])
      const l = readPrices(p, page).filter((m) => mine.has(m.id)); if (l.length) kept[p] = l
    } catch (e: any) { console.error(`${p}: ${clean(e.message, t.key)}; the last known prices stay`) }
    const typed = t.models.filter((m) => m.weight == null); t.models = [...typed, ...(kept[p] ?? []).filter((m) => !typed.some((x) => x.id === m.id))]
  }
  save(s, 'ai_prices', kept); publish(s, k)
}
const publish = (s: Store, k: Keys) => { save(s, 'ai_connected', Object.fromEntries(NAMES.map((p) => [p, has(k, p)]))); save(s, 'ai_models', Object.fromEntries(Object.entries(k.text).map(([p, x]) => [p, x!.models]))) }
const modelOf = (k: Keys, p: Helper, i: Row) => { const m = k.text[p]!.models.find((x) => x.id === i.model); if (!m) throw new NotCharged('This model has no saved price'); return m }
// The manager's choice between every priced model of both helpers, by fixed rules and without using tokens.
// Each job names the lightest model that may do it: ideas need a stronger one than a wording fix. From there up, the lowest expected cost for one usable answer wins.
// Lighter models are only tried after those. A model that often fails becomes dearer in this sum, and one that failed most of its last tries rests.
export const LIGHTEST: Record<string, number> = { 'month plan': 1.3, corrections: 0.2 }
export function helpers(s: Store, size: number, task = 'corrections'): { provider: Helper; model: string; usd: number }[] {
  const all = (setting(s, 'ai_models') ?? {}) as Partial<Record<Helper, Model[]>>, on = rules(s).on, c = connected(s), min = LIGHTEST[task] ?? 0.2
  return (Object.entries(all) as [Helper, Model[]][]).filter(([p]) => on[p] && c[p]).flatMap(([p, l]) => l.map((m) => {
    const h = s.all("select status,error from paid_calls where provider=? and json_extract(input,'$.model')=? and status in ('done','failed') order by updated_at desc limit 10", p, m.id), ok = h.filter((x) => x.status === 'done' && !x.error).length
    return { provider: p, model: m.id, usd: (size / 2 * m.in + 1500 * m.out) / 1e6 / ((ok + 1) / (h.length + 1)), light: (m.weight ?? min) < min, rest: h.length >= 3 && ok * 2 < h.length }
  })).filter((x) => !x.rest).sort((a, b) => Number(a.light) - Number(b.light) || a.usd - b.usd).map(({ rest: _, light: _l, ...x }) => x)
}
export const unusable = (s: Store, provider: Helper, input: Row) => s.run("update paid_calls set error='The answer had the wrong shape' where id=? and status='done'", payId(provider, input))
export function estimate(p: Service, i: Row, k: Keys): number {
  if (p === 'ltx-video') { const rate = LTX[i.model as keyof typeof LTX]; if (!rate || ![6, 8, 10].includes(i.seconds)) throw new NotCharged('Unknown clip size'); return cents(rate * i.seconds) }
  if (p === 'gemini-api') return GEMINI.reserve
  const t = modelOf(k, p as Helper, i); return cents(((i.system.length + i.prompt.length + i.schema.length) / 2 * t.in + MAX_OUT * t.out) / 1e6)
}
// Pictures handed to a paid service must be the studio's own files.
const own = (data: string, f: string) => { const p = resolve(f); if (!p.startsWith(resolve(data) + sep)) throw new NotCharged('Only the studio\'s own pictures can be sent'); return p }
const jpeg = async (f: string, w: number, h: number, cover: boolean) => { const { default: sharp } = await import('sharp'); return (await sharp(readFileSync(f)).resize(w, h, { fit: cover ? 'cover' : 'inside', withoutEnlargement: !cover }).jpeg({ quality: 92 }).toBuffer()).toString('base64') }
const clean = (m: unknown, key: string) => String(m ?? '').replaceAll(key, '[key]').slice(0, 300)
const json = async (r: Response) => await r.json().catch(() => ({})) as Row
async function ltx(s: Store, r: Row, i: Row, k: Keys, data: string, http: Http, pause: number) {
  const [w, h] = i.wide ? [1920, 1080] : [1080, 1920], picture = async (f: string) => 'data:image/jpeg;base64,' + await jpeg(own(data, f), w, h, true), url = 'https://api.ltx.io/v2/image-to-video', auth = { authorization: 'Bearer ' + k.ltx }; let job = r.external_id as string | null
  if (!job) {
    // The key makes a repeated send after a restart return the same clip instead of a second charge.
    const q = await http(url, { method: 'POST', headers: { ...auth, 'content-type': 'application/json', 'idempotency-key': r.id }, body: JSON.stringify({ image_uri: await picture(i.image), ...(i.last ? { last_frame_uri: await picture(i.last) } : {}), prompt: i.prompt, model: i.model, duration: i.seconds, resolution: `${w}x${h}`, fps: 24, generate_audio: false, ...(i.camera ? { camera_motion: i.camera } : {}) }), signal: AbortSignal.timeout(120_000) }), j = await json(q)
    if (!q.ok) { const m = `LTX answered ${q.status}: ${clean(j.error?.message, k.ltx!)}`; throw q.status < 500 ? new NotCharged(m) : new Error(m) }
    if (!j.id) throw new Error('LTX gave no job number'); job = String(j.id); s.run('update paid_calls set external_id=? where id=?', job, r.id)
  }
  for (const end = Date.now() + 18 * 60_000; Date.now() < end;) {
    await new Promise((x) => setTimeout(x, pause))
    const q = await http(`${url}/${encodeURIComponent(job)}`, { headers: auth, signal: AbortSignal.timeout(30_000) }).catch(() => null); if (!q || q.status >= 500 || q.status === 429) continue
    const j = await json(q); if (!q.ok) throw new Error(`LTX answered ${q.status}: ${clean(j.error?.message, k.ltx!)}`)
    if (j.status === 'failed') { const m = 'LTX could not make it: ' + clean(j.error?.message, k.ltx!); throw j.error?.type === 'insufficient_funds_error' ? new NotCharged(m) : new Error(m) }
    if (j.status === 'completed') {
      const v = new URL(j.result?.video_url ?? ''); if (v.protocol !== 'https:') throw new Error('LTX gave no safe download address')
      const d = await http(v, { signal: AbortSignal.timeout(180_000) }), b = Buffer.from(await d.arrayBuffer()); if (!d.ok || b.length > 300e6 || b.subarray(4, 8).toString() !== 'ftyp') throw new Error('The LTX clip did not arrive')
      return { bytes: b, ext: '.mp4', usd: LTX[i.model as keyof typeof LTX] * i.seconds }
    }
  }
  throw new Error('LTX took too long')
}
const RATIOS = ['9:16', '4:5', '1:1', '3:4', '2:3', '16:9', '4:3', '3:2', '5:4', '21:9']
async function gemini(i: Row, k: Keys, data: string, http: Http) {
  const near = RATIOS.map((x) => { const [a, b] = x.split(':').map(Number); return { x, d: Math.abs(Math.log(a / b / (i.width / i.height))) } }).sort((a, b) => a.d - b.d)[0].x
  const parts: Row[] = [{ text: i.prompt }]; for (const f of (i.references ?? []).slice(0, 4)) parts.push({ inlineData: { mimeType: 'image/jpeg', data: await jpeg(own(data, f), 1568, 1568, false) } })
  const q = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(k.geminiModel)}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': k.gemini!, 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], candidateCount: 1, imageConfig: { aspectRatio: near, imageSize: '2K' } } }), signal: AbortSignal.timeout(180_000) }), j = await json(q)
  if (!q.ok) { const m = `Gemini answered ${q.status}: ${clean(j.error?.message, k.gemini!)}`; throw q.status < 500 ? new NotCharged(m) : new Error(m) }
  const u = j.usageMetadata, img = ((u?.candidatesTokensDetails ?? []) as Row[]).filter((x) => x.modality === 'IMAGE').reduce((n, x) => n + (x.tokenCount ?? 0), 0)
  const usd = u && img ? ((u.promptTokenCount ?? 0) * GEMINI.in + img * GEMINI.image + (Math.max(0, (u.candidatesTokenCount ?? 0) - img) + (u.thoughtsTokenCount ?? 0)) * GEMINI.text) / 1e6 : GEMINI.reserve
  const p = ((j.candidates?.[0]?.content?.parts ?? []) as Row[]).filter((x) => x.inlineData?.data && !x.thought).at(-1); if (!p) return { usd, error: 'Gemini returned no picture: ' + clean(j.candidates?.[0]?.finishReason ?? j.promptFeedback?.blockReason, k.gemini!) }
  const { default: sharp } = await import('sharp'); return { bytes: await sharp(Buffer.from(p.inlineData.data, 'base64')).png().toBuffer(), ext: '.png', usd }
}
async function text(i: Row, h: NonNullable<Keys['text']['neokens']>, m: Model, http: Http) {
  const t = { ...h, model: m.id, in: m.in, out: m.out }
  const q = await http(t.base + '/chat/completions', { method: 'POST', redirect: 'error', headers: { authorization: 'Bearer ' + t.key, 'content-type': 'application/json' }, body: JSON.stringify({ model: t.model, max_tokens: MAX_OUT, messages: [{ role: 'system', content: i.system + '\nAnswer with one JSON object only, no other words, in this shape:\n' + i.schema }, { role: 'user', content: i.prompt }] }), signal: AbortSignal.timeout(180_000) }), j = await json(q)
  if (!q.ok) { const m = `It answered ${q.status}: ${clean(j.error?.message ?? j.message, t.key)}`; throw q.status < 500 ? new NotCharged(m) : new Error(m) }
  const u = j.usage, usd = u?.prompt_tokens >= 0 && u?.completion_tokens >= 0 ? (u.prompt_tokens * t.in + u.completion_tokens * t.out) / 1e6 : undefined
  const a = String(j.choices?.[0]?.message?.content ?? ''); try { return { usd, answer: JSON.parse(a.slice(a.indexOf('{'), a.lastIndexOf('}') + 1)) } } catch { return { usd, error: 'The answer was not usable' } }
}
export async function serveOne(s: Store, k: Keys, data: string, o: { http?: Http; pause?: number; only?: Service } = {}): Promise<Row | null> {
  const r = s.get(`select * from paid_calls where status='waiting' ${o.only ? 'and provider=?' : ''} order by created_at limit 1`, ...(o.only ? [o.only] : [])); if (!r) return null
  const p = r.provider as Service, i = JSON.parse(r.input), end = (status: string, more: Row = {}) => { s.run('update paid_calls set status=?,cost_usd=?,output=?,error=?,updated_at=? where id=?', status, more.usd ?? null, more.output ?? null, more.error ?? null, now(), r.id); if (more.usd || more.unclear) s.insert('spending_ledger', { id: 'led_' + r.id + '_' + r.month, campaign_id: r.campaign_id, provider: p, operation: SERVICES[p].job, quantity: 1, unit: 'paid request', measured: more.usd != null, cost_usd: more.usd ?? more.unclear, decision: 'allowed', created_at: now() }); return s.get('select * from paid_calls where id=?', r.id)! }
  if (r.reserved_usd > 0 && !has(k, p)) return null
  const resumed = r.reserved_usd > 0 // it was already running when the gateway stopped
  let usd = r.reserved_usd as number
  if (!resumed) {
    const why = s.tx(() => {
      const c = rules(s); if (!(p in SERVICES) || !has(k, p)) return 'Not connected'; if (!c.on[p]) return 'Switched off'
      try { usd = estimate(p, i, k) } catch (e: any) { return e.message as string }
      const m = month(), left = c.limit - spent(s, m); if (usd > left + 1e-9) return `The monthly limit of $${c.limit} would be passed: $${Math.max(0, left).toFixed(2)} is left and this needs $${usd.toFixed(2)}`
      s.run("update paid_calls set status='running',reserved_usd=?,month=?,updated_at=? where id=?", usd, m, now(), r.id); r.month = m; return null
    })
    if (why) { if (/limit/.test(why)) s.event('monthly_limit', { provider: p, why }); return end('refused', { error: why, usd: 0 }) }
  } else s.run("update paid_calls set status='running',updated_at=? where id=?", now(), r.id)
  try {
    const x: Row = p === 'ltx-video' ? await ltx(s, r, i, k, data, o.http ?? fetch, o.pause ?? 6000) : p === 'gemini-api' ? await gemini(i, k, data, o.http ?? fetch) : await text(i, k.text[p]!, modelOf(k, p, i), o.http ?? fetch), cost = x.usd == null ? usd : cents(x.usd)
    if (x.error) return end('failed', { error: x.error, usd: cost })
    if (!x.bytes) return end('done', { output: { answer: x.answer }, usd: cost })
    const d = join(data, 'paid'); mkdirSync(d, { recursive: true }); const f = join(d, r.id + x.ext); writeFileSync(f, x.bytes); return end('done', { output: { file: f }, usd: cost })
  } catch (e: any) {
    const m = String(e?.message ?? e).slice(0, 400)
    return e instanceof NotCharged ? (s.run('update paid_calls set reserved_usd=0 where id=?', r.id), end('refused', { error: m, usd: 0 })) : end('failed', { error: m + ' (counted as spent, because it may have been charged)', unclear: usd })
  }
}
export function startPaid(s: Store, e: NodeJS.ProcessEnv, data: string, every = 2000, http: Http = fetch) {
  const k = keysFrom(e), kept = setting(s, 'ai_prices') ?? {}; for (const [p, x] of Object.entries(k.text)) x!.models = [...x!.models, ...(kept[p] ?? [])]
  publish(s, k); if (Object.keys(k.text).length) { void refreshPrices(s, k, http).catch((x) => console.error('prices: ' + x.message)); setInterval(() => void refreshPrices(s, k, http).catch(() => {}), 12 * 36e5).unref() }
  // After a restart only a clip can be picked up again without paying twice. Everything else that was open counts as spent.
  s.run("update paid_calls set status='waiting' where status='running' and provider='ltx-video'"); s.run("update paid_calls set status='failed',error='The studio restarted during this request. It is counted as spent.' where status='running'")
  const busy = new Set<Service>()
  return setInterval(() => { if (control(s).production !== 'on') return; for (const p of NAMES) if (!busy.has(p)) { busy.add(p); void serveOne(s, k, data, { only: p }).then((r) => { if (r) console.log('paid', p, r.status, '$' + (r.cost_usd ?? r.reserved_usd), r.error ?? '') }).catch((x) => console.error('paid: ' + x.message)).finally(() => busy.delete(p)) } }, every)
}
export const takeFile = (r: Row, dir: string) => { const f = join(dir, r.file.split(/[\\/]/).at(-1)); copyFileSync(r.file, f); return f }
export function managerView(s: Store) {
  const r = rules(s), c = connected(s), m = month(), per = new Map(s.all("select provider,sum(case when cost_usd is null then reserved_usd else cost_usd end) usd,sum(status='done') made from paid_calls where month=? group by provider", m).map((x) => [x.provider, x])), since = new Date(Date.now() - 30 * 864e5).toISOString(), ent = (p: string) => s.get('select verified,suspended from subscription_entitlements where provider=?', p) ?? {}
  return { month: m, limit: r.limit, max: MONTHLY_MAX_USD, spent: spent(s), clipUsd: cents(LTX['ltx-2-5-fast'] * CLIP_SECONDS), plans: [['claude-code', 'Claude', 'Ideas, prompts, planning and quality checks'], ['codex-image', 'ChatGPT', 'Pictures'], ['human-gemini', 'Gemini app, by hand', 'Pictures when nothing else can make them']].map(([id, name, does]) => { const e = ent(id); return { id, name, does, state: e.suspended ? 'resting' : e.verified ? 'ready' : 'off' } }),
    helpers: { ideas: helpers(s, 4000, 'month plan').slice(0, 3), fixes: helpers(s, 4000).slice(0, 3) }, models: Object.fromEntries(Object.entries(setting(s, 'ai_models') ?? {}).map(([p, l]) => [p, (l as Model[]).length])), services: NAMES.map((id) => ({ id, ...SERVICES[id], connected: c[id], on: r.on[id], usd: cents((per.get(id)?.usd ?? 0) - 1e-9), made: per.get(id)?.made ?? 0 })),
    recent: s.all('select provider,status,error,case when cost_usd is null then reserved_usd else cost_usd end usd,updated_at from paid_calls order by updated_at desc limit 15'),
    // Counted by Claude itself. Cached tokens are read again at a fraction of the weight.
    tokens: s.all("select operation,count(distinct case when unit='output tokens' then id end) calls,sum(case when unit in ('input tokens','new cached tokens') then quantity else 0 end) fresh,sum(case when unit='cached tokens' then quantity else 0 end) cached,sum(case when unit='output tokens' then quantity else 0 end) written from spending_ledger where provider='claude-code' and decision='allowed' and created_at>? group by operation order by fresh+written desc", since),
    pieces: s.all("select c.name,sum(case when l.unit in ('input tokens','new cached tokens','output tokens') then l.quantity else 0 end) tokens,sum(l.cost_usd) usd from spending_ledger l join campaigns c on c.id=l.campaign_id where l.decision='allowed' and l.created_at>? group by c.id order by tokens desc limit 10", since) }
}
// Free checks for the setup step: they read a list or an unknown job, so nothing is made and nothing is charged.
export async function checkKey(p: string, e: NodeJS.ProcessEnv, http: Http = fetch): Promise<string> {
  const k = e.KEY ?? '', go = async (u: string, h: Row) => { const r = await http(u, { headers: h, redirect: 'error', signal: AbortSignal.timeout(30_000) }); return { r, j: await json(r) } }
  if (p === 'ltx-video') { const { r } = await go('https://api.ltx.io/v2/image-to-video/00000000000000000000000000000000', { authorization: 'Bearer ' + k }); if ([401, 403].includes(r.status) || r.status === 429 || r.status >= 500) throw new Error(r.status === 401 || r.status === 403 ? 'LTX does not accept this key' : 'LTX answered ' + r.status); return 'ok' }
  if (p === 'gemini-api') { const m = e.GEMINI_MODEL || 'gemini-3.1-flash-image', { r, j } = await go('https://generativelanguage.googleapis.com/v1beta/models/' + m, { 'x-goog-api-key': k }); if (!r.ok) throw new Error('Google answered: ' + clean(j.error?.message ?? r.status, k)); return 'ok' }
  const base = (e.BASE ?? '').replace(/\/+$/, ''); if (!/^https:\/\/[a-z0-9.-]+(\/|$)/i.test(base)) throw new Error('The address must start with https://')
  const { r, j } = await go(base + '/models', { authorization: 'Bearer ' + k }); if (!r.ok) throw new Error('It answered ' + r.status + ': ' + clean(j.error?.message, k)); return ((j.data ?? []) as Row[]).map((x) => String(x.id)).filter((x) => /^[\w./:@-]{1,80}$/.test(x)).sort().join('\n')
}
if (import.meta.main && process.argv[2] === 'check') { try { console.log(await checkKey(process.argv[3], process.env)) } catch (e: any) { console.error(clean(e.message, process.env.KEY || '\0')); process.exit(1) } }
