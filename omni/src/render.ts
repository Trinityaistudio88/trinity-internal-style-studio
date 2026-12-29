// Deterministic rendering: Remotion for video, Chrome for slides and site checks. No model calls happen here.
import { mkdirSync, writeFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { join, extname, resolve, sep } from 'node:path'
import { chromium, type Browser } from 'playwright-core'
import type { Row } from './db.ts'
import type { Finding } from './sentinel.ts'
const ROOT = join(import.meta.dirname, '..'), W = join(ROOT, 'workers/remotion')
const CHROME = process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
let bundled: Promise<string> | null = null
export async function renderComposition(id: string, props: Row, out: string, onBeat: () => void = () => {}, scale = 1) {
  const [{ bundle }, { renderMedia, selectComposition }] = await Promise.all([import('@remotion/bundler'), import('@remotion/renderer')])
  bundled ??= bundle({ entryPoint: join(W, 'index.tsx'), publicDir: join(W, 'public') })
  const serveUrl = await bundled, browserExecutable = CHROME, composition = await selectComposition({ serveUrl, id, inputProps: props, browserExecutable, logLevel: 'error' })
  let last = 0
  await renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: out, inputProps: props, browserExecutable, concurrency: Number(process.env.RENDER_CONCURRENCY ?? 4), crf: 17, scale, pixelFormat: 'yuv420p', colorSpace: 'bt709', audioCodec: 'aac', audioBitrate: '192k', logLevel: 'error', onProgress: ({ progress }) => { if (progress - last > 0.05) { last = progress; onBeat() } } })
  return out
}
export async function renderReel(i: { scenes: any[]; images: Row[] }, out: string, beat?: () => void) {
  const secs = i.scenes.at(-1).end, name = `score-${secs}.wav`, raw = join(W, 'public', 'raw-' + name)
  if (!existsSync(join(W, 'public', name))) {
    execFileSync('python3', [join(ROOT, 'workers/score.py'), '--generic', String(secs), raw])
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000', join(W, 'public', name)]); bundled = null
  }
  const images = i.images.map((x) => ({ src: `data:image/${extname(x.location).slice(1).replace('jpg', 'jpeg')};base64,${readFileSync(x.location).toString('base64')}` }))
  return renderComposition('Generic', { scenes: i.scenes, images, audio: name }, out, beat)
}
export async function withBrowser<T>(f: (b: Browser) => Promise<T>): Promise<T> {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  try { return await f(b) } finally { await b.close() }
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const fontCss = () => ['normal', 'italic'].map((s) => `@font-face{font-family:TriSerif;font-style:${s};src:url(data:font/woff2;base64,${readFileSync(join(W, `fonts/instrument-serif-latin-400-${s}.woff2`)).toString('base64')})}`).join('') + `@font-face{font-family:TriSans;font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(join(W, 'fonts/inter-latin-wght-normal.woff2')).toString('base64')})}`
// Renders [data-slide] elements and refuses text that overflows, leaves the margins or falls back to another font.
export async function shootSlides(html: string, sp: { w: number; h: number }, out: string, prefix = 'slide'): Promise<string[]> {
  mkdirSync(out, { recursive: true })
  return withBrowser(async (b) => {
    const p = await b.newPage({ viewport: { width: sp.w, height: sp.h } })
    await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready)
    const bad = await p.evaluate(() => { const e: string[] = []
      for (const f of ['TriSerif', 'TriSans']) if (!document.fonts.check(`40px ${f}`)) e.push('font missing: ' + f)
      document.querySelectorAll('[data-slide]').forEach((s, i) => { const r = s.getBoundingClientRect()
        s.querySelectorAll('[data-t]').forEach((t) => { const q = t.getBoundingClientRect(); if (q.left < r.left + 56 || q.right > r.right - 56 || q.top < r.top + 56 || q.bottom > r.bottom - 56) e.push(`slide ${i + 1}: "${(t.textContent ?? '').slice(0, 30)}" leaves the safe margin`); if (t.scrollWidth > t.clientWidth + 2) e.push(`slide ${i + 1}: "${(t.textContent ?? '').slice(0, 30)}" overflows`) }) })
      return e })
    if (bad.length) throw new Error('Layout: ' + bad.join('; '))
    const files: string[] = []
    for (const [i, el] of (await p.locator('[data-slide]').all()).entries()) { const f = join(out, `${prefix}-${String(i + 1).padStart(2, '0')}.png`); await el.screenshot({ path: f }); files.push(f) }
    return files
  })
}
export async function renderSlides(copy: { title: string; body: string }[], images: Row[], sp: { w: number; h: number }, out: string) {
  const css = `${fontCss()}*{box-sizing:border-box;margin:0}body{width:${sp.w}px}[data-slide]{position:relative;width:${sp.w}px;height:${sp.h}px;padding:84px;overflow:hidden;background:#0A0A0A;color:#F5EFE3;font-family:TriSans;display:flex;flex-direction:column;justify-content:space-between}[data-slide]:nth-child(even){background:#F5EFE3;color:#1A1714}h2{font:400 128px/1 TriSerif;letter-spacing:-.02em;text-wrap:balance;overflow-wrap:anywhere}p{font-size:44px;line-height:1.42;max-width:820px}img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5}h2,p{position:relative}`
  return shootSlides(`<style>${css}</style>` + copy.map((c, i) => { const im = images.length && i % 3 === 0 ? images[(i / 3) % images.length] : null; return `<section data-slide>${im ? `<img src="data:image/png;base64,${readFileSync(im.location).toString('base64')}">` : ''}<h2 data-t>${esc(c.title)}</h2><p data-t>${esc(c.body)}</p></section>` }).join(''), sp, out)
}
export async function buildSite(c: Row, out: string) {
  mkdirSync(out, { recursive: true }); const f = join(out, 'index.html')
  writeFileSync(f, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(c.concept)}</title><style>${fontCss()}*{box-sizing:border-box;margin:0}body{background:#0A0A0A;color:#F5EFE3;font:18px/1.6 TriSans}section{min-height:80vh;padding:12vh 7vw;display:grid;align-content:center;gap:24px}section:nth-child(even){background:#F5EFE3;color:#1A1714}h1,h2{font:400 clamp(44px,9vw,136px)/1 TriSerif;letter-spacing:-.02em;text-wrap:balance}p{max-width:60ch}</style><main>${(c.copy ?? []).map((x: Row, i: number) => `<section><h${i ? 2 : 1}>${esc(x.title)}</h${i ? 2 : 1}><p>${esc(x.body)}</p></section>`).join('')}</main></html>`)
  return f
}
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' }
export function serve(root: string): Promise<{ url: string; close: () => void }> {
  const base = resolve(root)
  const s = createServer((q, r) => { const f = resolve(base, '.' + decodeURIComponent(new URL(q.url!, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!f.startsWith(base + sep) || !existsSync(f)) { r.writeHead(404).end(); return } r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)) })
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${(s.address() as any).port}/`, close: () => s.close() })))
}
export async function checkSite(root: string, shots?: string): Promise<Finding[]> {
  const sv = await serve(root), out: Finding[] = []
  try { await withBrowser(async (b) => {
    for (const [w, h] of [[390, 844], [820, 1180], [1440, 900]]) {
      const p = await b.newPage({ viewport: { width: w, height: h } }), err: string[] = []
      p.on('pageerror', (e) => err.push(e.message)); p.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) err.push(r.status() + ' ' + r.url()) })
      await p.goto(sv.url, { waitUntil: 'load' }); await p.waitForTimeout(1500)
      // A 3D page that quietly loses its scene still passes layout checks, so ask for the scene itself.
      const gl = await p.evaluate(() => document.documentElement.innerHTML.includes('WebGLRenderer')), drawn = !gl || await p.waitForFunction(() => !!document.querySelector('canvas') && document.body.classList.contains('ready'), null, { timeout: 15_000 }).then(() => true, () => false)
      out.push({ check: `${w}px 3D scene is drawn`, ok: drawn, value: gl ? drawn : 'no 3D' })
      const m = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, alt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, dead: [...document.querySelectorAll('a')].filter((a) => { const h = a.getAttribute('href') ?? ''; return !h || h === '#' || (h.startsWith('#') && !document.querySelector(h)) }).length, name: [...document.querySelectorAll('button,a,input')].filter((x) => !(x.textContent?.trim() || x.getAttribute('aria-label') || (x as HTMLInputElement).labels?.length)).length, small: [...document.querySelectorAll('button,.btn')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height < 40 }).length, lang: document.documentElement.lang }))
      out.push({ check: `${w}px no sideways scroll`, ok: m.over <= 0, value: m.over }, { check: `${w}px no script or load errors`, ok: !err.length, value: err.join(' | ') || 0 }, { check: `${w}px one h1, language, alt text, labels`, ok: m.h1 === 1 && !!m.lang && !m.alt && !m.name, value: `${m.h1} h1, lang ${m.lang}, ${m.alt} missing alt, ${m.name} unnamed` }, { check: `${w}px links work`, ok: !m.dead, value: m.dead }, { check: `${w}px touch targets`, ok: !m.small, value: m.small })
      if (shots) { mkdirSync(shots, { recursive: true }); await p.screenshot({ path: join(shots, `${w}-top.png`) }); for (const y of [0.33, 0.66, 1]) { await p.evaluate((k) => scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * k, behavior: 'instant' }), y); await p.waitForTimeout(1800); await p.screenshot({ path: join(shots, `${w}-${Math.round(y * 100)}.png`) }) } }
      await p.close()
    }
  }) } finally { sv.close() }
  const f = join(root, 'index.html'); out.push({ check: 'page weight', ok: statSync(f).size < 3e6, value: statSync(f).size, want: '< 3 MB' })
  return out
}
