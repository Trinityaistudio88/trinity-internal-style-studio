// What must never happen between the owner's yes and a live post. GoHighLevel is simulated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { Store, id, now, type Row } from '../src/db.ts'
import { emergencyStop } from '../src/brain.ts'
import { createCampaign } from '../src/director.ts'
import { gateway } from '../src/gateway.ts'
import { seedProviders } from '../src/governance.ts'
import { approve, batchHash, runApproved, verifyPublished, type Pub } from '../src/publishing.ts'
import { saveReview } from '../src/sentinel.ts'
const store = () => { const s = new Store(); seedProviders(s); return s }, future = new Date(Date.now() + 5 * 864e5).toISOString()
const pub = (sum: string, o: Partial<Pub> = {}): Pub => ({ platform: 'instagram', accountId: 'acc1', contentType: 'static', caption: 'Hello ' + sum, publishAt: future, media: [{ url: 'https://x.test/a.png', type: 'image/png', checksum: sum, width: 1080, height: 1350 }], ...o })
// A reviewed piece whose batch was prepared and is waiting for the owner.
const piece = (s: Store, sum: string, pubs: Pub[] = [pub(sum)]) => {
  const c = createCampaign(s, 'a static post about ' + sum).campaign
  s.insert('asset_versions', { id: id('ast'), asset_key: `${c}/static/1`, version: 1, campaign_id: c, kind: 'slide', provider: 'renderer', width: 1080, height: 1350, quality_status: 'passed', approval_status: 'pending', usage_rights: 'own', checksum: sum, location: '/none', usage_count: 0, invalidated: false, created_at: now() })
  saveReview(s, sum, 'deterministic', 'm', [{ unit: 'whole', score: 100, findings: [] }]); saveReview(s, sum, 'creative', 'claude-code/opus', [{ unit: 'whole', score: 99, findings: [] }])
  const p = JSON.parse(s.get('select plan from production_plans where campaign_id=?', c)!.plan); s.run('update production_plans set plan=? where campaign_id=?', { ...p, makers: ['claude-code/sonnet'] }, c)
  job(s, c, 'prepare', { publications: pubs, batch: batchHash(pubs), missing: [] }); return { c, pubs }
}
const job = (s: Store, c: string, type: string, output: Row) => s.insert('production_jobs', { id: id('job'), campaign_id: c, type, input: {}, output, status: 'done', attempts: 1, max_attempts: 3, idempotency_key: id('key'), run_after: 0, created_at: now(), updated_at: now() })
const ghl = (after?: () => void) => { const sent: Row[] = []; return { sent, accounts: async () => [{ id: 'acc1', platform: 'instagram', name: 'IG' }, { id: 'acc2', platform: 'facebook', name: 'FB' }], create: async (b: Row) => { sent.push(b); after?.(); return { id: 'post' + sent.length } }, get: async (): Promise<Row> => ({ status: 'scheduled' }) } }

test('Emergency stop: pressed during a run, it stops the next piece and the next platform', async () => {
  const s = store(), a = piece(s, 'a', [pub('a'), pub('a', { platform: 'facebook', accountId: 'acc2' })]), b = piece(s, 'b'); approve(s, a.pubs, 'owner'); approve(s, b.pubs, 'owner')
  const g = ghl(() => { emergencyStop(s) }); await runApproved(s, g); assert.equal(g.sent.length, 1)
  // Nothing is lost: when the owner starts posting again, the rest goes out once.
  s.run("update studio_settings set value='{}' where id='control'"); const h = ghl(); await runApproved(s, h); assert.equal(h.sent.length, 2)
  assert.equal(s.get("select count(*) n from system_events where kind='publish_retry'")!.n, 0)
})
test('Approval: a version the owner has since asked to change cannot be sent by its old approval', async () => {
  const s = store(), a = piece(s, 'a'), SV = 's'.repeat(32), OW = 'o'.repeat(32), sent: Row[] = []; approve(s, a.pubs, 'owner'); job(s, a.c, 'correct', {})
  const http = (async (_u: string, o: RequestInit) => { if (o.method === 'POST') sent.push(JSON.parse(String(o.body))); return new Response(JSON.stringify(o.method === 'POST' ? { results: { post: { _id: 'p1' } } } : { results: { accounts: [{ id: 'acc1', platform: 'instagram', name: 'IG' }] } })) }) as typeof fetch
  const g = gateway(s, { service: SV, owner: OW, web: join(import.meta.dirname, '../web'), ghl: ['t', 'loc', http] }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r()))
  try {
    const post = (b: Row) => fetch(`http://127.0.0.1:${(g.address() as { port: number }).port}/api/publications/schedule`, { method: 'POST', headers: { authorization: 'Bearer ' + OW }, body: JSON.stringify(b) }).then((r) => r.status)
    assert.equal(await post({ campaign: a.c, publications: a.pubs }), 409); assert.equal(sent.length, 0)
    const ok = piece(s, 'b'); approve(s, ok.pubs, 'owner'); assert.equal(await post({ campaign: a.c, publications: ok.pubs }), 409) // another piece's batch
    assert.equal(await post({ campaign: ok.c, publications: ok.pubs }), 200); assert.equal(sent.length, 1)
  } finally { g.close() }
})
test('Verification: one post GoHighLevel cannot find does not hide the others', async () => {
  const s = store(), a = piece(s, 'a'), b = piece(s, 'b'); approve(s, a.pubs, 'owner'); approve(s, b.pubs, 'owner'); await runApproved(s, ghl())
  const g = { ...ghl(), get: async (p: string): Promise<Row> => { if (p === 'post1') throw new Error('GoHighLevel answered 404'); return { status: 'published', publishedAt: 'x' } } }
  await assert.rejects(verifyPublished(s, { ...ghl(), get: async () => { throw new Error('GoHighLevel answered 503') } }), /503/); assert.equal(s.get("select count(*) n from system_events where kind='publish_alert'")!.n, 0)
  const out = await verifyPublished(s, g); assert.deepEqual(out.map((x) => x.status), ['PUBLISHED', 'SCHEDULED']); assert.match(out[1].error, /404/)
  assert.deepEqual(s.all('select status from publication_jobs order by rowid').map((r) => r.status), ['SCHEDULED', 'PUBLISHED']); assert.equal(s.get("select count(*) n from system_events where kind='publish_alert'")!.n, 1)
})


test('Approval: a rejected digest never creates approval or permits a subsequent send', async () => {
  const s = store(), a = piece(s, 'candidate'), SV = 's'.repeat(32), OW = 'o'.repeat(32)
  const g = gateway(s, { service: SV, owner: OW, web: join(import.meta.dirname, '../web') }); await new Promise<void>((resolve) => g.listen(0, '127.0.0.1', () => resolve()))
  const post = (body: Row) => fetch(`http://127.0.0.1:${(g.address() as { port: number }).port}/api/approvals`, { method: 'POST', headers: { authorization: 'Bearer ' + OW, 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.status)
  try {
    const modified = a.pubs.map(p => ({ ...p, caption: 'changed' }))
    assert.equal(await post({ batch: batchHash(a.pubs), publications: modified }), 409)
    assert.equal(await post({ batch: 'wrong', publications: a.pubs }), 409)
    assert.equal(s.get('select count(*) n from owner_approvals')!.n, 0)
    const h = ghl(); await runApproved(s, h); assert.equal(h.sent.length, 0)
    assert.equal(await post({ batch: batchHash(a.pubs), publications: a.pubs }), 200)
    assert.equal(s.get('select count(*) n from owner_approvals')!.n, 1)
  } finally { g.close() }
})
