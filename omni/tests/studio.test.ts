// The real page against the real gateway, in a real browser, on a phone and a computer.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { Store, id, now } from '../src/db.ts'
import { seedProviders } from '../src/governance.ts'
import { gateway } from '../src/gateway.ts'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { ingestBundled } from '../src/skills.ts'
import { loadProgram, seedBrain } from '../src/brain.ts'
const s = new Store(); seedProviders(s); ingestBundled(s); seedBrain(s); const OW = 'o'.repeat(32), g = gateway(s, { service: 's'.repeat(32), owner: OW, web: join(import.meta.dirname, '../web'), data: mkdtempSync(join(tmpdir(), 'page-')) }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r()))
const url = `http://127.0.0.1:${(g.address() as any).port}/`, b = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' }); after(async () => { await b.close(); g.close() })
const open = async (width: number, height: number) => { const c = await b.newContext({ viewport: { width, height } }), p = await c.newPage(), errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); await p.fill('input', OW); await p.click('button'); await p.waitForSelector('.block textarea'); return { p, errors } }
const wide = (p: any) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
test('Studio: two pasted prompts and a format become two productions', async () => {
  const { p, errors } = await open(1280, 900); await p.fill('.block textarea', 'First prompt\n\nwith --- dashes\n---\nand details'); await p.click('text=Add another prompt'); await p.locator('.block textarea').nth(1).fill('Second prompt'); await p.locator('.block select').nth(1).selectOption('carousel')
  await p.click('.shapes label:has-text("Reel")'); await p.click('button:has-text("Create 2 pieces")'); await p.waitForSelector('.pc'); assert.equal(await p.locator('.pc').count(), 2)
  const j = s.all("select input from production_jobs where type='produce' order by rowid").map((r) => JSON.parse(r.input)); assert.deepEqual(j.map((x) => [x.format, x.seconds ?? null, x.slides ?? null]), [['reel', 30, null], ['carousel', null, 7]]); assert.match(j[0].instruction, /and details/); assert.deepEqual(errors, [])
})
test('Studio: a month is planned, changed and started, on a phone', async () => {
  const { p, errors } = await open(390, 844); await p.click('nav a:has-text("Month")'); await p.waitForSelector('.week'); const n = +(await p.textContent('form .go .btn'))!.match(/\d+/)![0]; assert.equal(n, 16)
  await p.locator('.two textarea').nth(1).fill(Array.from({ length: n }, (_, i) => 'Idea number ' + (i + 1)).join('\n')); assert.equal(await wide(p), 0); await p.click('form .go > .btn'); await p.waitForSelector('.ev'); assert.equal(await p.locator('.ev').count(), n); assert.equal(s.get("select count(*) n from content_calendar")!.n, 0)
  await p.click('.ev >> nth=0'); await p.fill('dialog input >> nth=0', 'Changed idea'); await p.click('dialog button:has-text("Save")'); await p.waitForSelector('.ev:has-text("Changed idea")'); await p.click(`button:has-text("Make these ${n} pieces")`); await p.waitForSelector('h1:has-text("Your month")')
  assert.equal(s.get('select count(*) n from content_calendar')!.n, n); assert.ok(s.get("select id from content_calendar where topic='Changed idea'")); assert.equal(await wide(p), 0); assert.deepEqual(errors, [])
})
test('Studio: every page opens without an error and fits a phone', async () => {
  const { p, errors } = await open(360, 740)
  for (const h of ['Create', 'Month', 'Pieces', 'Needs you', 'More', 'Dashboard', 'Skills vault', 'Style studio', 'Content calendar', 'Production queue', 'Media library', 'Website studio', 'Campaigns', 'Sentinel', 'Publishing', 'Analytics', 'Integrations', 'Settings', 'Library', 'Autopilot', 'Series', 'Radar', 'Products']) { await p.evaluate((x: string) => { document.querySelector('main')!.replaceChildren(); location.hash = encodeURIComponent(x) }, h); await p.waitForSelector('main h1'); assert.notEqual(await p.textContent('main h1'), 'Something went wrong', h); assert.ok(await wide(p) <= 0, h); assert.doesNotMatch(await p.textContent('main') ?? '', /\[object/, h) }
  assert.deepEqual(errors, [])
})
test('Studio: an uploaded picture and a chosen style travel with the production', async () => {
  const { p, errors } = await open(1280, 900), png = await sharp({ create: { width: 900, height: 1100, channels: 3, background: '#884422' } }).png().toBuffer()
  await p.fill('.block textarea', 'A post about our new soap'); await p.click('.shapes label:has-text("Carousel")'); await p.locator('.drop input[type=file]').setInputFiles({ name: 'soap.png', mimeType: 'image/png', buffer: png }); await p.waitForSelector('.ti'); await p.fill('.ti input', 'on the last slide')
  await p.click('button:has-text("Choose a style")'); await p.click('dialog .sc:has-text("Same thing")'); await p.waitForSelector('.pick:has-text("ST33")'); await p.click('button:has-text("Create carousel")'); await p.waitForSelector('.pc')
  const i = JSON.parse(s.get("select input from production_jobs where type='produce' order by rowid desc")!.input); assert.equal(i.style, 'ST33'); assert.equal(i.images[0].use, 'show'); assert.equal(i.images[0].note, 'on the last slide'); assert.deepEqual(errors, [])
})
test('Studio: an idea is dragged to another day, and the emergency stop stops', async () => {
  const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); loadProgram(s, day(2)); const { p, errors } = await open(1360, 2000); await p.click('nav a:has-text("Autopilot")'); await p.waitForSelector('.ev[draggable]')
  const id = await p.locator('.ev[draggable]').first().getAttribute('data-id'), was = s.get('select publish_at from content_calendar where id=?', id)!.publish_at; await p.locator('.ev[draggable]').first().dragTo(p.locator('.day:not(.out)').nth(9)); await p.waitForSelector('#msg:has-text("Moved")'); assert.notEqual(s.get('select publish_at from content_calendar where id=?', id)!.publish_at, was)
  await p.click('button:has-text("Choose several")'); await p.waitForSelector('.many'); const two = [0, 1].map((i) => p.locator('.ev[draggable]').nth(i)), ids = await Promise.all(two.map((x) => x.getAttribute('data-id'))), at = () => ids.map((x) => Date.parse(s.get('select publish_at from content_calendar where id=?', x)!.publish_at)), old = at(); for (const x of two) await x.click(); await p.waitForSelector('.many:has-text("2 chosen")'); await p.fill('.many input', '3'); await p.click('.many button:has-text("Move")'); await p.waitForSelector('#msg:has-text("2 done")'); assert.deepEqual(at(), old.map((x) => x + 3 * 864e5)); await p.click('button:has-text("Done choosing")'); await p.waitForSelector('button:has-text("Choose several")')
  assert.doesNotMatch(await p.locator('main, #app').first().innerText(), /\[object/)
  await p.click('button:has-text("Emergency stop")'); await p.click('dialog button:has-text("Stop everything")'); await p.waitForSelector('h1:has-text("Everything is stopped")'); assert.match(s.get("select value from studio_settings where id='control'")!.value, /stopped/); assert.deepEqual(errors, [])
})
