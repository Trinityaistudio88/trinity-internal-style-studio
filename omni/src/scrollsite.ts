// Turns four pictures and up to three shots into a static scroll-film website. No model calls happen here.
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { sha, type Row } from './db.ts'
import { logoTone } from './images.ts'
import { fontCss } from './render.ts'
import { contrast, isConcept, type SiteInfo } from './site-rules.ts'
export const STAGES = 4, SHOTS = 3, FRAMES = 48 // pictures kept from each shot
const run = promisify(execFile), W = 1920, H = 1080
const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const pad = (n: number) => String(n).padStart(3, '0')
// A few encoders at a time, so a small server is not overloaded.
async function each<T>(list: T[], f: (x: T, i: number) => Promise<unknown>, at = 4) { let n = 0; await Promise.all(Array.from({ length: at }, async () => { while (n < list.length) { const i = n++; await f(list[i], i) } })) }

// Every transition becomes the same number of pictures, whether it was filmed or is a dissolve between two stills.
async function transition(from: string, to: string, shot: string | null, dir: string): Promise<string[]> {
  mkdirSync(dir, { recursive: true })
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`, still = (f: string) => ['-loop', '1', '-framerate', '24', '-t', '2.1', '-i', f]
  await run('ffmpeg', shot ? ['-v', 'error', '-y', '-i', shot, '-an', '-vf', fit, '-q:v', '2', join(dir, '%04d.jpg')]
    : ['-v', 'error', '-y', ...still(from), ...still(to), '-filter_complex', `[0]${fit},format=yuv420p[a];[1]${fit},format=yuv420p[b];[a][b]xfade=transition=fade:duration=${(FRAMES - 1) / 24}:offset=0`, '-frames:v', String(FRAMES), '-q:v', '2', join(dir, '%04d.jpg')])
  const all = readdirSync(dir).sort(); if (all.length < FRAMES) throw new Error(`A shot has only ${all.length} pictures`)
  return Array.from({ length: FRAMES }, (_, i) => join(dir, all[Math.round((i * (all.length - 1)) / (FRAMES - 1))]))
}

// The words lie on the left and at the bottom of the film. When the pictures are dark and the page is light, or the other way round,
// the film gets its own colours, taken from the pictures, so there is never a pale fog over a dark film.
export async function filmTone(stills: string[], c: Row): Promise<{ bg: string; ink: string }> {
  const all = await Promise.all(stills.map(async (f) => (await sharp(await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer()).extract({ left: 0, top: H / 3, width: W * 0.4, height: (H * 2) / 3 }).stats()).channels.slice(0, 3).map((x) => x.mean)))
  const mean = [0, 1, 2].map((k) => all.reduce((n, x) => n + x[k], 0) / all.length), hex = (v: number[]) => '#' + v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join(''), light = (x: string) => contrast(x, '#000000') > contrast(x, '#ffffff')
  if (light(hex(mean)) === light(c.bg)) return { bg: c.bg, ink: c.ink }
  const to = light(hex(mean)) ? 255 : 0, ink = to ? '#14110f' : '#ffffff'; let bg = hex(mean)
  for (let k = 0; k <= 1 && contrast(bg, ink) < 10; k += 0.05) bg = hex(mean.map((v) => v + (to - v) * k))
  return { bg, ink }
}
export function mainAction(info: SiteInfo): { href: string; kind: 'booking' | 'whatsapp' | 'email' | 'offer' } {
  if (info.booking) return { href: info.booking, kind: 'booking' }
  if (info.whatsapp) return { href: 'https://wa.me/' + info.whatsapp.replace(/\D/g, ''), kind: 'whatsapp' }
  return info.email ? { href: 'mailto:' + info.email, kind: 'email' } : { href: '#offer', kind: 'offer' }
}

type Input = { plan: Row; info: SiteInfo; order: string; stills: string[]; shots: (string | null)[]; own: Row[] }
export async function buildScrollSite(i: Input, out: string, beat: () => void = () => {}): Promise<string> {
  if (i.stills.length !== STAGES || i.shots.length !== SHOTS) throw new Error('A scroll film needs four pictures and three transitions')
  // Built next to the old version and swapped in at the end, so a failed build never leaves half a website.
  const tmp = mkdtempSync(join(tmpdir(), 'tri-site-')), site = join(tmp, 'site')
  try {
    for (const d of ['film/w', 'film/p', 'stills', 'photos']) mkdirSync(join(site, d), { recursive: true })
    const frames: string[] = []
    for (let n = 0; n < SHOTS; n++) { frames.push(...await transition(i.stills[n], i.stills[n + 1], i.shots[n], join(tmp, 's' + n))); beat() }
    const wide = (f: string) => sharp(f).resize(1600, 900, { fit: 'cover' }), tall = async (f: string) => sharp(await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer()).extract({ left: (W - 810) / 2, top: 0, width: 810, height: H }).resize(720, 960)
    await each(frames, async (f, n) => { await wide(f).webp({ quality: 70 }).toFile(join(site, `film/w/${pad(n)}.webp`)); await (await tall(f)).webp({ quality: 68 }).toFile(join(site, `film/p/${pad(n)}.webp`)); if (n % 24 === 0) beat() })
    await each(i.stills, async (f, n) => { await wide(f).webp({ quality: 80 }).toFile(join(site, `stills/${n + 1}.webp`)) })
    const show = i.own.filter((x) => x.use === 'show'), logo = i.own.find((x) => x.use === 'logo'), photos: Row[] = []
    for (const [n, x] of show.entries()) { const r = await sharp(x.location).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toFile(join(site, `photos/${n + 1}.webp`)); photos.push({ src: `photos/${n + 1}.webp`, w: r.width, h: r.height, alt: x.note || x.name }) }
    if (logo) await sharp(logo.location).resize(480, 160, { fit: 'inside', withoutEnlargement: true }).png().toFile(join(site, 'logo.png'))
    cpSync(join(import.meta.dirname, '../web/scrollsite/film.js'), join(site, 'film.js'))
    const mark = sha(['film/w', 'film/p', 'stills', 'photos'].flatMap((d) => readdirSync(join(site, d)).sort().map((f) => sha(readFileSync(join(site, d, f))))).join('') + readFileSync(join(site, 'film.js'), 'utf8')).slice(0, 16)
    writeFileSync(join(site, 'index.html'), page(i, photos, logo ? { name: logo.name, tone: await logoTone(logo.location) } : null, frames.length, mark, await filmTone(i.stills, i.plan.palette)))
    rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, '..'), { recursive: true })
    try { renameSync(site, out) } catch { cpSync(site, out, { recursive: true }) } // another disk cannot be renamed onto
    return join(out, 'index.html')
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

function page(i: Input, photos: Row[], logo: { name: string; tone: string } | null, frames: number, mark: string, film: { bg: string; ink: string }): string {
  const p = i.plan, { bg, ink, accent } = p.palette as Record<'bg' | 'ink' | 'accent', string>, act = mainAction(i.info), concept = isConcept(p, i.info, i.order), name = i.info.business || p.brand
  const onAccent = contrast(accent, '#ffffff') >= contrast(accent, '#0b0b0b') ? '#ffffff' : '#0b0b0b', mix = contrast(accent, bg) >= 4.5 ? accent : ink, filmMix = contrast(accent, film.bg) >= 4.5 ? accent : film.ink, isDark = (x: string) => contrast(x, '#ffffff') > contrast(x, '#000000'), dark = contrast(bg, '#ffffff') > contrast(bg, '#000000')
  const words = (t: string, a?: string) => { const n = a ? t.toLowerCase().indexOf(a.toLowerCase()) : -1; return n < 0 ? esc(t) : `${esc(t.slice(0, n))}<em>${esc(t.slice(n, n + a!.length))}</em>${esc(t.slice(n + a!.length))}` }
  const out = act.href.startsWith('https:') ? ' target="_blank" rel="noopener"' : '', button = (c = '') => `<a class="btn ${c}" href="${esc(act.href)}"${out}>${esc(p.action.label)}</a>`
  const mk = logo ? `<img src="logo.png" alt="${esc(name)}"${logo.tone !== 'solid' && ((logo.tone === 'dark') === dark || (logo.tone === 'dark') === isDark(film.bg)) ? ' class="chip"' : ''}>` : esc(name)
  const contact = [i.info.address && [p.words.address, esc(i.info.address)], i.info.hours && [p.words.hours, esc(i.info.hours)], i.info.whatsapp && ['WhatsApp', `<a href="https://wa.me/${i.info.whatsapp.replace(/\D/g, '')}" target="_blank" rel="noopener">${esc(i.info.whatsapp)}</a>`], i.info.email && [p.words.email, `<a href="mailto:${esc(i.info.email)}">${esc(i.info.email)}</a>`]].filter(Boolean) as string[][]
  const facts = !concept ? JSON.stringify({ '@context': 'https://schema.org', '@type': 'LocalBusiness', name, ...(i.info.address ? { address: i.info.address } : {}), ...(i.info.whatsapp ? { telephone: i.info.whatsapp } : {}), ...(i.info.email ? { email: i.info.email } : {}) }).replace(/</g, '\\u003c') : ''
  const head = p.type === 'bold' ? '800 1em/.94 TriHead,sans-serif' : '400 1em/.98 TriSerif,Georgia,serif', size = p.type === 'bold' ? 'clamp(42px,6.6vw,104px)' : 'clamp(50px,7.6vw,124px)'
  return `<!doctype html><html lang="${esc(p.language)}" data-build="${mark}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.title)}</title><meta name="description" content="${esc(p.description)}"><meta name="theme-color" content="${bg}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}"><meta property="og:image" content="stills/1.webp"><link rel="preload" as="image" href="stills/1.webp">
<style>${fontCss()}
:root{--bg:${bg};--ink:${ink};--accent:${accent};--on:${onAccent};--mix:${mix};--soft:color-mix(in srgb,var(--ink) 72%,var(--bg));--line:color-mix(in srgb,var(--ink) 18%,transparent);--x:clamp(22px,5vw,80px)}
*{box-sizing:border-box;margin:0}html{background:var(--bg);color:var(--ink);scroll-behavior:smooth;scroll-padding-top:96px}body{font:400 18px/1.55 TriSans,system-ui,sans-serif;overflow-x:clip}img{display:block;max-width:100%}a{color:inherit}
h1,h2{font:${head};font-size:${size};letter-spacing:${p.type === 'bold' ? '-.035em' : '-.025em'};text-wrap:balance;overflow-wrap:break-word}em{font-style:${p.type === 'bold' ? 'normal' : 'italic'};color:var(--mix)}p{text-wrap:pretty}
.skip{position:fixed;left:12px;top:-80px;z-index:9;background:var(--ink);color:var(--bg);padding:12px 18px}.skip:focus{top:12px}:focus-visible{outline:3px solid var(--mix);outline-offset:4px;border-radius:6px}
.film,header{--bg:${film.bg};--ink:${film.ink};--mix:${filmMix}}.past header,.still header,.still .film{--bg:${bg};--ink:${ink};--mix:${mix}}
header{color:var(--ink);transition:background .3s;position:fixed;inset:0 0 auto;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px var(--x)}header:before{content:"";position:absolute;inset:0 0 -34px;z-index:-1;background:linear-gradient(var(--bg),transparent);opacity:.82;pointer-events:none}
.past header,.still header{background:var(--bg);box-shadow:0 1px var(--line)}.past header:before,.still header:before{display:none}
.mark{font:${head};font-size:27px;text-decoration:none;display:flex;align-items:center;min-height:44px;overflow-wrap:anywhere}.mark img{height:38px;width:auto}.chip{background:${logo?.tone === 'dark' ? '#fff' : '#111'};padding:6px 10px;border-radius:8px}
.btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;min-height:50px;padding:10px 26px;border-radius:99px;background:var(--accent);color:var(--on);font-weight:620;text-decoration:none;transition:transform .35s cubic-bezier(.16,1,.3,1)}.btn:hover{transform:translateY(-3px)}.btn.big{min-height:62px;padding:14px 36px;font-size:20px}header .btn{flex:none;max-width:56vw;line-height:1.2}
.film{color:var(--ink);background:var(--bg);position:relative;height:560svh}.pin{position:sticky;top:0;height:100svh;overflow:hidden}.pin canvas,.pin>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pin:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,color-mix(in srgb,var(--bg) 88%,transparent),color-mix(in srgb,var(--bg) 50%,transparent) 34%,transparent 60%),linear-gradient(0deg,color-mix(in srgb,var(--bg) 70%,transparent),transparent 40%)}
.stage{position:absolute;z-index:2;left:var(--x);bottom:max(9svh,52px);width:min(46vw,760px);opacity:var(--v,0);transform:translateY(calc((1 - var(--v,0))*46px))}.stage>img{display:none}.stage p{margin-top:20px;font-size:clamp(18px,1.6vw,23px);max-width:34ch}.stage:first-of-type{--v:1}
.rail{position:absolute;z-index:2;right:var(--x);bottom:max(9svh,52px);display:grid;gap:9px}.rail i{width:34px;height:3px;border-radius:2px;background:var(--ink);opacity:.28}.rail i.on{opacity:1;background:var(--mix)}
section{padding:clamp(90px,15vh,190px) var(--x)}section h2{max-width:13em;font-size:clamp(42px,5.4vw,88px)}
.list{list-style:none;padding:0;margin-top:clamp(40px,7vh,84px);border-top:1px solid var(--line)}.list li{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:12px 5vw;padding:30px 0;border-bottom:1px solid var(--line)}.list b{font:${head};font-size:clamp(28px,2.9vw,44px)}.list p{color:var(--soft);max-width:46ch;font-size:20px}
.steps{list-style:none;padding:0;counter-reset:n;margin-top:clamp(40px,7vh,84px);display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:44px 5vw}.steps li{counter-increment:n}.steps li:before{content:counter(n);font:${head};font-size:clamp(72px,8vw,128px);color:var(--mix);display:block;margin-bottom:22px}.steps b{font-size:22px;font-weight:640}.steps p{color:var(--soft);margin-top:8px;max-width:36ch}
.photos{display:flex;flex-wrap:wrap;gap:18px;margin-top:clamp(40px,7vh,84px)}.photos figure{flex:1 1 340px;display:grid;place-items:start}.photos img{width:auto;height:auto;max-height:82vh;border-radius:6px}
.end{text-align:center;display:grid;justify-items:center;gap:30px;min-height:80svh;align-content:center}.end h2{font-size:${size};max-width:10em}.end p{max-width:44ch;font-size:21px;color:var(--soft)}
footer{border-top:1px solid var(--line);padding:44px var(--x) 60px;display:flex;flex-wrap:wrap;gap:26px 60px;justify-content:space-between;font-size:16px}footer dl{display:flex;flex-wrap:wrap;gap:22px 54px}dt{color:var(--soft)}dd{margin:0;white-space:pre-line;overflow-wrap:anywhere}footer a{display:inline-flex;align-items:center;min-height:44px}.note{color:var(--soft);max-width:44ch}
@media(max-width:860px){.stage{width:auto;right:var(--x);bottom:max(11svh,72px)}.mark{font-size:22px;line-height:1.05;max-width:40vw}.pin canvas,.pin>img{height:min(133vw,74svh)}.rail{grid-auto-flow:column;right:auto;left:var(--x);bottom:max(4svh,30px)}.pin:after{inset:auto 0 0;top:calc(min(133vw,74svh) - 42svh);background:linear-gradient(transparent,color-mix(in srgb,var(--bg) 82%,transparent) 50%,var(--bg) 35svh)}.list li{grid-template-columns:1fr}header .btn{padding:8px 18px;min-height:46px;font-size:16px}}
.still .film{height:auto}.still .pin{position:static;height:auto;overflow:visible;padding-top:96px}.still .pin:after,.still canvas,.still .pin>img,.still .rail{display:none}.still .stage{position:static;opacity:1;transform:none;width:auto;padding:0 var(--x) 70px}.still .stage>img{display:block;width:100%;height:auto;border-radius:6px;margin-bottom:28px}.still .stage p{max-width:52ch}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important}}</style></head>
<body><script>document.documentElement.classList.toggle('still',matchMedia('(prefers-reduced-motion:reduce)').matches)</script><noscript><style>header{position:static!important}.film{height:auto!important}.pin{position:static!important;height:auto!important;padding-top:96px}.pin:after,.pin>img,.pin canvas,.rail{display:none!important}.stage{position:static!important;opacity:1!important;transform:none!important;width:auto!important;padding:0 var(--x) 70px}.stage>img{display:block!important}</style></noscript>
<a class="skip" href="#offer">${esc(p.words.skip)}</a><header id="top"><a class="mark" href="#top">${mk}</a>${button()}</header>
<main><div class="film" data-film-track data-frames="${frames}" data-build="${mark}"><div class="pin"><img src="stills/1.webp" alt="" width="1600" height="900"><canvas aria-hidden="true"></canvas>
${(p.stages as Row[]).map((x, n) => `<div class="stage"><img src="stills/${n + 1}.webp" alt="${esc(x.alt)}" width="1600" height="900" loading="lazy"><h${n ? 2 : 1}>${words(x.title, x.accent)}</h${n ? 2 : 1}><p>${esc(x.body)}</p></div>`).join('\n')}
<div class="rail" aria-hidden="true">${'<i></i>'.repeat(STAGES)}</div></div></div>
<section id="offer"><h2>${esc(p.offer.title)}</h2><ul class="list">${(p.offer.items as Row[]).map((x) => `<li><b>${esc(x.name)}</b><p>${esc(x.text)}</p></li>`).join('')}</ul></section>
${photos.length ? `<section id="photos"><h2>${esc(p.gallery.title)}</h2><div class="photos">${photos.map((x) => `<figure><img src="${x.src}" alt="${esc(x.alt)}" width="${x.w}" height="${x.h}" loading="lazy"></figure>`).join('')}</div></section>` : ''}
<section id="how"><h2>${esc(p.steps.title)}</h2><ol class="steps">${(p.steps.items as Row[]).map((x) => `<li><b>${esc(x.name)}</b><p>${esc(x.text)}</p></li>`).join('')}</ol></section>
<section class="end" id="contact"><h2>${esc(p.closing.title)}</h2><p>${esc(p.closing.body)}</p>${button('big')}</section></main>
<footer><div><strong>${esc(name)}</strong><p class="note">${concept ? esc(p.words.concept) : ''} ${esc(p.words.film)}</p></div>${contact.length ? `<dl>${contact.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}</footer>
${facts ? `<script type="application/ld+json">${facts}</script>` : ''}<script src="film.js" defer></script></body></html>`
}
