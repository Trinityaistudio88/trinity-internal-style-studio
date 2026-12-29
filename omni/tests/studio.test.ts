// The real page against the real gateway, in a real browser, on a phone and a computer.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { Store, id, now } from '../src/db.ts'
import { seedProviders } from '../src/governance.ts'
import { gateway } from '../src/gateway.ts'
const s = new Store(); seedProviders(s); const OW = 'o'.repeat(32), g = gateway(s, { service: 's'.repeat(32), owner: OW, web: join(import.meta.dirname, '../web') }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r()))
const url = `http://127.0.0.1:${(g.address() as any).port}/`, b = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' }); after(async () => { await b.close(); g.close() })
const open = async (width: number, height: number) => { const c = await b.newContext({ viewport: { width, height } }), p = await c.newPage(), errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); await p.fill('input', OW); await p.click('button'); await p.waitForSelector('.block textarea'); return { p, errors } }
const wide = (p: any) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
test('Studio: two pasted prompts and a format become two productions', async () => {
  const { p, errors } = await open(1280, 900); await p.fill('.block textarea', 'First prompt\n\nwith --- dashes\n---\nand details'); await p.click('text=Add another prompt'); await p.locator('.block textarea').nth(1).fill('Second prompt'); await p.locator('.block select').nth(1).selectOption('carousel')
  await p.click('.shapes label:has-text("Reel")'); await p.click('button:has-text("Create 2 pieces")'); await p.waitForSelector('.pc'); assert.equal(await p.locator('.pc').count(), 2)
  const j = s.all("select input from production_jobs where type='produce' order by rowid").map((r) => JSON.parse(r.input)); assert.deepEqual(j.map((x) => [x.format, x.seconds ?? null, x.slides ?? null]), [['reel', 30, null], ['carousel', null, 7]]); assert.match(j[0].instruction, /and details/); assert.deepEqual(errors, [])
})
test('Studio: a month is planned, changed and started, on a phone', async () => {
  const { p, errors } = await open(390, 844); await p.click('nav a:has-text("Month")'); await p.waitForSelector('.week'); const n = +(await p.textContent('form .btn'))!.match(/\d+/)![0]; assert.equal(n, 16)
  await p.locator('.two textarea').nth(1).fill(Array.from({ length: n }, (_, i) => 'Idea number ' + (i + 1)).join('\n')); assert.equal(await wide(p), 0); await p.click('form .btn'); await p.waitForSelector('.ev'); assert.equal(await p.locator('.ev').count(), n); assert.equal(s.get("select count(*) n from content_calendar")!.n, 0)
  await p.click('.ev >> nth=0'); await p.fill('dialog input >> nth=0', 'Changed idea'); await p.click('dialog button:has-text("Save")'); await p.waitForSelector('.ev:has-text("Changed idea")'); await p.click(`button:has-text("Make these ${n} pieces")`); await p.waitForSelector('h1:has-text("Your month")')
  assert.equal(s.get('select count(*) n from content_calendar')!.n, n); assert.ok(s.get("select id from content_calendar where topic='Changed idea'")); assert.equal(await wide(p), 0); assert.deepEqual(errors, [])
})
test('Studio: every page opens without an error and fits a phone', async () => {
  const { p, errors } = await open(360, 740)
  for (const h of ['Create', 'Month', 'Pieces', 'Needs you', 'More', 'Dashboard', 'Skills vault', 'Style studio', 'Content calendar', 'Production queue', 'Media library', 'Website studio', 'Campaigns', 'Sentinel', 'Publishing', 'Analytics', 'Integrations', 'Settings']) { await p.evaluate((x: string) => { document.querySelector('main')!.replaceChildren(); location.hash = encodeURIComponent(x) }, h); await p.waitForSelector('main h1'); assert.notEqual(await p.textContent('main h1'), 'Something went wrong', h); assert.ok(await wide(p) <= 0, h) }
  assert.deepEqual(errors, [])
})
