import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/db.ts'
import { seedProviders } from '../src/governance.ts'
import { saveReview } from '../src/sentinel.ts'
import { mirror } from '../src/supabase.ts'
const T = { url: 'https://abc.supabase.co', key: 'k', owner: '00000000-0000-0000-0000-000000000001' }
test('records are copied once, with real types, parents first, and retried after a failure', async () => {
  const s = new Store(); seedProviders(s); saveReview(s, 'c'.repeat(64), 'creative', 'sentinel', [{ unit: 'whole', score: 80, findings: ['x'] }])
  const calls: any[] = []; let down = true
  const http = (async (u: string, o: any) => { if (down) return new Response('away', { status: 503 }); calls.push({ t: u.match(/v1\/(\w+)/)![1], rows: JSON.parse(o.body), h: o.headers }); return new Response(null, { status: 201 }) }) as unknown as typeof fetch
  const seen = new Map<string, string>()
  await assert.rejects(mirror(s, T, seen, http), /503/); down = false
  await mirror(s, T, seen, http)
  const ent = calls.find((c) => c.t === 'subscription_entitlements'); assert.equal(typeof ent.rows[0].billable, 'boolean'); assert.equal(ent.rows[0].owner_id, T.owner); assert.equal(ent.h['content-profile'], 'trinity_omni')
  const rev = calls.find((c) => c.t === 'quality_reviews').rows[0]; assert.deepEqual(rev.findings, ['x'])
  calls.length = 0; assert.deepEqual(await mirror(s, T, seen, http), {}); assert.equal(calls.length, 0)
  saveReview(s, 'c'.repeat(64), 'creative', 'sentinel', [{ unit: 'whole', score: 91, findings: [] }])
  assert.deepEqual(await mirror(s, T, seen, http), { quality_reviews: 1 }); assert.equal(calls[0].rows[0].id, rev.id)
  await assert.rejects(mirror(s, { ...T, url: 'http://evil.test' }, seen, http), /supabase/)
})
