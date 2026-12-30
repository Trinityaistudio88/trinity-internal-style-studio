// Real motion between two approved pictures, made by LTX (ltx.io). It costs money, so it needs three things at once:
// a key the owner put on the server, a monthly limit in dollars the owner set there, and a piece whose request says "with LTX".
// Without all three the studio's own free camera is used. Reference: https://docs.ltx.io
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { capture } from './run.ts'
import { Store, id, now, sha, stable, type Row } from './db.ts'
import { SpendBlocked } from './governance.ts'
import { motionPrompt } from './engine.ts'
type Env = Record<string, string | undefined>
const API = 'https://api.ltx.io'
// Dollars for one second at 1080 x 1920. Source: https://docs.ltx.io/pricing.md, read 30 December 2026.
export const RATES: Record<string, number> = { 'ltx-2-5-fast': 0.13, 'ltx-2-5-pro': 0.17 }
export const wantsLtx = (t: string) => /\b(with|use|using|via|by|through) (the )?ltx\b/i.test(t) && !/\b(not|don't|dont|never|without)\b[^.]{0,20}\bltx\b/i.test(t)
export const ltxModel = (env: Env = process.env) => { const m = env.LTX_MODEL || 'ltx-2-5-fast'; if (!RATES[m]) throw new SpendBlocked(`LTX_MODEL must be one of ${Object.keys(RATES).join(', ')}`); return m }
export const ltxLimit = (env: Env = process.env) => { const n = Number(env.LTX_MONTHLY_USD || 0); return Number.isFinite(n) && n > 0 ? n : 0 }
export const ltxSpent = (s: Store, month = now().slice(0, 7)) => s.get("select coalesce(sum(cost_usd),0) n from spending_ledger where provider='ltx-video' and decision='allowed' and created_at like ?", month + '%')!.n as number
// LTX makes 6, 8 or 10 seconds. A shorter scene is paid as 6.
export const paidSeconds = (seconds: number) => { const n = [6, 8, 10].find((x) => x >= seconds - 0.01); if (!n) throw new SpendBlocked('An LTX scene lasts ten seconds at most'); return n }
export const ltxState = (s: Store, env: Env = process.env) => ({ key: !!env.LTX_API_KEY, limitUsd: ltxLimit(env), spentUsd: +ltxSpent(s).toFixed(2), ready: !!env.LTX_API_KEY && ltxLimit(env) > 0 })
// The cost is written down before the order is sent, so a stopped studio can never forget it. The same order is counted once.
function reserve(s: Store, campaign: string, key: string, seconds: number, usd: number, env: Env) {
  const op = 'video ' + key; if (s.get("select id from spending_ledger where provider='ltx-video' and operation=? and decision='allowed'", op)) return
  const why = !env.LTX_API_KEY ? 'no LTX key on the server' : !ltxLimit(env) ? 'no monthly limit is set' : ltxSpent(s) + usd > ltxLimit(env) + 1e-9 ? `this clip costs $${usd.toFixed(2)} and would pass the monthly limit of $${ltxLimit(env)}` : ''
  s.insert('spending_ledger', { id: id('led'), campaign_id: campaign, provider: 'ltx-video', operation: op, quantity: why ? 0 : seconds, unit: 'second', measured: true, cost_usd: why ? 0 : usd, decision: why ? 'denied: ' + why : 'allowed', created_at: now() })
  if (why) throw new SpendBlocked('LTX: ' + why)
}
export type Net = (url: string, init?: Row) => Promise<Response>
type Opt = { net?: Net; env?: Env; wait?: (ms: number) => Promise<void>; beat?: () => void }
const TIMEOUT = 60_000
export async function ltxClip(s: Store, campaign: string, x: { start: string; end?: string; prompt: string; seconds: number }, dir: string, o: Opt = {}): Promise<{ location: string; seconds: number }> {
  const env = o.env ?? process.env, net = o.net ?? (fetch as unknown as Net), wait = o.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))), model = ltxModel(env), length = paidSeconds(x.seconds), pics = [x.start, ...(x.end ? [x.end] : [])]
  const key = sha(stable({ model, length, prompt: x.prompt, pics: pics.map((f) => sha(readFileSync(f).toString('base64'))) })).slice(0, 32), raw = join(dir, `ltx-${key}.mp4`), out = join(dir, `ltx-${key}-${x.seconds}.mp4`)
  mkdirSync(dir, { recursive: true })
  if (!existsSync(raw)) {
    reserve(s, campaign, key, length, +(length * RATES[model]).toFixed(4), env)
    const auth = { Authorization: `Bearer ${env.LTX_API_KEY}` }
    // Messages from the service are kept short, and the key is never part of one.
    const json = async (r: Response, what: string) => { if (!r.ok) throw new Error(`LTX ${what} failed (${r.status}): ${(await r.text()).slice(0, 160).replaceAll(env.LTX_API_KEY!, '[key]')}`); return await r.json() as Row }
    const send = async (f: string) => {
      const u = await json(await net(`${API}/v1/upload`, { method: 'POST', headers: auth, signal: AbortSignal.timeout(TIMEOUT) }), 'upload'), body = await sharp(f).resize(1080, 1920, { fit: 'cover' }).flatten({ background: '#000' }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer()
      const p = await net(u.upload_url, { method: 'PUT', headers: { ...u.required_headers, 'Content-Type': 'image/jpeg' }, body, signal: AbortSignal.timeout(TIMEOUT) }); if (!p.ok) throw new Error(`LTX upload failed (${p.status})`)
      return u.storage_uri as string
    }
    const [first, last] = [await send(x.start), x.end ? await send(x.end) : undefined]
    // The same key gives the same job back, so a repeated order is never paid twice.
    const job = await json(await net(`${API}/v2/image-to-video`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json', 'Idempotency-Key': 'tri-' + key }, body: JSON.stringify({ image_uri: first, ...(last ? { last_frame_uri: last } : {}), prompt: x.prompt.slice(0, 5000), model, duration: length, resolution: '1080x1920', fps: 25, generate_audio: false }), signal: AbortSignal.timeout(TIMEOUT) }), 'order')
    let done: Row | null = null, missed = 0
    for (let n = 0; n < 150 && !done; n++) {
      await wait(8000); o.beat?.()
      const r = await net(`${API}/v2/image-to-video/${encodeURIComponent(job.id)}`, { headers: auth, signal: AbortSignal.timeout(TIMEOUT) }).catch(() => null)
      if (!r || r.status >= 500 || r.status === 429) { if (++missed > 8) throw new Error('LTX stopped answering'); continue }
      const j = await json(r, 'check'); missed = 0
      if (j.status === 'failed') throw new Error(`LTX could not make this clip: ${String(j.error?.type ?? '')} ${String(j.error?.message ?? '').slice(0, 160)}`)
      if (j.status === 'completed') done = j
    }
    if (!done) throw new Error('LTX took longer than twenty minutes')
    const url = String(done.result?.video_url ?? ''); if (!url.startsWith('https://')) throw new Error('LTX returned no video')
    const v = await net(url, { signal: AbortSignal.timeout(5 * TIMEOUT) }); if (!v.ok) throw new Error(`LTX download failed (${v.status})`)
    writeFileSync(raw + '.part', Buffer.from(await v.arrayBuffer())); renameSync(raw + '.part', raw)
  }
  // With an end picture the whole movement is kept and runs a little faster. Without one the first seconds are used.
  if (!existsSync(out)) { capture('ffmpeg', ['-v', 'error', '-y', '-protocol_whitelist', 'file', '-f', 'mov', '-i', raw, '-an', '-vf', `${x.end ? `setpts=PTS*${(x.seconds / length).toFixed(5)},` : ''}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30`, '-t', String(x.seconds), '-c:v', 'libx264', '-crf', '15', '-pix_fmt', 'yuv420p', '-g', '15', '-movflags', '+faststart', out + '.part.mp4']); renameSync(out + '.part.mp4', out) }
  return { location: out, seconds: x.seconds }
}
// Clips for every scene that moves between generated pictures. A clip that cannot be made leaves its scene to the free camera and is noted.
export async function realMotion(s: Store, campaign: string, creative: Row, images: Row[], dir: string, o: Opt = {}) {
  const at = new Map(images.map((x) => [String(x.asset_key).split('/').at(-1)!, x.location as string])), out = new Map<number, { location: string; seconds: number }>()
  for (const x of (creative.shots ?? []) as Row[]) {
    const scene = creative.scenes?.[x.index], start = at.get(x.start), end = x.end && x.end !== x.start ? at.get(x.end) : undefined; if (!scene || scene.film || !start || x.move === 'still') continue
    const seconds = +(scene.end - scene.start).toFixed(3)
    try { out.set(x.index, await ltxClip(s, campaign, { start, end, prompt: motionPrompt(x, paidSeconds(seconds)), seconds }, dir, o)) }
    catch (e: any) { s.event('video_fell_back', { campaign, scene: x.index, why: String(e.message).slice(0, 240) }); if (e instanceof SpendBlocked && !/ten seconds/.test(e.message)) break }
  }
  return out
}
