// ChatGPT makes pictures, Claude inspects them. Both are simulated here, so tests use no allowance.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import type { Exec } from '../src/adapters.ts'
import { Store } from '../src/db.ts'
import { createCampaign } from '../src/director.ts'
import { AllowanceExhausted, seedProviders, verify } from '../src/governance.ts'
import { PHOTO_TRIES, makePicture } from '../src/photo.ts'
import { NeedsHuman } from '../src/queue.ts'
delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.CODEX_API_KEY
const BRIEF = { subject: 'a glass honey jar', composition: 'centred', camera: '85mm', lighting: 'one lamp from above', materials: 'wet glass', palette: 'amber and black', aspect: '4:5', negative: 'CGI' }
const setup = (scores: (number | 'limit')[], fix: any = { ...BRIEF, lighting: 'softer window light' }) => {
  const s = new Store(), d = mkdtempSync(join(tmpdir(), 'tri-pic-')); seedProviders(s); verify(s, 'claude-code', 't'); verify(s, 'codex-image', 't')
  const c = createCampaign(s, 'A product post about honey', { format: 'product' }).campaign, made: { prompt: string; args: string[] }[] = [], asked: any[] = []
  const run: Exec = async (cmd, args, o) => {
    if (cmd === 'codex') { made.push({ prompt: o.input!, args }); await sharp({ create: { width: 40, height: 50, channels: 3, background: { r: made.length * 40, g: 90, b: 20 } } }).png().toFile(join(o.cwd!, 'made.png')); return { code: 0, stdout: '', stderr: '' } }
    asked.push(JSON.parse(o.input!)); const n = scores[asked.length - 1]
    return { code: n === 'limit' ? 1 : 0, stderr: '', stdout: JSON.stringify(n === 'limit' ? { is_error: true, result: 'Claude usage limit reached' } : { is_error: false, structured_output: { score: n, findings: n! < 95 ? ['the glass looks like plastic'] : [], brief: fix } }) }
  }
  const go = (attempts = 1, more: any = {}) => makePicture(s, { campaign: c, key: 'jar', brief: BRIEF, width: 1080, height: 1350, ...more }, { attempts, outDir: d, mediaDir: join(d, 'media'), run })
  return { s, c, made, asked, go }
}
const live = (s: Store, c: string) => s.all('select * from asset_versions where campaign_id=? and invalidated=0', c)
test('Pictures: a good one is used after Claude has opened it, and only one is made', async () => {
  const x = setup([97]), a = await x.go(); assert.equal(x.made.length, 1); assert.equal(x.asked[0].picture, a.location); assert.ok(existsSync(a.location)); assert.equal(live(x.s, x.c)[0].quality_status, 'passed')
})
test('Pictures: a rejected one is remade once with the brief Claude rewrote, and is never used', async () => {
  const x = setup([70, 96]), a = await x.go(); assert.equal(x.made.length, 2); assert.match(x.made[1].prompt, /softer window light/); assert.doesNotMatch(x.made[0].prompt, /softer/)
  const l = live(x.s, x.c); assert.equal(l.length, 1); assert.equal(l[0].id, a.id); assert.equal(a.version, 2)
})
test('Pictures: two rejections stop and ask the owner, with the reasons and a corrected prompt', async () => {
  const x = setup([94, 80, 99]); await assert.rejects(x.go(), (e: any) => e instanceof NeedsHuman && /rejected 2 pictures/.test(e.message) && /plastic/.test(e.message) && /softer window light/.test(e.message)); assert.equal(x.made.length, PHOTO_TRIES); assert.equal(live(x.s, x.c).length, 0)
})
test('Pictures: a Claude limit during the check keeps the picture instead of spending ChatGPT again', async () => {
  const x = setup(['limit', 98]); await assert.rejects(x.go(), AllowanceExhausted); x.s.run("update subscription_entitlements set suspended=0 where provider='claude-code'")
  await x.go(2); assert.equal(x.made.length, 1); assert.equal(live(x.s, x.c).length, 1)
})
test('Pictures: an interruption between two pictures keeps the count and the corrected brief', async () => {
  const x = setup([60, 'limit', 50]); await assert.rejects(x.go(), AllowanceExhausted); assert.equal(x.made.length, 2); x.s.run("update subscription_entitlements set suspended=0 where provider='claude-code'")
  await assert.rejects(x.go(2), NeedsHuman); assert.equal(x.made.length, 2); assert.equal(x.asked[2].brief.lighting, 'softer window light')
})
test('Pictures: a correction that breaks the brand rules is not sent; the defects are avoided instead', async () => {
  const x = setup([60, 96], { ...BRIEF, subject: 'a jar with a logo' }); await x.go(); assert.doesNotMatch(x.made[1].prompt, /logo\b(?!s or watermarks)/); assert.match(x.made[1].prompt, /negative: .*plastic/)
})
test('Pictures: a derived picture is compared with its master', async () => {
  const x = setup([97, 98]), m = await x.go(); await x.go(1, { key: 'spoon', from: ['jar'] }); assert.deepEqual(x.asked[1].masters, [m.location]); assert.ok(x.made[1].args.includes(m.location))
})
