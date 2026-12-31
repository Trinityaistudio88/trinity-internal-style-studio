// The owner's own pictures. "show" appears exactly as supplied, "logo" sits on every slide or scene, "inspire" is only looked at and never shown.
import { capture } from './run.ts'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { Store, sha, type Row } from './db.ts'
import { register } from './assets.ts'
import type { Format } from './policy.ts'
export const USES = ['show', 'logo', 'inspire'] as const
export type Use = (typeof USES)[number]
export type Attach = { id: string; use: Use; note?: string }
export type OwnImage = { key: string; asset: string; use: Use; note: string; name: string; width: number; height: number; seconds?: number; sheet?: string }
export const PER_ITEM = 4
const clean = (n: string) => String(n ?? '').replace(/\.\w+$/, '').replace(/[^\p{L}\p{N} ._()-]/gu, ' ').trim().slice(0, 80)
export async function uploadImage(s: Store, data: string, name: string, base64: string) {
  const b = Buffer.from(String(base64 ?? '').replace(/^data:[^,]*,/, ''), 'base64')
  if (!b.length || b.length > 25e6) throw new Error('The image is empty or over 25 MB')
  const m = await sharp(b, { limitInputPixels: 1e8 }).metadata().catch(() => null)
  if (!m || !['png', 'jpeg', 'webp'].includes(m.format ?? '')) throw new Error('Use a PNG, JPG or WebP image')
  // Turned the right way up, and saved without the camera's hidden details such as location.
  const alpha = !!m.hasAlpha && !(await sharp(b).stats()).isOpaque, p = sharp(b).rotate().resize(3000, 3000, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb')
  const { data: out, info } = await (alpha ? p.png() : p.flatten({ background: '#ffffff' }).jpeg({ quality: 94, chromaSubsampling: '4:4:4' })).toBuffer({ resolveWithObject: true })
  if (Math.min(info.width, info.height) < 40) throw new Error('This image is too small to use')
  const d = join(data, 'work', 'uploads'); mkdirSync(d, { recursive: true }); const f = join(d, `${sha(out).slice(0, 24)}.${alpha ? 'png' : 'jpg'}`); writeFileSync(f, out)
  const label = clean(name) || 'Image'
  const a = register(s, { key: `upload/${sha(out).slice(0, 24)}`, kind: 'upload', provider: 'owner', file: f, width: info.width, height: info.height, rights: 'Supplied by the owner', tags: label }, join(data, 'media'))
  return { id: a.id, checksum: a.checksum, name: a.tags, width: a.width, height: a.height, small: Math.max(info.width, info.height) < 900 }
}
// A short clip the owner made in a video app or filmed. Its sound is dropped, because the studio lays its own licensed-free score.
export async function uploadClip(s: Store, data: string, name: string, base64: string) {
  const b = Buffer.from(String(base64 ?? '').replace(/^data:[^,]*,/, ''), 'base64'); if (!b.length || b.length > 25e6) throw new Error('The clip is empty or over 25 MB')
  const d = join(data, 'work', 'uploads'); mkdirSync(d, { recursive: true }); const key = sha(b).slice(0, 24), had = s.get("select * from asset_versions where asset_key=? order by version desc", 'upload/' + key), raw = join(d, key + '.in'), f = join(d, key + '.mp4'), sheet = join(data, 'media', 'sheets', key + '.jpg')
  if (had) return { id: had.id, checksum: had.checksum, name: had.tags, width: had.width, height: had.height, seconds: JSON.parse(had.params).seconds }
  writeFileSync(raw, b)
  try {
    const p = JSON.parse(capture('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov', '-show_streams', '-show_format', '-of', 'json', raw])), secs = +p.format.duration; if (!p.streams.some((x: Row) => x.codec_type === 'video') || !(secs > 0.5)) throw new Error('no video')
    if (secs > 60) throw new Error('Use clips of up to 60 seconds')
    capture('ffmpeg', ['-v', 'error', '-y', '-protocol_whitelist', 'file', '-f', 'mov', '-i', raw, '-an', '-map_metadata', '-1', '-vf', "scale='min(1080,iw)':-2,fps=30", '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-g', '15', '-movflags', '+faststart', f], { timeout: 300_000 })
    mkdirSync(join(data, 'media', 'sheets'), { recursive: true }); capture('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', `fps=${8 / secs},scale=360:-2,tile=4x2`, '-frames:v', '1', sheet])
    const v = JSON.parse(capture('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', f])).streams[0]
    const a = register(s, { key: 'upload/' + key, kind: 'upload', provider: 'owner', file: f, width: v.width, height: v.height, rights: 'Supplied by the owner', tags: clean(name) || 'Clip', params: { seconds: +secs.toFixed(2), sheet } }, join(data, 'media'))
    return { id: a.id, checksum: a.checksum, name: a.tags, width: a.width, height: a.height, seconds: +secs.toFixed(2) }
  } catch (e: any) { throw new Error(/up to 60/.test(e.message) ? e.message : 'This clip could not be read. Use an MP4 or MOV file.') } finally { rmSync(raw, { force: true }) }
}
export const listImages = (s: Store) => s.all("select id,checksum,tags name,width,height,params,created_at from asset_versions where kind='upload' and invalidated=0 order by created_at desc, rowid desc limit 200").map(({ params, ...x }) => ({ ...x, seconds: JSON.parse(params ?? '{}').seconds }))
// Checks what the page or n8n sent and gives every picture a short key that the plan can refer to.
export function resolveImages(s: Store, list: unknown, format: Format, from = 0): OwnImage[] {
  if (list === undefined || list === null || list === '') return []
  let l: unknown = list; if (typeof l === 'string') try { l = JSON.parse(l) } catch { throw new Error('The images could not be read') }
  if (!Array.isArray(l) || l.length > 12) throw new Error('Add at most 12 images to one piece')
  const out = l.map((x: Row, i): OwnImage => {
    const a = s.get("select id,tags,width,height,params from asset_versions where id=? and kind='upload' and invalidated=0", String(x?.id ?? '')); if (!a) throw new Error('One of the images is no longer in the studio. Add it again.')
    if (!USES.includes(x.use)) throw new Error('Say how each image should be used')
    const v = JSON.parse(a.params ?? '{}'); if (v.seconds && (format !== 'reel' || x.use !== 'show')) throw new Error('Video clips can only be shown in reels')
    return { ...(v.seconds ? { seconds: v.seconds, sheet: v.sheet } : {}), key: `own-${from + i + 1}`, asset: a.id, use: x.use, note: String(x.note ?? '').slice(0, 300), name: a.tags, width: a.width, height: a.height }
  })
  if (out.filter((x) => x.use === 'logo').length > 1) throw new Error('Use one logo per piece')
  if (['static', 'ad', 'branding', 'product', 'story', 'banner'].includes(format) && out.filter((x) => x.use === 'show').length > PER_ITEM) throw new Error(`One post has room for ${PER_ITEM} images. Choose a carousel for more.`)
  return out
}
// The director says where each picture goes. Anything it forgot still gets a place, because the owner asked for it.
export function placeImages(items: Row[], own: OwnImage[], generated: string[] = []): Row[] {
  const show = own.filter((x) => x.use === 'show').map((x) => x.key), ok = new Set([...show, ...generated]), used = new Set<string>()
  const out = items.map((x) => { const keys = [...new Set((Array.isArray(x.images) ? x.images : []) as string[])].filter((k) => ok.has(k)).slice(0, PER_ITEM); keys.forEach((k) => used.add(k)); const { images: _, ...rest } = x; return keys.length ? { ...rest, images: keys } : rest }) as Row[]
  for (const k of show.filter((x) => !used.has(x))) {
    const free = out.filter((x) => (x.images?.length ?? 0) < PER_ITEM); if (!free.length) throw new Error('There is no room for every image. Use more slides or fewer images.')
    const t = free.reduce((a, b) => ((b.images?.length ?? 0) < (a.images?.length ?? 0) ? b : a)); t.images = [...(t.images ?? []), k]
  }
  return out
}
// A dark logo on a dark slide disappears, so the renderer asks what it is dealing with.
export async function logoTone(file: string): Promise<'dark' | 'light' | 'solid'> {
  const m = await sharp(file).metadata(); if (!m.hasAlpha) return 'solid'
  const { data, info } = await sharp(file).resize(120, 120, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let l = 0, n = 0
  for (let i = 0; i < data.length; i += info.channels) if (data[i + 3] > 128) { l += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; n++ }
  return !n || l / n > 128 ? 'light' : 'dark'
}
export async function dataUri(file: string, max = 2200): Promise<string> {
  const m = await sharp(file).metadata(), png = !!m.hasAlpha, p = sharp(file).resize(max, max, { fit: 'inside', withoutEnlargement: true })
  return `data:image/${png ? 'png' : 'jpeg'};base64,${(await (png ? p.png() : p.jpeg({ quality: 93, chromaSubsampling: '4:4:4' })).toBuffer()).toString('base64')}`
}
// Solves a small set of linear equations, each row holding its factors and then its result.
const solve = (m: number[][]) => { const n = m.length
  for (let i = 0; i < n; i++) { let top = i; for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[top][i])) top = r; [m[i], m[top]] = [m[top], m[i]]
    for (let r = 0; r < n; r++) if (r !== i) { const k = m[r][i] / m[i][i]; for (let c = i; c <= n; c++) m[r][c] -= k * m[i][c] } }
  return m.map((r, i) => r[n] / r[i]) }
// Lifts one object off a plain background. It removes only what is joined to the edge of the picture, so light parts inside the object stay.
export async function cutOut(file: string): Promise<Buffer> {
  const m = await sharp(file).metadata(); if (m.hasAlpha && !(await sharp(file).stats()).isOpaque) return await sharp(file).trim().png().toBuffer()
  const { data, info } = await sharp(file).resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, seen = new Uint8Array(W * H), todo: number[] = []
  const edge = [...Array.from({ length: W }, (_, x) => [x, (H - 1) * W + x]).flat(), ...Array.from({ length: H }, (_, y) => [y * W, y * W + W - 1]).flat()], mid = [0, 1, 2].map((c) => edge.map((p) => data[p * 3 + c]).sort((a, b) => a - b)[edge.length >> 1])
  const off = (p: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(data[p * 3 + c] - mid[c]))), rim = edge.filter((p) => off(p) < 26)
  if (rim.length < edge.length * 0.9) throw new Error('This picture has no plain background to cut the object from')
  // The background is predicted everywhere as a smooth surface through its known points, so a pale object on a pale ground is not mistaken for it.
  const calm = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).blur(1.2).raw().toBuffer(), at = (p: number) => { const x = (p % W) / W - 0.5, y = Math.floor(p / W) / H - 0.5; return [1, x, y, x * x, y * y, x * y] }, bg = new Float32Array(W * H * 3); let tol = 0
  const learn = (known: number[]) => { const every = Math.ceil(known.length / 6000), some = known.filter((_, i) => i % every === 0), sets = some.map(at)
    const k = [0, 1, 2].map((c) => solve(Array.from({ length: 6 }, (_, i) => [...Array.from({ length: 6 }, (_, j) => sets.reduce((n, s) => n + s[i] * s[j], i === j ? 1e-6 : 0)), sets.reduce((n, s, q) => n + s[i] * calm[some[q] * 3 + c], 0)])))
    for (let p = 0; p < W * H; p++) { const s = at(p); for (let c = 0; c < 3; c++) bg[p * 3 + c] = k[c].reduce((n, v, i) => n + v * s[i], 0) }
    const miss = some.map(far).sort((a, b) => a - b); tol = Math.min(14, Math.max(4, miss[Math.floor(miss.length * 0.98)] * 1.6)) }
  const far = (p: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(calm[p * 3 + c] - bg[p * 3 + c])))
  // A soft shadow is the background made darker in equal measure. An object of another tint is not.
  const shade = (p: number) => { const k = [0, 1, 2].map((c) => calm[p * 3 + c] / Math.max(1, bg[p * 3 + c])); return Math.max(...k) < 1 && Math.min(...k) > 0.82 && Math.max(...k) - Math.min(...k) < 0.018 }
  const step = (p: number, q: number) => Math.max(...[0, 1, 2].map((c) => Math.abs(calm[p * 3 + c] - calm[q * 3 + c])))
  const flood = () => { seen.fill(0); for (const p of edge) if (!seen[p] && far(p) < Math.max(tol, 8)) { seen[p] = 1; todo.push(p) }
    while (todo.length) { const p = todo.pop()!, x = p % W; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && !seen[q] && (far(q) < tol || (shade(q) && step(p, q) < 2.5))) { seen[q] = 1; todo.push(q) } } }
  learn(rim); flood(); const found: number[] = []; for (let p = 0; p < W * H; p++) if (seen[p] && far(p) < tol) found.push(p)
  if (found.length > edge.length) { learn(found); flood() }
  const mask = Buffer.from(seen.map((v) => (v ? 0 : 255))), one = { raw: { width: W, height: H, channels: 1 as const } }, soft = await sharp(mask, one).blur(1.5).linear(2.6, -364).extractChannel(0).raw().toBuffer(), left = seen.reduce((a, b) => a + (b ? 0 : 1), 0) / (W * H)
  if (left < 0.02 || left > 0.92) throw new Error('The object could not be cut from its background')
  // The rim of the object still carries the old background, so its colour is taken from just inside the object.
  const core = await sharp(mask, one).blur(2.5).linear(1, 0).extractChannel(0).raw().toBuffer(), inside = Buffer.from(core.map((v) => (v > 246 ? 255 : 0))), kept = Buffer.from(data.map((v, i) => (inside[Math.floor(i / 3)] ? v : 0)))
  const [near, share] = await Promise.all([sharp(kept, { raw: { width: W, height: H, channels: 3 } }).blur(3).raw().toBuffer(), sharp(inside, one).blur(3).extractChannel(0).raw().toBuffer()])
  for (let p = 0; p < W * H; p++) if (!inside[p] && share[p] > 12) for (let c = 0; c < 3; c++) data[p * 3 + c] = Math.min(255, (near[p * 3 + c] * 255) / share[p])
  return await sharp(data, { raw: { width: W, height: H, channels: 3 } }).joinChannel(soft, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer().then((b) => sharp(b).trim().png().toBuffer())
}

// A picture made to be cut out is tried at once, while it can still be made again.
export async function cutProblems(file: string): Promise<string[]> {
  try { const m = await sharp(file).metadata(), f = Math.min(1, 1400 / Math.max(m.width, m.height)), c = await sharp(await cutOut(file)).metadata()
    return c.width > m.width * f * 0.985 || c.height > m.height * f * 0.985 ? ['The object touches the edge of the picture. Leave free space on every side'] : []
  } catch (e: any) { return [`${e.message}. Use one flat even grey background without floor, shadow or vignette, clearly different from the object`] }
}
