// The model that scores a piece must never be one that wrote it. Claude is simulated; who is asked, and what it may see, is real.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const home = mkdtempSync(join(tmpdir(), 'tri-indep-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH }); delete process.env.ANTHROPIC_API_KEY
const { Store, id, now } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts'), { MODES, agent, modelFor } = await import('../src/policy.ts'), { certify, makersOf, saveReview } = await import('../src/sentinel.ts'), { createCampaign } = await import('../src/director.ts')
type Mode = keyof typeof MODES
const fresh = () => { const s = new Store(); seedProviders(s); verify(s, 'claude-code', 'test'); return s }
const asset = (s: InstanceType<typeof Store>, sum: string, makers: string[]) => {
  const c = createCampaign(s, 'a static post').campaign, p = JSON.parse(s.get('select plan from production_plans where campaign_id=?', c)!.plan); s.run('update production_plans set plan=? where campaign_id=?', { ...p, makers }, c)
  s.insert('asset_versions', { id: id('ast'), asset_key: `${c}/static/1`, version: 1, campaign_id: c, kind: 'slide', provider: 'renderer', quality_status: 'unreviewed', approval_status: 'pending', usage_rights: 'own', checksum: sum, location: '/none', usage_count: 0, invalidated: false, created_at: now() })
  saveReview(s, sum, 'deterministic', 'm', [{ unit: 'whole', score: 100, findings: [] }]); return c
}
const score = (s: InstanceType<typeof Store>, sum: string, by: string) => saveReview(s, sum, 'creative', by, [{ unit: 'whole', score: 100, findings: [] }])

test('Independent review: in every mode the reviewer is a named model that neither directs nor corrects', () => {
  for (const m of Object.keys(MODES) as Mode[]) { const r = modelFor('review', m); assert.ok(r, m); for (const t of ['direct', 'correct'] as const) { assert.ok(modelFor(t, m), `${m} ${t}`); assert.notEqual(modelFor(t, m), r, `${m} ${t}`) } }
})
test('Independent review: a perfect score from a maker, or from nobody known, does not pass', () => {
  const s = fresh(), A = agent('sonnet'), B = agent('haiku'), C = agent('opus')
  asset(s, 'own', [A]); score(s, 'own', A); assert.equal(certify(s, ['own']).publish, false); assert.match(certify(s, ['own']).problems.join(), /cannot review/)
  asset(s, 'fixer', [A, B]); score(s, 'fixer', B); assert.equal(certify(s, ['fixer']).publish, false)
  asset(s, 'other', [A, B]); score(s, 'other', C); assert.deepEqual([certify(s, ['other']).publish, certify(s, ['other']).problems], [true, []])
  asset(s, 'nameless', [A]); score(s, 'nameless', 'sentinel'); assert.equal(certify(s, ['nameless']).publish, false)
  asset(s, 'unknown', []); score(s, 'unknown', C); assert.match(certify(s, ['unknown']).problems.join(), /who made this is not recorded/)
  score(s, 'stranger', C); saveReview(s, 'stranger', 'deterministic', 'm', [{ unit: 'whole', score: 100, findings: [] }]); assert.equal(certify(s, ['stranger']).publish, false)
})
test('Independent review: everyone who worked on a piece is recorded, and the reviewer sees the files but not the plan or earlier scores', { timeout: 120_000 }, async () => {
  const s = fresh(), done: string[] = []; enqueue(s, 'produce', { instruction: '3-slide carousel about agents', platforms: ['instagram'] })
  for (let j; done.length < 12 && (j = await runOne(s, handlers)); ) done.push(`${j.type} ${j.status} ${j.error ?? ''}`.trim())
  const c = s.get('select id from campaigns')!.id; assert.deepEqual(makersOf(s, c), [agent('sonnet')]); assert.ok(s.all("select reviewer from quality_reviews where stage='creative'").every((r) => r.reviewer === agent('opus')))
  enqueue(s, 'correct', { campaign: c, round: 1, note: 'Clearer' }, { campaign: c }); await runOne(s, handlers); assert.deepEqual(makersOf(s, c).sort(), [agent('haiku'), agent('sonnet')])
  const asked = readFileSync(join(home, 'claude-args.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { who: string; args: string[]; input: string }).filter((x) => x.who === 'SENTINEL'); assert.equal(asked.length, 3, done.join(' | '))
  for (const a of asked) {
    assert.equal(a.args[a.args.indexOf('--model') + 1], 'opus'); const dirs = a.args.slice(a.args.indexOf('--add-dir') + 1); assert.ok(dirs.length); assert.ok(!dirs.includes(home), 'the folder with the database is not opened'); assert.ok(!a.args[a.args.indexOf('--allowedTools') + 1].split(',').includes('Read'), 'reading is limited to the listed folders')
    assert.ok(!/concept|script|makers|score/i.test(Object.keys(JSON.parse(a.input)).join()))
  }
})
