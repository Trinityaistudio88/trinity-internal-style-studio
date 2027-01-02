// SENTINEL's eyes: it opens the finished picture or video and reads it back, the way a person would. No AI service is called and nothing leaves the server.
// The owner's own cover styles use torn paper, fur and orange on white, so they get a wider allowance.
// It answers four questions: are the planned words really there, are they big enough, do they stand out, and are they clear of the edges and app buttons.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { Store, type Row } from './db.ts'
import type { Finding } from './sentinel.ts'
export type Word = { text: string; conf: number; x0: number; y0: number; x1: number; y1: number }
export const LIMIT = { read: 0.8, contrast: 3, height: 20, margin: 36, reelTop: 150, reelBottom: 250, sharp: 4 }
const norm = (t: string) => t.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w.length > 1)
const near = (a: string, b: string) => { if (a === b) return true; const [s, l] = a.length < b.length ? [a, b] : [b, a]; if (s.length >= 3 && l.startsWith(s) && s.length >= l.length * 0.6) return true; if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q.push(Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); p = q } return p[b.length] <= (Math.max(a.length, b.length) > 7 ? 2 : 1) }
type Reader = { read: (img: Buffer) => Promise<Word[]>; close: () => Promise<unknown> }
export async function reader(): Promise<Reader> {
  const { createWorker, PSM } = (await import('tesseract.js')).default as any, langPath = join(dirname(createRequire(import.meta.url).resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int')
  const w = await createWorker('eng', 1, { langPath, gzip: true, cacheMethod: 'none' }, { debug_file: '/dev/null' }); await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
  return { close: () => w.terminate(), read: async (img) => { const { data } = await w.recognize(img, {}, { blocks: true }); return (data.blocks ?? []).flatMap((b: Row) => b.paragraphs.flatMap((p: Row) => p.lines.flatMap((l: Row) => l.words.map((x: Row) => ({ text: x.text, conf: x.confidence, ...x.bbox }))))) as Word[] } }
}
const lum = (r: number, g: number, b: number) => { const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
// Letters against what is right behind them: the brightest and darkest tenths inside the word's own box.
async function contrast(img: Buffer, w: Word, W: number, H: number) {
  const left = Math.max(0, w.x0), top = Math.max(0, w.y0), width = Math.min(W, w.x1) - left, height = Math.min(H, w.y1) - top; if (width < 4 || height < 4) return 21
  const d = await sharp(img).extract({ left, top, width, height }).removeAlpha().raw().toBuffer(), v: number[] = []; for (let i = 0; i < d.length; i += 3) v.push(lum(d[i], d[i + 1], d[i + 2]))
  v.sort((a, b) => a - b); const lo = v[Math.floor(v.length * 0.1)], hi = v[Math.floor(v.length * 0.9)]; return +((hi + 0.05) / (lo + 0.05)).toFixed(1)
}
// White, orange and black letters each stand out best in a different version of the picture, and very large letters read best when made smaller. Each version is read and the words are joined.
const PAD = 30
async function look(r: Reader, img: Buffer, bands = false) {
  const m = await sharp(img).metadata(), W = m.width!, ch = (n: 0 | 2) => sharp(img).removeAlpha().extractChannel(n), half = Math.round(W / 2), third = Math.round(W / 3)
  const H = m.height!
  const views: [Buffer, number, number?][] = [[await ch(2).normalise().negate().png().toBuffer(), 1], [await ch(2).normalise().png().toBuffer(), 1], [await sharp(await ch(2).png().toBuffer()).resize(half).png().toBuffer(), W / half], [await sharp(await ch(0).threshold(205).negate().png().toBuffer()).resize(half).png().toBuffer(), W / half], [await sharp(await ch(0).threshold(205).negate().png().toBuffer()).resize(third).png().toBuffer(), W / third], [await sharp(await ch(2).threshold(120).png().toBuffer()).resize(third).png().toBuffer(), W / third]]
  // A second look for words that hide next to a big picture: the frame is read in narrow bands.
  if (bands) { views.length = 0; const h = Math.round(W * 0.16), blue = await ch(2).png().toBuffer(); for (let y = 0; y + h <= H; y += Math.round(h * 0.4)) views.push([await sharp(blue).extract({ left: 0, top: y, width: W, height: h }).png().toBuffer(), 1, y]) }
  const out: Word[] = []; for (const [v, k, down = 0] of views) for (const x of await r.read(await sharp(v).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer())) { const q = (n: number) => Math.round((n - PAD) * k), w = { ...x, x0: q(x.x0), y0: q(x.y0) + down, x1: q(x.x1), y1: q(x.y1) + down }; if (w.conf >= 45 && /[a-z0-9]/i.test(w.text) && !out.some((o) => near(o.text.toLowerCase(), w.text.toLowerCase()) && Math.abs(o.x0 - w.x0) < 40 && Math.abs(o.y0 - w.y0) < 40)) out.push(w) }
  return out
}
export async function inspectPicture(r: Reader, imgs: Buffer[], planned: string, o: { reel?: boolean; styled?: boolean } = {}): Promise<Finding[]> {
  const every = [...new Set(norm(planned))], long = every.filter((x) => x.length > 3 || /\d/.test(x)), want = long.length ? long : every, m = await sharp(imgs[0]).metadata(), W = m.width!, H = m.height!, all: { w: Word; img: Buffer }[] = []; for (const img of imgs) for (const w of await look(r, img)) all.push({ w, img })
  const seenAll = () => want.every((x) => all.some((y) => norm(y.w.text).some((z) => near(z, x)))); if (!o.styled && !seenAll()) for (const w of await look(r, imgs.at(-1)!, true)) all.push({ w, img: imgs.at(-1)! })

  const joined = all.map((x) => norm(x.w.text).join('')).join(' '), hit = want.filter((x) => all.some((y) => norm(y.w.text).some((z) => near(z, x))) || (x.length > 3 && joined.replaceAll(' ', '').includes(x))), missing = want.filter((x) => !hit.includes(x)), mine = all.filter((x) => norm(x.w.text).some((z) => z.length > 2 && want.some((q) => near(z, q))))
  const share = want.length ? hit.length / want.length : 1, heights = mine.map((x) => ((x.w.y1 - x.w.y0) * 1080) / W), small = heights.length ? Math.round(Math.min(...heights)) : null, cs: { t: string; c: number }[] = []; for (const x of mine) cs.push({ t: x.w.text, c: await contrast(x.img, x.w, W, H) }); const best = new Map<string, number>(); for (const x of cs) { const q = norm(x.t).join(''); best.set(q, Math.max(best.get(q) ?? 0, x.c)) } const weak = [...best].map(([t, c]) => ({ t, c })).sort((a, b) => a.c - b.c)[0], k = W / 1080
  const edge = mine.filter(({ img }) => img === imgs.at(-1)).filter(({ w }) => w.x0 < LIMIT.margin * k || w.x1 > W - LIMIT.margin * k || w.y0 < (o.reel ? LIMIT.reelTop : LIMIT.margin) * k || w.y1 > H - (o.reel ? LIMIT.reelBottom : LIMIT.margin) * k).map(({ w }) => w.text)
  const lap = await sharp(imgs[0]).grayscale().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).stats(), s = +lap.channels[0].stdev.toFixed(1), need = o.styled ? 0.5 : LIMIT.read, clear = o.styled ? 2 : LIMIT.contrast
  return [
    { check: 'planned words can be read', ok: share >= need, value: `${hit.length} of ${want.length}${missing.length ? `, not found: ${missing.slice(0, 6).join(', ')}` : ''}`, want: `${Math.round(need * 100)}% or more` },
    { check: 'smallest words', ok: small === null || small >= LIMIT.height, value: small === null ? 'nothing to measure' : `${small} px high`, want: `${LIMIT.height} px or more` },
    { check: 'words stand out', ok: !weak || weak.c >= clear, value: weak ? `${weak.c} to 1 at "${weak.t}"` : 'nothing to measure', want: `${clear} to 1 or more` },
    { check: o.reel ? 'clear of the edges and the app buttons' : 'clear of the edges', ok: !edge.length, value: edge.length ? 'too close: ' + [...new Set(edge)].slice(0, 5).join(', ') : 'clear' },
    { check: 'sharp picture', ok: s >= LIMIT.sharp, value: s, want: `${LIMIT.sharp} or more` },
  ]
}
export const frameAt = (file: string, t: number) => execFileSync('ffmpeg', ['-v', 'error', '-ss', t.toFixed(3), '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], { maxBuffer: 5e7 })
export type Seen = { unit: string; at?: number; findings: Finding[] }
// Every slide, and every scene of a reel at three moments while its words are up.
export async function inspectFile(a: Row, o: { copy?: Row; scenes?: Row[]; words?: string; styled?: boolean; unit: string }): Promise<Seen[]> {
  const r = await reader()
  try {
    if (a.kind !== 'video') return [{ unit: o.unit, findings: await inspectPicture(r, [await sharp(a.location).png().toBuffer()], o.words ?? `${o.copy?.title ?? ''} ${o.copy?.body ?? ''}`, { styled: o.styled }) }]
    const out: Seen[] = []; for (const [n, x] of (o.scenes ?? []).entries()) { const d = x.end - x.start, at = x.start + d * 0.7; out.push({ unit: `scene ${n + 1}`, at: +at.toFixed(1), findings: await inspectPicture(r, [0.35, 0.52, 0.7].map((k) => frameAt(a.location, x.start + d * k)), [x.text, ...(x.items ?? [])].join(' '), { reel: true }) }) }
    return out
  } finally { await r.close() }
}
export const saveSeen = (s: Store, a: Row, seen: Seen[]) => s.event('inspection', { checksum: a.checksum, asset: a.asset_key, seen })
// What was measured on the current files of a piece, for the owner to read.
export function evidence(s: Store, campaign: string) {
  return s.all("select asset_key,checksum,kind from asset_versions a where campaign_id=? and kind in ('video','slide','cover') and invalidated=0 and version=(select max(version) from asset_versions v where v.asset_key=a.asset_key) order by length(asset_key),asset_key", campaign).map((a) => {
    const e = s.get("select detail,created_at from system_events where kind='inspection' and json_extract(detail,'$.checksum')=? order by created_at desc, rowid desc", a.checksum)
    return { file: String(a.asset_key).split('/').slice(-2).join(' '), kind: a.kind, at: e?.created_at ?? null, seen: e ? (JSON.parse(e.detail).seen as Seen[]) : [] }
  })
}
