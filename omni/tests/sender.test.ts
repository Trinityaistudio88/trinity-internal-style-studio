// The timer that sends approved posts. GoHighLevel is simulated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Store, id, now, type Row } from '../src/db.ts'
import { emergencyStop } from '../src/brain.ts'
import { createCampaign } from '../src/director.ts'
import { seedProviders } from '../src/governance.ts'
import { pieces } from '../src/month.ts'
import { approve, batchHash, type Pub } from '../src/publishing.ts'
import { saveReview } from '../src/sentinel.ts'
import { CHECK, recoverSends, sender } from '../src/sender.ts'
const store = () => { const s = new Store(); seedProviders(s); return s }, future = new Date(Date.now() + 5 * 864e5).toISOString()
const pub = (sum: string, o: Partial<Pub> = {}): Pub => ({ platform: 'instagram', accountId: 'acc1', contentType: 'static', caption: 'Hello ' + sum, publishAt: future, media: [{ url: 'https://x.test/a.png', type: 'image/png', checksum: sum, width: 1080, height: 1350 }], ...o })
const piece = (s: Store, sum: string, pubs: Pub[] = [pub(sum)]) => {
  const c = createCampaign(s, 'a static post about ' + sum).campaign
  s.insert('asset_versions', { id: id('ast'), asset_key: `${c}/static/1`, version: 1, campaign_id: c, kind: 'slide', provider: 'renderer', width: 1080, height: 1350, quality_status: 'passed', approval_status: 'pending', usage_rights: 'own', checksum: sum, location: '/none', usage_count: 0, invalidated: false, created_at: now() })
  saveReview(s, sum, 'deterministic', 'm', [{ unit: 'whole', score: 100, findings: [] }]); saveReview(s, sum, 'creative', 'claude-code/opus', [{ unit: 'whole', score: 99, findings: [] }])
  const p = JSON.parse(s.get('select plan from production_plans where campaign_id=?', c)!.plan); s.run('update production_plans set plan=? where campaign_id=?', { ...p, makers: ['claude-code/sonnet'] }, c)
  s.insert('production_jobs', { id: id('job'), campaign_id: c, type: 'prepare', input: {}, output: { publications: pubs, batch: batchHash(pubs), missing: [] }, status: 'done', attempts: 1, max_attempts: 3, idempotency_key: id('key'), run_after: 0, created_at: now(), updated_at: now() }); return { c, pubs }
}
const ghl = (o: Row = {}) => { const sent: Row[] = []; return { sent, accounts: async () => [{ id: 'acc1', platform: 'instagram', name: 'IG' }], create: async (b: Row) => { sent.push(b); return { id: 'post' + sent.length } }, get: async (): Promise<Row> => ({ status: 'scheduled' }), ...o } }
const count = (s: Store, kind: string) => s.get('select count(*) n from system_events where kind=?', kind)!.n
const older = (s: Store) => s.run("update system_events set created_at=? where kind='publish_retry'", new Date(Date.now() - 36e5).toISOString())

test('Only an approved piece is sent, and only once', async () => {
  const s = store(), a = piece(s, 'a'); piece(s, 'b'); const g = ghl(), send = sender(s, g)
  await send(); assert.equal(g.sent.length, 0)
  approve(s, a.pubs, 'owner'); await send(); await send(); await sender(s, g)(); assert.equal(g.sent.length, 1); assert.match(g.sent[0].summary, /Hello a/)
})
test('Two rounds never overlap, and a slow answer is not sent twice', async () => {
  const s = store(), a = piece(s, 'a'); approve(s, a.pubs, 'owner'); const g = ghl(); let free = () => {}; const gate = new Promise<void>((r) => { free = r })
  const slow = { ...g, create: async (b: Row) => { g.sent.push(b); await gate; return { id: 'p' } } }, send = sender(s, slow), first = send(); await new Promise((r) => setTimeout(r, 20))
  assert.equal(await send(), null); await sender(s, slow)(); free(); await first; assert.equal(g.sent.length, 1)
})
test('GoHighLevel away for hours: no try is used up, one alert, and it goes out when it is back', async () => {
  const s = store(), a = piece(s, 'a'); approve(s, a.pubs, 'owner'); const down = sender(s, ghl({ accounts: async () => { throw new Error('GoHighLevel answered 503') } }))
  for (let i = 0; i < 20; i++) await down()
  assert.equal(count(s, 'publish_retry'), 0); assert.equal(count(s, 'publish_alert'), 1)
  const g = ghl(); await sender(s, g)(); assert.equal(g.sent.length, 1)
})
test('A refused piece is tried three times with a pause, then shown to the owner with the reason', async () => {
  const s = store(), a = piece(s, 'a', [pub('a', { accountId: 'gone' })]); approve(s, a.pubs, 'owner'); const g = ghl(), send = sender(s, g)
  await send(); await send(); assert.equal(count(s, 'publish_retry'), 1); assert.equal(pieces(s, a.c)[0].state, 'approved')
  for (let i = 0; i < 5; i++) { older(s); await send() }
  assert.equal(count(s, 'publish_retry'), 3); assert.equal(g.sent.length, 0); const p = pieces(s, a.c)[0]; assert.equal(p.state, 'send_problem'); assert.match(p.error, /not connected/)
})
test('The emergency stop also stops the timer', async () => {
  const s = store(), a = piece(s, 'a'); approve(s, a.pubs, 'owner'); emergencyStop(s); const g = ghl(); await sender(s, g)(); assert.equal(g.sent.length, 0)
})
test('A restart in the middle of a send is shown and never sent again', async () => {
  const s = store(), a = piece(s, 'a'); approve(s, a.pubs, 'owner'); void sender(s, ghl({ create: () => new Promise(() => {}) }))(); await new Promise((r) => setTimeout(r, 20))
  assert.equal(recoverSends(s), 1); const g = ghl(); await sender(s, g)(); assert.equal(g.sent.length, 0); assert.equal(pieces(s, a.c)[0].state, 'send_problem')
})
test('What went live is read after its time, not at every round', async () => {
  const s = store(), a = piece(s, 'a'), b = piece(s, 'b'); approve(s, a.pubs, 'owner'); approve(s, b.pubs, 'owner'); let asked = 0
  const send = sender(s, ghl({ get: async () => { asked++; return { status: 'published', publishedAt: 'x' } } })), t = Date.now(); await send(t); assert.equal(asked, 0)
  s.run('update publication_jobs set publish_at=? where campaign_id=?', new Date(t - 6e4).toISOString(), a.c); await send(t + 1000); assert.equal(asked, 0)
  await send(t + CHECK); assert.equal(asked, 1); assert.equal(s.get("select count(*) n from publication_jobs where status='PUBLISHED'")!.n, 1)
})
