// Deterministic rendering: Remotion for video, Chrome for slides and site checks. No model calls happen here.
import { CLIP_SECONDS } from './budget.ts'
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { capture, limited } from './run.ts'
import { createServer } from 'node:http'
import { basename, dirname, join, extname, resolve, sep } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import sharp from 'sharp'
import { sha, type Row, type Store } from './db.ts'
import { filmShot } from './cinema.ts'
import { orangeShare, type Finding } from './sentinel.ts'
import { CANON } from './policy.ts'
import { cutOut, dataUri, logoTone } from './images.ts'
import { TEMPLATES } from './templates.ts'
import { LAYOUT_CSS, carouselHtml, layoutHtml, type Fill } from './layouts.ts'
import { accentHtml, fitSlides, slideCss, slideHtml, slideProblems, suits, type Pic, type Slide } from './slidekit.ts'
import { COVER_CSS, COVERS, coverHtml } from './covers.ts'
const ROOT = join(import.meta.dirname, '..'), W = join(ROOT, 'workers/remotion')
const CHROME = process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
let bundled: Promise<string> | null = null
export async function renderComposition(id: string, props: Row, out: string, onBeat: () => void = () => {}, scale = 1) {
  const [{ bundle }, { makeCancelSignal, renderMedia, selectComposition }] = await Promise.all([import('@remotion/bundler'), import('@remotion/renderer')])
  const { cancelSignal, cancel } = makeCancelSignal()
  return limited('The render', 15 * 60_000, async (alive) => {
    bundled ??= bundle({ entryPoint: join(W, 'index.tsx'), publicDir: join(W, 'public') }).catch((e) => { bundled = null; throw e })
    const serveUrl = await bundled, browserExecutable = CHROME, composition = await selectComposition({ serveUrl, id, inputProps: props, browserExecutable, logLevel: 'error' })
    let last = 0; alive()
    await renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: out, inputProps: props, browserExecutable, cancelSignal, concurrency: Number(process.env.RENDER_CONCURRENCY ?? 4), crf: 17, scale, pixelFormat: 'yuv420p', colorSpace: 'bt709', audioCodec: 'aac', audioBitrate: '192k', logLevel: 'error', onProgress: ({ progress }) => { alive(); if (progress - last > 0.05) { last = progress; onBeat() } } })
    return out
  }, () => { bundled = null; cancel() })
}
// Own pictures and generated ones share one lookup. Generated pictures nobody placed keep their old role as backgrounds.
async function lookup(images: Row[], own: Row[]) {
  const logo = own.find((x) => x.use === 'logo'), at = new Map<string, Row>()
  for (const x of own.filter((x) => x.use === 'show')) at.set(x.key, { src: x.seconds ? x.url : await dataUri(x.location), ...(x.seconds ? { seconds: x.seconds } : {}), w: x.width, h: x.height, alt: x.note || x.name })
  for (const x of images) at.set(String(x.asset_key).split('/').at(-1)!, { src: await dataUri(x.location), w: x.width, h: x.height, alt: '', made: true })
  return { at, logo: logo ? { src: await dataUri(logo.location, 600), tone: await logoTone(logo.location), alt: logo.name } : null }
}
const picked = (x: Row, at: Map<string, Row>) => ((x.images ?? []) as string[]).map((k) => at.get(k)).filter((v): v is Row => !!v)
// Filling the frame crops, so it is only allowed when almost nothing of the picture is lost.
const fills = (x: Row, p: Row[], w: number, h: number) => x.show === 'full' && ((p.length === 1 && (!!x.crop || suits(p[0] as any, w, h))) || (p.length === 2 && !!x.move && p.every((y) => y.made)))
// A finished design gets its pictures by key. Designs that show a loose object get it cut out of its plain background first.
async function designFill(t: Row, images: Row[], own: Row[]) {
  const files = new Map<string, string>([...own.filter((x) => x.use === 'show').map((x) => [x.key, x.location] as const), ...images.map((x) => [String(x.asset_key).split('/').at(-1)!, x.location as string] as const)]), cut = TEMPLATES[t.id]?.cutout, logo = own.find((x) => x.use === 'logo')
  const src = async (k: string, i: number) => { const f = files.get(k); if (!f) throw new Error(`The template picture ${k} is missing`); return cut && i >= (TEMPLATES[t.id].plates ?? 0) ? 'data:image/png;base64,' + (await cutOut(f)).toString('base64') : await dataUri(f) }, pics: string[] = await Promise.all((t.pics ?? []).map(src)), m = t.id === 'anatomy' ? await sharp(Buffer.from(pics[0].split(',')[1], 'base64')).metadata() : null
  return { id: t.id as string, words: t.words as string[], items: (t.items ?? []) as string[], pics, ...(t.tone ? { tone: t.tone as string } : {}), ...(m ? { ratio: m.width! / m.height! } : {}), ...(logo ? { logo: await dataUri(logo.location, 600) } : {}) }
}
async function templateProps(t: Row, seconds: number, images: Row[], own: Row[], audio: string) {
  const x = await designFill(t, images, own), loose = ['type-stage', 'breakout'].includes(t.id)
  return { ...x, seconds, pics: loose ? x.pics.slice(0, 1) : x.pics, bits: loose ? x.pics.slice(1) : [], audio }
}
export const designPage = (html: string, sp: { w: number; h: number }) => `<style>${fontCss()}*{box-sizing:border-box;margin:0}body{width:${sp.w}px;font-family:TriSans}[data-slide]{position:relative;width:${sp.w}px;height:${sp.h}px;overflow:hidden}${LAYOUT_CSS}</style>${html}`
// The same finished design as a post, a story, a banner or a carousel.
export async function renderDesign(t: Row, copy: { title: string; body: string }[], images: Row[], sp: { w: number; h: number }, out: string, own: Row[] = [], slides = false) {
  const x: Fill = await designFill(t, images, own); return shootSlides(designPage(slides ? carouselHtml(x, copy, sp).join('') : layoutHtml(x, sp), sp), sp, out)
}
export async function renderReel(i: { scenes: any[]; images: Row[]; own?: Row[]; look?: string; template?: Row; moving?: Map<number, { location: string; seconds: number }> }, out: string, beat?: () => void, films = join(ROOT, 'data/film')) {
  const secs = i.scenes.at(-1).end, cuts = i.scenes.slice(1).map((x) => +(+x.start).toFixed(2)).join(','), name = `score-${secs}-${sha(cuts + readFileSync(join(ROOT, 'workers/score.py'))).slice(0, 8)}.wav`, raw = join(W, 'public', 'raw-' + name)
  if (!existsSync(join(W, 'public', name))) {
    capture('python3', [join(ROOT, 'workers/score.py'), '--generic', String(secs), '--cuts', cuts, raw], { timeout: 300_000 })
    capture('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000', join(W, 'public', name)], { timeout: 300_000 }); bundled = null
  }
  // Clips are handed to the renderer over a private local address that closes when the render ends.
  const clips = (i.own ?? []).filter((x) => x.seconds), sv = clips.length ? await serve(dirname(dirname(clips[0].location))) : null; for (const x of clips) x.url = sv!.url + x.location.split(sep).slice(-2).join('/')
  let fs: Awaited<ReturnType<typeof serve>> | null = null, ls: Awaited<ReturnType<typeof serve>> | null = null
  try {
  // Product shots are filmed first, one after another, and handed over the same way.
  const film = new Map<Row, Row>(); for (const x of i.scenes.filter((x) => x.film)) { const m = await filmShot(x.film, +(x.end - x.start).toFixed(3), films, beat); fs ??= await serve(films); film.set(x, { src: fs.url + basename(m.location), seconds: m.seconds, w: 1080, h: 1920 }) }
  for (const [n, m] of i.moving ?? []) { fs ??= await serve(films); film.set(i.scenes[n], { src: fs.url + basename(m.location), seconds: m.seconds, w: 1080, h: 1920 }) }
  if (i.template) return await renderComposition('Template', await templateProps(i.template, secs, i.images, i.own ?? [], name), out, beat)
  for (const x of i.scenes.filter((x) => x.live && !x.film)) { ls ??= await serve(dirname(dirname(x.live))); film.set(x, { src: ls.url + x.live.split(sep).slice(-2).join('/'), seconds: CLIP_SECONDS, w: 1080, h: 1920 }) }
  const { at, logo } = await lookup(i.images, i.own ?? []), placed = new Set(i.scenes.flatMap((x) => x.images ?? []))
  const images = i.images.filter((x) => !placed.has(String(x.asset_key).split('/').at(-1))).map((x) => at.get(String(x.asset_key).split('/').at(-1)!)!)
  return await renderComposition('Generic', { scenes: i.scenes.map(({ images: _, live: _l, motion: _m, ...x }) => { const shot = film.get(i.scenes.find((y) => y.start === x.start)!), p = shot ? [shot] : picked({ images: _ }, at); return { ...x, pictures: p, fill: !!shot || fills(x, p, 1080, 1920) } }), images, logo, audio: name, look: i.look }, out, beat)
  } finally { sv?.close(); fs?.close(); ls?.close() }
}
export async function withBrowser<T>(f: (b: Browser) => Promise<T>): Promise<T> {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const close = () => limited('Closing the browser', 15_000, () => b.close()).catch((e) => console.error(e.message))
  try { return await limited('The browser', 10 * 60_000, () => f(b)) } finally { await close() }
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const fontCss = () => ['normal', 'italic'].map((s) => `@font-face{font-family:TriSerif;font-style:${s};src:url(data:font/woff2;base64,${readFileSync(join(W, `fonts/instrument-serif-latin-400-${s}.woff2`)).toString('base64')})}`).join('') + `@font-face{font-family:TriHead;font-weight:800;src:url(data:font/woff2;base64,${readFileSync(join(W, 'fonts/archivo-latin-800-normal.woff2')).toString('base64')})}` + `@font-face{font-family:TriSans;font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(join(W, 'fonts/inter-latin-wght-normal.woff2')).toString('base64')})}`
// Renders [data-slide] elements and refuses text that overflows, leaves the margins or falls back to another font.
export async function shootSlides(html: string, sp: { w: number; h: number }, out: string, prefix = 'slide'): Promise<string[]> {
  mkdirSync(out, { recursive: true })
  return withBrowser(async (b) => {
    const p = await b.newPage({ viewport: { width: sp.w, height: sp.h } })
    await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(async () => { await Promise.all(['800 40px TriHead', '40px TriSans', '40px TriSerif', 'italic 40px TriSerif'].map((f) => document.fonts.load(f))); await document.fonts.ready })
    // Text shrinks to its line and leaves the picture its room, then the limits are measured. The editor runs the same two functions.
    await p.evaluate(`window.__name=(f)=>f;(${fitSlides})(document)`)
    const bad = await p.evaluate(`window.__name=(f)=>f;(()=>{const all=[...document.querySelectorAll('[data-slide]')],ly=[...document.querySelectorAll('[data-slide].ly [data-t]')];ly.forEach(t=>{t.setAttribute('data-t-ly','');t.removeAttribute('data-t')});const e=['800 40px TriHead','40px TriSans'].filter(f=>!document.fonts.check(f)).map(f=>'font missing: '+f).concat((${slideProblems})(document));ly.forEach(t=>{t.setAttribute('data-t','');t.removeAttribute('data-t-ly')});document.querySelectorAll('[data-slide].ly').forEach(s=>{const r=s.getBoundingClientRect(),i=all.indexOf(s);s.querySelectorAll('[data-t]').forEach(t=>{const g=document.createRange();g.selectNodeContents(t);const q=g.getBoundingClientRect();if(q.left<r.left+56||q.right>r.right-56||q.top<r.top+56||q.bottom>r.bottom-56)e.push('slide '+(i+1)+': "'+(t.textContent??'').slice(0,30)+'" leaves the safe margin');if(t.scrollWidth>t.clientWidth+2)e.push('slide '+(i+1)+': "'+(t.textContent??'').slice(0,30)+'" overflows')})});return e})()`) as string[]
    if (bad.length) throw new Error('Layout: ' + bad.join('; '))
    const files: string[] = []
    for (const [i, el] of (await p.locator('[data-slide]').all()).entries()) { const f = join(out, `${prefix}-${String(i + 1).padStart(2, '0')}.png`); await el.screenshot({ path: f }); files.push(f) }
    return files
  })
}
// The cover uses the owner's picture when one was placed on the first slide, or the approved portrait. Pixels are cropped, never redrawn.
// The black and white portrait: the one with the orange halo takes a cover over the orange limit.
export const PORTRAIT = join(ROOT, 'library/brand/founder-portrait-bw.jpeg')
// A picture goes on the cover, cropped to its shape, only when the owner's note says cover or thumbnail.
export const coverPhoto = (own: Row[]) => own.find((x) => x.use === 'show' && !x.seconds && /cover|thumbnail|portada|miniatura/i.test(x.note ?? ''))?.location as string | undefined
async function coverSection(c: { code: string; fields: Row }, photo?: string, logo?: string) {
  const mark = logo ? `<div class="hd" style="top:64px"><span style="display:inline-block;padding:10px 18px;border-radius:12px;background:${(await logoTone(logo)) === 'light' ? '#0A0A0A' : '#FBF7F2'}"><img src="${await dataUri(logo, 700)}" style="position:static;display:block;height:50px;max-width:360px;object-fit:contain"></span></div>` : null
  const face = COVERS.find((x) => x.code === c.code)?.face, f = photo ?? (face && existsSync(PORTRAIT) ? PORTRAIT : null); return `<section data-slide class="cv">${((h) => (mark ? h.replace(/<div class="hd"[^>]*>[^<]*<\/div>/, mark) : h))(coverHtml(c.code, c.fields, face && f ? await dataUri(f, 1400) : null))}</section>` }
export async function renderCover(c: { code: string; fields: Row }, photo: string | undefined, out: string, h = 1920, logo?: string) {
  const y = (h - 1350) / 2, inner = (await coverSection(c, photo, logo)).replace(/^<section[^>]*>|<\/section>$/g, '').replaceAll('position:absolute;inset:0;background', `position:absolute;inset:${-y}px 0;background`).replace(/<svg class="fx" width="1080" height="1350">/g, `<svg class="fx" width="1080" height="${h}" style="top:${-y}px">`).replace(/<rect width="1080" height="1350" filter/g, `<rect width="1080" height="${h}" filter`)
  return (await shootSlides(`<style>${fontCss()}*{box-sizing:border-box;margin:0}body{width:1080px}[data-slide]{position:relative;width:1080px;height:${h}px;overflow:hidden}${COVER_CSS}</style><section data-slide class="cv"><div style="position:absolute;left:0;top:${y}px;width:1080px;height:1350px">${inner}</div></section>`, { w: 1080, h }, out, 'cover'))[0]
}
// One orange idea per headline: the words the director named, or nothing.
const accent = accentHtml
const slidePage = async (copy: Row[], images: Row[], sp: { w: number; h: number }, own: Row[], cover?: { code: string; fields: Row } | null) => {
  const { at, logo } = await lookup(images, own), front = cover ? await coverSection(cover, coverPhoto(own) ?? (copy.length === 1 ? own.find((x) => x.use === 'show')?.location : undefined), own.find((x) => x.use === 'logo')?.location) : null, placed = new Set(copy.flatMap((c: Row) => c.images ?? [])), rest = images.filter((x) => !placed.has(String(x.asset_key).split('/').at(-1)))
  return `<style>${fontCss()}*{box-sizing:border-box;margin:0}body{width:${sp.w}px}${slideCss(sp.w, sp.h)}${COVER_CSS}</style>` + copy.map((c: Row, i) => {
    if (front && i === 0) return front
    const p = picked(c, at) as Pic[], back = !p.length && rest.length && i % 3 === 0 ? at.get(String(rest[(i / 3) % rest.length].asset_key).split('/').at(-1)!) as Pic : null
    return slideHtml(c as Slide, i, copy.length, { pics: p, full: fills(c, p, sp.w, sp.h), back, logo })
  }).join('')
}
export const renderSlides = async (copy: { title: string; body: string }[], images: Row[], sp: { w: number; h: number }, out: string, own: Row[] = [], cover?: { code: string; fields: Row } | null) => shootSlides(await slidePage(copy, images, sp, own, cover), sp, out)
// The files a campaign's slides are drawn from.
export function slideInput(s: Store, campaign: string, plan: Row) {
  const images = [...s.all("select asset_key,location,width,height from asset_versions a where campaign_id=? and kind='image' and invalidated=0 and version=(select max(version) from asset_versions b where b.asset_key=a.asset_key)", campaign), ...((plan.assets ?? []) as Row[]).filter((a) => a.assetId).map((a) => s.get('select asset_key,location,width,height from asset_versions where id=?', a.assetId)!)]
  const own = ((plan.brief.images ?? []) as Row[]).filter((x) => x.use !== 'inspire').map((x) => ({ ...x, location: s.get('select location from asset_versions where id=?', x.asset)!.location as string }))
  return { copy: (plan.creative?.copy ?? []) as Row[], images: images as Row[], own: own as Row[], cover: plan.brief.cover ? { code: plan.brief.cover as string, fields: plan.creative.cover as Row } : null }
}
export type Measured = { back: Buffer; pics: { src: string; x: number; y: number; w: number; h: number }[]; texts: { runs: { text: string; color: string; under: boolean }[]; x: number; y: number; w: number; h: number; font: string; bold: boolean; italic: boolean; size: number; spacing: number; line: number; align: string }[] }
// Takes the drawn slides apart: where every word and picture sits, and the ground behind them.
export async function measureSlides(i: ReturnType<typeof slideInput>, sp: { w: number; h: number }): Promise<Measured[]> {
  const html = await slidePage(i.copy, i.images, sp, i.own, i.cover)
  return withBrowser(async (b) => {
    const p = await b.newPage({ viewport: { width: sp.w, height: sp.h } }); await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready.then(() => 0)); await p.evaluate(`window.__name=(f)=>f;(${fitSlides})(document)`)
    const found = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-slide]')].map((s) => {
      const r = s.getBoundingClientRect(), hex = (c: string) => (c.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map((n) => Math.round(+n).toString(16).padStart(2, '0')).join('').toUpperCase(), box = (e: Element) => { const q = e.getBoundingClientRect(); return { x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height } }
      const pics = [...s.querySelectorAll<HTMLImageElement>('.pics img')].map((m) => ({ src: m.src, ...box(m) }))
      const texts = s.classList.contains('cv') ? [] : [...s.querySelectorAll<HTMLElement>('[data-t]')].map((t) => { const c = getComputedStyle(t), pt = parseFloat(c.paddingTop) + parseFloat(c.borderTopWidth), q = box(t); return { ...q, y: q.y + pt, h: q.h - pt, runs: [...t.childNodes].map((n) => ({ text: n.textContent ?? '', color: hex(getComputedStyle(n.nodeType === 1 ? (n as Element) : t).color), under: n.nodeType === 1 && getComputedStyle(n as Element).backgroundImage !== 'none' })), font: c.fontFamily.includes('TriHead') ? 'Archivo ExtraBold' : c.fontFamily.includes('TriSerif') ? 'Instrument Serif' : 'Inter', bold: +c.fontWeight >= 700, italic: c.fontStyle === 'italic', size: parseFloat(c.fontSize), spacing: parseFloat(c.letterSpacing) || 0, line: parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.2, align: c.textAlign === 'center' ? 'center' : 'left' } })
      return { pics, texts } }))
    await p.addStyleTag({ content: '[data-slide]:not(.cv) [data-t]{color:transparent!important}[data-slide]:not(.cv) [data-t] em{color:transparent!important;background:none!important}.pics img{visibility:hidden}' })
    const out: Measured[] = []; for (const [n, el] of (await p.locator('[data-slide]').all()).entries()) out.push({ back: await el.screenshot(), ...found[n] })
    return out
  })
}
export async function buildSite(c: Row, out: string, own: Row[] = [], made: Row[] = []) {
  const logo = own.find((x) => x.use === 'logo'), tone = logo && await logoTone(logo.location), pics = new Map<string, string>()
  for (const x of own.filter((x) => x.use === 'show')) pics.set(x.key, `<figure><img src="${await dataUri(x.location, 1400)}" alt="${esc(x.note || x.name)}" width="${x.width}" height="${x.height}"></figure>`)
  for (const x of made) pics.set(String(x.asset_key).split('/').at(-1)!, `<figure><img src="${await dataUri(x.location, 1600)}" alt="${esc(x.alt ?? '')}" width="${x.width}" height="${x.height}"></figure>`)
  mkdirSync(out, { recursive: true }); const f = join(out, 'index.html')
  writeFileSync(f, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(c.concept)}</title><style>${fontCss()}*{box-sizing:border-box;margin:0}body{background:#000;color:#F4F3EF;font:18px/1.6 TriSans}section{min-height:80vh;padding:12vh 7vw;display:grid;align-content:center;gap:24px}section:nth-child(even){background:#161616}h1 em,h2 em{font-style:normal;color:#FF6A00}h1,h2{font:800 clamp(40px,8vw,116px)/1 TriHead;letter-spacing:-.035em;text-wrap:balance}p{max-width:60ch}figure{margin:0;display:flex;flex-wrap:wrap}img{max-width:100%;height:auto;max-height:78vh;width:auto;border-radius:14px}.logo{position:absolute;left:7vw;top:32px;z-index:2;max-height:none}.logo img{height:44px;border-radius:0;display:block}.logo.chip{background:#F4F3EF;padding:8px 14px;border-radius:10px}.figs{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));align-items:start}</style>${logo ? `<div class="logo${tone === 'dark' ? ' chip' : ''}"><img src="${await dataUri(logo.location, 400)}" alt="${esc(logo.name)}"></div>` : ''}<main>${(c.copy ?? []).map((x: Row, i: number) => `<section><h${i ? 2 : 1}>${accent(x.title, x.accent)}</h${i ? 2 : 1}><p>${esc(x.body)}</p>${x.images?.length ? `<div class="figs">${x.images.map((k: string) => pics.get(k) ?? '').join('')}</div>` : ''}</section>`).join('')}</main></html>`)
  return f
}
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' }
export function serve(root: string): Promise<{ url: string; close: () => void }> {
  const base = resolve(root)
  const s = createServer((q, r) => { const f = resolve(base, '.' + decodeURIComponent(new URL(q.url!, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!f.startsWith(base + sep) || !existsSync(f)) { r.writeHead(404).end(); return } r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)) })
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${(s.address() as any).port}/`, close: () => s.close() })))
}
// Scrolls to a share of the film and waits until the picture has settled there.
const toFilm = async (p: Page, k: number) => {
  await p.evaluate(async (x) => { const t = document.querySelector('[data-film-track]') as HTMLElement; scrollTo({ top: t.offsetTop + (t.offsetHeight - innerHeight) * x, behavior: 'instant' }); for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)) }, k)
  await p.waitForFunction(() => document.documentElement.dataset.rest === 'yes', null, { timeout: 15_000 }).catch(() => {})
}
export async function checkSite(root: string, shots?: string): Promise<Finding[]> {
  const sv = await serve(root), out: Finding[] = []; shots ??= mkdtempSync(join(tmpdir(), 'site-'))
  try { await withBrowser(async (b) => {
    // Film sites draw flat pictures, so three screens at once are light. Live 3D stays one after another.
    const sizes = [[390, 844], [820, 1180], [1440, 900]], found: Finding[][] = sizes.map(() => []), one = async ([w, h]: number[], out: Finding[]) => {
      const p = await b.newPage({ viewport: { width: w, height: h } }), err: string[] = []
      p.on('pageerror', (e) => err.push(e.message)); p.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) err.push(r.status() + ' ' + r.url()) })
      await p.goto(sv.url, { waitUntil: 'load' }); await p.waitForTimeout(1500)
      // A 3D page that quietly loses its scene still passes layout checks, so ask for the scene itself.
      const gl = await p.evaluate(() => document.documentElement.innerHTML.includes('WebGLRenderer')), drawn = !gl || await p.waitForFunction(() => !!document.querySelector('canvas') && document.body.classList.contains('ready'), null, { timeout: 15_000 }).then(() => true, () => false)
      out.push({ check: `${w}px 3D scene is drawn`, ok: drawn, value: gl ? drawn : 'no 3D' })
      const film = await p.evaluate(() => !!document.querySelector('[data-film-track]'))
      if (film) {
        const ready = await p.waitForFunction(() => document.documentElement.dataset.film === 'ready', null, { timeout: 30_000 }).then(() => true, () => false), at = () => p.evaluate(() => +(document.documentElement.dataset.frame ?? -1)), first = await at()
        await toFilm(p, 0.5); const mid = await at(); await toFilm(p, 1); const last = await at(), n = await p.evaluate(() => +(document.querySelector('[data-film-track]') as HTMLElement).dataset.frames!)
        out.push({ check: `${w}px film plays with the scroll`, ok: ready && first === 0 && mid > n * 0.35 && mid < n * 0.65 && last >= n - 2, value: `${ready ? 'loaded' : 'not loaded'}, pictures ${first}, ${mid}, ${last} of ${n}` })
        await toFilm(p, 0)
      }
      const m = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, alt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, dead: [...document.querySelectorAll('a')].filter((a) => { const h = a.getAttribute('href') ?? ''; return !h || h === '#' || (h.startsWith('#') && !document.querySelector(h)) }).length, name: [...document.querySelectorAll('button,a,input')].filter((x) => !(x.textContent?.trim() || x.getAttribute('aria-label') || (x as HTMLInputElement).labels?.length)).length, small: [...document.querySelectorAll('button,.btn')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height < 40 }).length, lang: document.documentElement.lang }))
      out.push({ check: `${w}px no sideways scroll`, ok: m.over <= 0, value: m.over }, { check: `${w}px no script or load errors`, ok: !err.length, value: err.join(' | ') || 0 }, { check: `${w}px one h1, language, alt text, labels`, ok: m.h1 === 1 && !!m.lang && !m.alt && !m.name, value: `${m.h1} h1, lang ${m.lang}, ${m.alt} missing alt, ${m.name} unnamed` }, { check: `${w}px links work`, ok: !m.dead, value: m.dead }, { check: `${w}px touch targets`, ok: !m.small, value: m.small })
      if (shots) { const seen: number[] = [], look = async (n: string) => { const f = join(shots, `${w}-${n}.png`); await p.screenshot({ path: f }); seen.push(await orangeShare(f)) }; mkdirSync(shots, { recursive: true }); await look('top'); if (film) for (const y of w === 820 ? [0.5] : [0.17, 0.33, 0.5, 0.67, 1]) { await toFilm(p, y); await look(`film-${Math.round(y * 100)}`) }
        for (const y of film ? [0.72, 0.86, 1] : [0.33, 0.66, 1]) { await p.evaluate((k) => scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * k, behavior: 'instant' }), y); await p.waitForTimeout(film ? 700 : 1800); await look(String(Math.round(y * 100))) }
        // A client's cinematic website has its own colours; the orange limit is the Trinity canon.
        if (!film) { const o = Math.max(...seen); out.push({ check: `${w}px orange share, worst view`, ok: o <= CANON.orangeMaxShare, value: (o * 100).toFixed(2) + '%', want: '<= 10%' }) } }
      await p.close()
    }
    if (existsSync(join(root, 'film'))) await Promise.all(sizes.map((x, k) => one(x, found[k]))); else for (const [k, x] of sizes.entries()) await one(x, found[k])
    out.push(...found.flat())
    // People who asked their device for less motion get every stage as a still picture with its words.
    if (existsSync(join(root, 'film'))) {
      const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); await p.goto(sv.url, { waitUntil: 'load' })
      const n = await p.evaluate(async () => { const l = [...document.querySelectorAll('.stage>img')] as HTMLImageElement[]; await Promise.all(l.map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}) })); return l.filter((i) => i.naturalWidth && i.getBoundingClientRect().height > 80 && getComputedStyle(i.parentElement!).opacity === '1').length })
      out.push({ check: 'less motion shows four stills', ok: n === 4, value: n }); await p.close()
    }
  }) } finally { sv.close() }
  const f = join(root, 'index.html'); out.push({ check: 'page weight', ok: statSync(f).size < 3e6, value: statSync(f).size, want: '< 3 MB' })
  if (existsSync(join(root, 'film'))) {
    const size = (d: string) => readdirSync(join(root, d)).reduce((a, x) => a + statSync(join(root, d, x)).size, 0), first = statSync(f).size + statSync(join(root, 'stills/1.webp')).size
    for (const [check, v, max] of [['first load', first, 1.5e6], ['film for computers', size('film/w'), 16e6], ['film for phones', size('film/p'), 9e6]] as const) out.push({ check, ok: v < max, value: v, want: `< ${max / 1e6} MB` })
  }
  return out
}
