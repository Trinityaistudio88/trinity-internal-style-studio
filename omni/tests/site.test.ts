// Scroll-film websites: what may be ordered, what a plan must respect, and the page that is built.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { contrast, isConcept, readSite, siteProblems } from '../src/site-rules.ts'
import { FRAMES, buildScrollSite, filmTone } from '../src/scrollsite.ts'
import { checkSite } from '../src/render.ts'
import { goodSite } from './site-plan.ts'
const ORDER = 'Scroll website for a car detailing shop. Full detail $120.'
test('Order: contact details are checked before anything is made', () => {
  assert.deepEqual(readSite(undefined), {}); assert.deepEqual(readSite({ whatsapp: '+57 300 123 4567', booking: 'https://cal.com/shop', colors: ['#ff6a00'], email: ' ' }), { whatsapp: '+57 300 123 4567', booking: 'https://cal.com/shop', colors: ['#FF6A00'] })
  for (const [x, m] of [[{ booking: 'javascript:alert(1)' }, /https/], [{ booking: 'http://a.co' }, /https/], [{ whatsapp: 'call me' }, /country code/], [{ email: 'a@b' }, /email/], [{ colors: ['red'] }, /colours/], [{ price: '1' }, /not a website detail/], [{ business: 5 }, /must be text/], ['x', /could not be read/]] as const) assert.throws(() => readSite(x), m)
})
test('Plan: invented facts, unreadable colours and missing stages are refused, a good plan passes', () => {
  const p = goodSite(); assert.deepEqual(siteProblems(p, {}, ORDER), []); assert.ok(contrast('#000000', '#ffffff') === 21)
  const bad = (f: (x: any) => void, m: RegExp, info = {}) => { const x = goodSite(); f(x); assert.match(siteProblems(x, info, ORDER).join('; '), m) }
  bad((x) => x.stages.pop(), /exactly 4 stages, not 3/); bad((x) => { x.palette.ink = '#333333' }, /contrast/); bad((x) => { x.offer.items[0].text = 'Only $49 today' }, /\$49/); bad((x) => { x.closing.body = 'An award-winning team' }, /award/i)
  bad((x) => { x.closing.body = 'Write to me@shop.com' }, /placed by the studio/); bad(() => {}, /owner's colours/, { colors: ['#112233'] }); bad((x) => { x.steps.title = 'Open 24 hours' }, /24/)
  const priced = goodSite(); priced.offer.items[0].text = 'Inside and outside, $120.'; assert.deepEqual(siteProblems(priced, {}, ORDER), [])
  assert.equal(isConcept(p, {}, ORDER), true); assert.equal(isConcept(p, { business: 'Rosa' }, ORDER), false); assert.equal(isConcept(p, {}, 'site for BLACKTIDE'), false)
})
test('Website: pictures and shots become a page that passes at three widths and moves with the scroll', { timeout: 180_000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'tri-ss-')); try {
    const stills: string[] = []; for (const [n, c] of ['#802020', '#208020', '#202080', '#808020'].entries()) { const f = join(d, `k${n}.png`); await sharp({ create: { width: 1920, height: 1080, channels: 3, background: c } }).png().toFile(f); stills.push(f) }
    const shot = join(d, 'shot.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=24:d=6', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', shot])
    const f = await buildScrollSite({ plan: goodSite(), info: { business: 'Rosa <script>alert("x")</script>' }, order: ORDER, stills, shots: [null, shot, null], own: [{ use: 'show', location: stills[0], name: 'Our "shop"', note: '' }] }, join(d, 'site')), html = readFileSync(f, 'utf8')
    for (const s of ['w', 'p']) assert.equal(readdirSync(join(d, 'site/film', s)).length, FRAMES * 3)
    const mean = async (x: string) => (await sharp(join(d, 'site/film/w', x)).stats()).channels.map((c) => Math.round(c.mean)); const [a, z] = [await mean('000.webp'), await mean('143.webp')]
    assert.ok(a[0] > 110 && a[1] < 50, String(a)); assert.ok(z[0] > 110 && z[1] > 110 && z[2] < 50, String(z)) // starts on the first picture and ends on the last
    assert.ok(!html.includes('<script>alert')); assert.match(html, /class="btn "[^>]*href="#offer"/); assert.ok(!html.includes('An invented brand')); assert.match(html, /Our &#34;shop&#34;/)
    // A dark film on a light page gets its own readable colours; a film that fits the page keeps the page's.
    const page = { bg: '#F6F0E6', ink: '#2A1C12' }, t = await filmTone(stills.slice(0, 1), page); assert.ok(contrast(t.bg, t.ink) >= 7 && t.ink === '#ffffff', JSON.stringify(t)); assert.deepEqual(await filmTone(stills.slice(0, 1), { bg: '#0B0D10', ink: '#F2F4F5' }), { bg: '#0B0D10', ink: '#F2F4F5' })
    // On a phone every offer card takes the full width, however many there are.
    { const { chromium } = await import('playwright-core'), b = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' }); try { const t = await b.newPage({ viewport: { width: 390, height: 844 } }); await t.goto('file://' + join(d, 'site/index.html')); const w = await t.$$eval('.cards li', (l) => l.map((x) => (x as HTMLElement).offsetWidth)); assert.ok(w.length && w.every((x) => x > 300), String(w)) } finally { await b.close() } }
    const c = await checkSite(join(d, 'site')); assert.deepEqual(c.filter((x) => !x.ok), []); assert.equal(c.filter((x) => /film plays/.test(x.check)).length, 3)
  } finally { rmSync(d, { recursive: true, force: true }) }
})
