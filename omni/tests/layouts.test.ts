import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { interpret, preflight } from '../src/director.ts'
import { LAYOUTS, carouselHtml, carouselLength, layoutHtml, shapeOf, type Fill } from '../src/layouts.ts'
import { SPECS } from '../src/policy.ts'
import { toGhl, validate, type Pub } from '../src/publishing.ts'
import { designPage, renderDesign, shootSlides } from '../src/render.ts'
import { TEMPLATES, slidesFor, templateProblems, templateRules } from '../src/templates.ts'
const PX = 'data:image/png;base64,' + (await sharp({ create: { width: 60, height: 80, channels: 3, background: '#456' } }).png().toBuffer()).toString('base64')
const ITEM: Record<string, string> = { posters: 'ONE|IDEA=key', board: '#123456', anatomy: 'Part@20,30', versus: 'Lasts=right', macro: '40,50', swap: 'Dawn=#E8C9B4', zoom: 'Stop@40,60', cross: 'TWO|ROWS', match: 'You love mornings=The tube', making: 'Pour@50,60', light: 'Crown@40,60', closer: '50,60', fill: 'Milk=#F3E9DC', tunnel: 'Water=93 °C' }
// The words each design is made for: rows of capitals, one sentence, or a date.
const fill = (id: string): Fill => { const t = TEMPLATES[id], n = id === 'reinvention' ? 0 : t.items?.[1] ?? 0, pics = id === 'inside' ? n + 1 : t.pics[1]; return { id, words: t.words.map((w) => (['type-stage', 'window'].includes(id) && /^one word/i.test(w) ? 'NOIR' : id === 'menu' && /^the number/.test(w) ? '6' : 'TWO|ROWS')), pics: Array(pics).fill(PX), items: Array(n).fill(ITEM[id] ?? 'Item'), logo: PX } }
test('Designs: every template is drawn as a post, a story and a banner, and stays inside the margins', { timeout: 200_000 }, async () => {
  assert.deepEqual([...LAYOUTS].sort(), Object.keys(TEMPLATES).sort()); assert.equal(LAYOUTS.length, 49); assert.throws(() => layoutHtml({ id: 'nope', words: [], pics: [] }, SPECS.static), /Unknown design/)
  assert.deepEqual([SPECS.static, SPECS.story, SPECS.banner].map(shapeOf), ['post', 'tall', 'wide'])
  const d = mkdtempSync(join(tmpdir(), 'tri-lay-')); await Promise.all(([SPECS.static, SPECS.story, SPECS.banner]).map(async (sp, i) => { const f = await shootSlides(designPage(LAYOUTS.map((id) => layoutHtml(fill(id), sp)).join(''), sp), sp, d, 's' + i); assert.equal(f.length, 49); const m = await sharp(f[3]).metadata(); assert.deepEqual([m.width, m.height], [sp.w, sp.h]) }))
})
test('Designs: each carousel has one slide for every part and one to close', { timeout: 100_000 }, async () => {
  const all: string[] = []; for (const id of LAYOUTS) { const x = fill(id), n = carouselLength(x); assert.ok(n >= 3 && n <= 10, id); assert.equal(slidesFor(x), n); const h = carouselHtml(x, Array.from({ length: n }, () => ({ title: 'TWO|ROWS', body: 'A short line.' })), SPECS.carousel); assert.equal(h.length, n, id); all.push(...h) }
  assert.equal(slidesFor({ id: 'nope', pics: [] }), 0); const part = Math.ceil(all.length / 3), shot = await Promise.all([0, 1, 2].map((i) => { const l = all.slice(i * part, (i + 1) * part); return shootSlides(designPage(l.join(''), SPECS.carousel), SPECS.carousel, mkdtempSync(join(tmpdir(), 'tri-car-'))) })); assert.equal(shot.flat().length, all.length)
})
test('Designs: a request names the format and the design, and wrong fills are refused with the reason', () => {
  const p = interpret('Use the Big Offer template for a post about candles'); assert.equal(p.template, 'offer'); assert.equal(p.format, 'static'); assert.equal(p.seconds, undefined)
  const s = interpret('Use the Coming Soon design as an instagram story'); assert.deepEqual([s.format, s.template, s.platforms], ['story', 'soon', ['instagram', 'facebook']]); assert.equal(interpret('A youtube thumbnail about soap').format, 'banner'); assert.equal(interpret('Tell the story of our soap').format, 'static')
  assert.match(templateRules(interpret('A carousel about soap'), true), /one closing slide/); assert.match(templateRules(p, true), /copy repeats its words/); assert.equal(templateRules(interpret('A website for soap'), true), '')
  const bad = (id: string, o: object, rx: RegExp) => { const b = { ...interpret('A post'), template: undefined }, x = { ...fill(id), ...o }; assert.match(templateProblems(b, { ...x, pics: x.pics.map((_, i) => 'k' + i) }, new Set(x.pics.map((_, i) => 'k' + i))).join(), rx) }
  bad('anatomy', { items: ['Sole', 'Sole@1,2', 'Sole@1,200'] }, /needs a name and a place/); bad('versus', { items: ['a=me', 'b=both', 'c=left'] }, /must end in/); bad('offer', { tone: 'red' }, /tone must be/); bad('howto', { items: ['a', 'b', 'c'] }, /one picture for each step/); bad('lineup', { items: ['a', 'b', 'c'] }, /one picture for each name/); bad('inside', { items: ['a', 'b'] }, /product first/)
  bad('macro', { items: ['4,50', '40,50', '40,95'] }, /between 18 and 82/); bad('swap', { items: ['Dawn', 'Sea=#8FB2C4', 'Moss=green'] }, /a name and a hex/); bad('window', { words: ['ESPRESSO', 'A line'] }, /6 letters/); assert.equal(interpret('Use the Colour Drop template for a reel about tea').template, 'swap')
  bad('zoom', { items: Array(5).fill('Stop@5,60') }, /between 14 and 86/); bad('zoom', { items: ['A@40,60', 'B@40,60', 'C@40,60'] }, /one picture for each item/); bad('match', { items: Array(4).fill('The tube') }, /a need and a name/); bad('cross', { items: ['ONE'] }, /4 to 5/)
  assert.deepEqual(['Endless Zoom', 'Crossed Out', 'Find Your Match'].map((x) => interpret(`Use the ${x} template for a reel about tea`).template), ['zoom', 'cross', 'match'])
  bad('drop', { items: ['Bean'] }, /except the last/); bad('making', { items: Array(5).fill('Pour') }, /a step and a place/); bad('glass', { items: ['A', 'B'] }, /one picture for each item/); bad('gallery', { pics: ['a', 'b'] }, /4 to 6/); bad('paper', { tone: 'cream' }, /tone must be/)
  assert.deepEqual(['One Drop', 'Sketch to Real', 'The Making', 'Paper Cut', 'Behind the Glass', 'Night Gallery'].map((x) => interpret(`Use the ${x} template for a reel about tea`).template), ['drop', 'sketch', 'making', 'paper', 'glass', 'gallery'])
  bad('light', { items: ['Crown@5,60', 'Dial@40,60', 'Strap@50,60'] }, /between 15 and 85/); bad('closer', { items: ['middle'] }, /between 15 and 85/); bad('fill', { items: ['Milk', 'Tea=#884411', 'Ice=blue'] }, /a hex colour/); bad('tunnel', { items: Array(5).fill('Water') }, /a label and a value/); bad('book', { items: ['One', 'Two'] }, /except the last|except the first/); bad('hologram', { pics: ['a'] }, /pics needs 2/)
  assert.deepEqual(['First Light', 'The Archive', 'Pop-up Book', 'Upside Down', 'Layer by Layer', 'Inner Light', 'Hologram', 'Inside the Machine', 'From the Sky', 'Look Closer'].map((x) => interpret(`Use the ${x} template for a reel about tea`).template), ['light', 'archive', 'book', 'flip', 'fill', 'glow', 'hologram', 'tunnel', 'sky', 'closer'])
  const c = interpret('Use the Line-up template for a carousel'); assert.match(preflight(c, { template: { id: 'lineup', words: ['a', 'B'], pics: ['a', 'b', 'c'], items: ['a', 'b', 'c'] }, copy: [{}] }, []).problems.join(), /1 of 5 slides/)
})
test('Designs: a finished design is rendered from the files of a piece', { timeout: 60_000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'tri-des-')), f = join(d, 'shoe.png'); await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="#d8d8d8"/><rect x="100" y="350" width="600" height="300" fill="#234"/></svg>')).png().toFile(f)
  const out = await renderDesign({ id: 'anatomy', words: ['THE|SHOE', 'Three details.'], pics: ['shoe'], items: ['Heel@10,20', 'Lace@50,20', 'Sole@50,95'], tone: '#D9E0D0' }, [], [{ asset_key: 'c/shoe', location: f }], SPECS.static, d); assert.equal(out.length, 1)
  await assert.rejects(renderDesign({ id: 'soon', words: ['a', 'B', 'c'], pics: ['gone'] }, [], [], SPECS.static, d), /is missing/)
})
test('Stories: sent as stories to Instagram and Facebook only', () => {
  const p: Pub = { platform: 'instagram', accountId: 'a', contentType: 'story', caption: 'x', publishAt: new Date(Date.now() + 864e5).toISOString(), media: [{ url: 'https://x.test/a.png', type: 'image/png', checksum: 'c', width: 1080, height: 1920 }] }
  assert.deepEqual(validate(p), []); const g = toGhl(p, 'draft'); assert.equal(g.type, 'story'); assert.equal(g.instagramPostDetails.type, 'story'); assert.equal(g.summary, undefined); assert.equal(toGhl({ ...p, platform: 'facebook' }, 'draft').facebookPostDetails.type, 'story')
  assert.match(validate({ ...p, platform: 'linkedin' }).join(), /only on Instagram/); assert.match(validate({ ...p, media: [{ ...p.media[0], height: 1350 }] }).join(), /9:16/); assert.match(validate({ ...p, media: [p.media[0], p.media[0]] }).join(), /one picture/)
})
