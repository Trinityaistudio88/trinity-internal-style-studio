// The one place slides are drawn. The renderer and the editor on the studio page both use this file, so what is edited is what is made.
// No imports here: web/build.ts copies this file and covers.ts into the page.
export type Slide = { title: string; body: string; accent?: string; images?: string[]; show?: string; ground?: string; align?: string; place?: string; size?: number }
export type Pic = { src: string; w: number; h: number; alt?: string }
export const GROUNDS = ['auto', 'black', 'graphite', 'white'] as const, ALIGNS = ['left', 'center'] as const, PLACES = ['spread', 'top', 'middle', 'bottom'] as const, SIZE = [0.6, 1.3] as const
const x = (t: string) => String(t ?? '').replace(/[&<>"]/g, (c) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }) as Record<string, string>)[c])
// One orange idea per headline: the words that were named, or nothing.
export const accentHtml = (t: string, a?: string) => { const i = a ? t.toLowerCase().indexOf(a.toLowerCase()) : -1; return i < 0 ? x(t) : x(t.slice(0, i)) + `<em>${x(t.slice(i, i + a!.length))}</em>` + x(t.slice(i + a!.length)) }
export const slideCss = (w: number, h: number) => `[data-slide],[data-slide] *{box-sizing:border-box;margin:0}[data-slide]{position:relative;width:${w}px;height:${h}px;padding:84px;overflow:hidden;background:#000;color:#F4F3EF;font-family:TriSans;font-size:16px;line-height:1.5;text-align:left;display:flex;flex-direction:column;justify-content:space-between}[data-slide].graphite{background:#161616}
[data-slide] h2{font:800 calc(116px*var(--z,1))/.98 TriHead;letter-spacing:-.035em;text-wrap:balance;overflow-wrap:anywhere;position:relative}[data-slide] p{font-size:calc(48px*var(--z,1));line-height:1.38;max-width:860px;letter-spacing:-.012em;position:relative;white-space:pre-line;text-wrap:pretty}[data-slide] .bgi{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5}
[data-slide].pic{gap:40px;justify-content:flex-start}.pic h2{font-size:calc(96px*var(--z,1));flex:none}.pic p{font-size:calc(40px*var(--z,1));flex:none;max-width:none}.pics{flex:1 1 0;min-height:0;display:grid;gap:20px;grid-template-columns:1fr;grid-template-rows:minmax(0,1fr)}.pics.n2,.pics.n3,.pics.n4{grid-template-columns:1fr 1fr}.pics.n3,.pics.n4{grid-template-rows:minmax(0,1fr) minmax(0,1fr)}.pics.n3>:first-child{grid-column:1/-1}.pics>div{min-width:0;min-height:0;display:grid;place-items:center;overflow:hidden}.pics.n1>div{place-items:center start}.pics img{object-fit:fill;border-radius:14px;display:block}
[data-slide] h2 em{font-style:normal;color:#FF6A00}
.say{padding-top:150px}.say h2{font-size:calc(132px*var(--z,1));z-index:1}.say .big{position:absolute;right:-20px;bottom:340px;font:800 560px/.8 TriHead;letter-spacing:-.07em;color:transparent;-webkit-text-stroke:3px #ffffff24}.say p{border-top:2px solid #ffffff38;padding-top:36px;max-width:none;width:100%;margin-bottom:46px}
.tk{position:absolute;left:84px;right:84px;bottom:52px;display:flex;gap:10px}.tk i{flex:1;height:5px;border-radius:3px;background:#ffffff2e}.tk i.on{background:#F4F3EF}[data-slide]:not(.cv){padding-bottom:104px}
[data-slide].full{justify-content:flex-end;gap:28px;background:#000;color:#F4F3EF}.full .bgi{opacity:1!important}.full .sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.25),rgba(0,0,0,0) 35%,rgba(0,0,0,.9) 82%);width:auto;height:auto;border:0;border-radius:0}.full.top .sh,.full.middle .sh{background:rgba(0,0,0,.52)}
.haslogo{padding-top:196px}.logo{position:absolute;left:84px;top:72px;height:84px;display:flex;align-items:center}.logo img{max-height:72px;max-width:320px;object-fit:contain}.logo.chip{padding:10px 18px;border-radius:12px;background:#F4F3EF}.logo.chip img{max-height:60px}
[data-slide].white{background:#F4F3EF;color:#000}.white h2 em{color:inherit;background:linear-gradient(#FF6A00,#FF6A00) 0 92%/100% .13em no-repeat}.white.say .big{-webkit-text-stroke-color:#00000024}.white.say p{border-color:#00000038}.white .tk i{background:#0000002e}.white .tk i.on{background:#000}.white .bgi{opacity:.18}
[data-slide].center{text-align:center}.center p{margin-inline:auto}.center .pics.n1>div{place-items:center}.center.say .big{right:50%;transform:translateX(50%)}
[data-slide].top{justify-content:flex-start;gap:44px}[data-slide].middle{justify-content:center;gap:44px}[data-slide].bottom{justify-content:flex-end;gap:44px}`
// Filling the frame crops, so it is only allowed when almost nothing of the picture is lost, unless the owner asks for it by hand.
export const suits = (p: Pic & { made?: boolean }, w: number, h: number) => !!p.made || Math.abs(Math.log((p.w / p.h) / (w / h))) < 0.08
export function slideHtml(c: Slide, i: number, n: number, o: { pics?: Pic[]; full?: boolean; back?: Pic | null; logo?: { src: string; tone: string } | null } = {}) {
  const p = o.pics ?? [], full = !!o.full && p.length === 1, back = !p.length ? o.back : null, auto = !c.ground || c.ground === 'auto', ground = auto ? (i % 2 ? 'graphite' : '') : c.ground === 'black' ? '' : c.ground!, dark = full || ground !== 'white', chip = o.logo && o.logo.tone !== 'solid' && (o.logo.tone === 'dark') === dark
  const cls = [o.logo && 'haslogo', full && 'full', p.length && !full && 'pic', !p.length && !back && 'say', !full && ground, c.align === 'center' && 'center', c.place && c.place !== 'spread' && c.place].filter(Boolean).join(' '), z = Math.min(SIZE[1], Math.max(SIZE[0], Number(c.size) || 1))
  return `<section data-slide class="${cls}" style="--z:${z}">${full ? `<img class="bgi" src="${p[0].src}" alt=""><div class="sh"></div>` : back ? `<img class="bgi" src="${back.src}" alt="">` : ''}${!p.length && !back && n > 1 ? `<div class="big" aria-hidden="true">${i + 1}</div>` : ''}${o.logo ? `<div class="logo${chip ? ' chip' : ''}"${chip && !dark ? ' style="background:#000"' : ''}><img src="${o.logo.src}" alt=""></div>` : ''}<h2 data-t>${accentHtml(c.title, c.accent)}</h2>${p.length && !full ? `<div class="pics n${p.length}">${p.map((q) => `<div><img src="${q.src}" alt=""></div>`).join('')}</div>` : ''}${c.body ? `<p data-t>${x(c.body)}</p>` : ''}${n > 1 ? `<div class="tk">${Array.from({ length: n }, (_, k) => `<i${k <= i ? ' class="on"' : ''}></i>`).join('')}</div>` : ''}</section>`
}
// Runs inside the page, in the renderer and in the editor alike. Shrinks cover words and picture captions until they fit.
export function fitSlides(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-fit]').forEach((e) => { let z = parseFloat(getComputedStyle(e).fontSize); while (e.scrollWidth > e.clientWidth + 1 && z > 24) { z -= 3; e.style.fontSize = z + 'px' } })
  for (const s of root.querySelectorAll<HTMLElement>('[data-slide].pic')) {
    const g = s.querySelector<HTMLElement>('.pics')!, h = s.querySelector<HTMLElement>('h2')!, b = s.querySelector<HTMLElement>('p')
    let hs = parseFloat(getComputedStyle(h).fontSize), bs = b ? parseFloat(getComputedStyle(b).fontSize) : 32
    while (g.clientHeight < s.clientHeight * 0.48 && (hs > 60 || bs > 32)) { hs = Math.max(60, hs - 4); bs = Math.max(32, bs - 1); h.style.fontSize = hs + 'px'; if (b) b.style.fontSize = bs + 'px' }
    for (const c of g.children) { const im = c.querySelector('img')!; if (!im.naturalWidth) continue; const k = Math.min((c as HTMLElement).clientWidth / im.naturalWidth, (c as HTMLElement).clientHeight / im.naturalHeight); im.style.width = im.naturalWidth * k + 'px'; im.style.height = im.naturalHeight * k + 'px' }
  }
}
// The same limits everywhere: text stays 56 pixels inside the edge, nothing overlaps and pictures keep their room. Sizes are real slide pixels.
export function slideProblems(root: ParentNode): string[] {
  const e: string[] = [], short = (t: Element) => `"${(t.textContent ?? '').slice(0, 30)}"`
  root.querySelectorAll<HTMLElement>('[data-slide]').forEach((s, i) => {
    const r = s.getBoundingClientRect(), k = r.width / s.offsetWidth || 1, m = 56 * k, ts = [...s.querySelectorAll('[data-t]')]
    if (s.classList.contains('pic') && s.querySelector('.pics')!.clientHeight < s.clientHeight * 0.3) e.push(`slide ${i + 1}: ${short(s)} has too much text beside its picture`)
    for (const t of ts) { const q = t.getBoundingClientRect(); if (q.left < r.left + m - 1 || q.right > r.right - m + 1 || q.top < r.top + m - 1 || q.bottom > r.bottom - m + 1) e.push(`slide ${i + 1}: ${short(t)} leaves the safe margin`); if (t.scrollWidth > t.clientWidth + 2) e.push(`slide ${i + 1}: ${short(t)} overflows`) }
    if (!s.classList.contains('cv')) for (let a = 1; a < ts.length; a++) if (ts[a].getBoundingClientRect().top < ts[a - 1].getBoundingClientRect().bottom - 2) e.push(`slide ${i + 1}: the words run into each other`)
  })
  return e
}
