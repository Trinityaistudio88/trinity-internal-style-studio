// A set passes only when every second, screen width and slide has its own score. Claude is simulated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
const home = mkdtempSync(join(tmpdir(), 'tri-units-')); mkdirSync(join(home, 'bin')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(home, 'bin') + ':' + process.env.PATH }); delete process.env.ANTHROPIC_API_KEY
const { Store, id, now } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts'), { certify, saveReview, unitsFor } = await import('../src/sentinel.ts'), { createCampaign } = await import('../src/director.ts')
const answer = (units: unknown) => { writeFileSync(join(home, 'bin', 'claude'), `#!/usr/bin/env node\nrequire('fs').readFileSync(0);process.stdout.write(${JSON.stringify(JSON.stringify({ is_error: false, usage: {}, structured_output: { units } }))})`); chmodSync(join(home, 'bin', 'claude'), 0o755) }
const fresh = () => { const s = new Store(); seedProviders(s); verify(s, 'claude-code', 'test'); return s }
const asset = (s: InstanceType<typeof Store>, kind: string, sum: string, instruction: string, creative = {}, location = '/none') => {
  const c = createCampaign(s, instruction).campaign, p = JSON.parse(s.get('select plan from production_plans where campaign_id=?', c)!.plan); s.run('update production_plans set plan=? where campaign_id=?', { ...p, creative, makers: ['claude-code/sonnet'] }, c)
  const a = id('ast'); s.insert('asset_versions', { id: a, asset_key: `${c}/x/1`, version: 1, campaign_id: c, kind, provider: 'renderer', width: 1080, height: 1350, quality_status: 'unreviewed', approval_status: 'pending', usage_rights: 'own', checksum: sum, location, usage_count: 0, invalidated: false, created_at: now() }); return { c, a }
}
const all = (names: string[], score = 99) => names.map((unit) => ({ unit, score, findings: [] })), BY = 'claude-code/opus'

test('Coverage: a reel is scored second by second, a website at each width, a slide and a cover whole', () => {
  const s = fresh(), reel = { scenes: [{ start: 0, end: 5.5 }, { start: 5.5, end: 11.5 }] }
  asset(s, 'video', 'v', '12 second reel', reel); assert.deepEqual(unitsFor(s, 'v'), Array.from({ length: 12 }, (_, i) => `second ${i + 1}`))
  asset(s, 'site', 'w', 'landing page'); assert.deepEqual(unitsFor(s, 'w'), ['390px', '820px', '1440px'])
  for (const k of ['slide', 'cover']) { asset(s, k, k, 'a static post'); assert.deepEqual(unitsFor(s, k), ['whole']) }
})
test('Coverage: one score for a whole reel, or a missing second, does not pass the gate', () => {
  const s = fresh(); asset(s, 'video', 'v', '12 second reel', { scenes: [{ start: 0, end: 12 }] }); saveReview(s, 'v', 'deterministic', 'm', all(['unit 1'], 100))
  const names = unitsFor(s, 'v'); assert.throws(() => saveReview(s, 'v', 'creative', BY, all(['whole reel'])), /second 1/); assert.throws(() => saveReview(s, 'v', 'creative', BY, all(names.filter((n) => n !== 'second 7'))), /not scored: second 7/)
  // The gate checks for itself, so a gap that reached the records some other way is caught too.
  saveReview(s, 'v', 'creative', BY, all(names)); assert.equal(certify(s, ['v']).publish, true); s.run("delete from quality_reviews where unit='second 7'"); const c = certify(s, ['v']); assert.equal(c.publish, false); assert.match(c.problems.join(), /second 7/)
})
test('Coverage: two answers for one unit are refused instead of the last one winning', () => {
  const s = fresh(); asset(s, 'slide', 'a', 'a static post')
  assert.throws(() => saveReview(s, 'a', 'creative', BY, [{ unit: 'whole', score: 60, findings: ['Illegible'] }, { unit: 'whole', score: 99, findings: [] }]), /more than once/); assert.equal(s.get('select count(*) n from quality_reviews')!.n, 0)
  assert.throws(() => saveReview(s, 'a', 'creative', BY, all(['whole', 'made up'])), /unknown/)
})
test('Coverage: an incomplete answer is asked again and never stored', async () => {
  const s = fresh(), f = join(home, 'one.png'); await sharp(Buffer.from('<svg width="1080" height="1350"><rect width="100%" height="100%" fill="#000"/><circle cx="540" cy="400" r="200" fill="#F4F3EF"/></svg>')).png().toFile(f)
  const { c, a } = asset(s, 'slide', 'f', 'a static post', {}, f); enqueue(s, 'review', { campaign: c, assets: [a] }, { campaign: c }); answer(all(['slide one'])); const j = await runOne(s, handlers); assert.equal(j!.status, 'queued'); assert.match(j!.error, /not scored: whole/); assert.equal(s.get("select count(*) n from quality_reviews where stage='creative'")!.n, 0)
  s.run('update production_jobs set run_after=0'); answer(all(['whole'])); const k = await runOne(s, handlers); assert.equal(k!.status, 'done', k!.error); assert.equal(JSON.parse(k!.output).lowest, 99)
})
