// A change request that leaves the picture as it was. Claude is simulated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const home = mkdtempSync(join(tmpdir(), 'tri-same-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH, TRI_PUBLIC_URL: 'https://studio.test', TRI_MEDIA_SECRET: 'm'.repeat(32) }); delete process.env.ANTHROPIC_API_KEY
const { Store, id, now } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts'), { askChange, pieces } = await import('../src/month.ts')
test('Change request: a piece that renders the same again still comes back for approval', { timeout: 120_000 }, async () => {
  const s = new Store(); seedProviders(s); verify(s, 'claude-code', 'test'); s.insert('platform_destinations', { id: id('dst'), platform: 'instagram', account_id: 'acc1', label: 'IG', verified_at: now() })
  const drain = async () => { const done: string[] = []; for (let j; done.length < 20 && (j = await runOne(s, handlers)); ) { done.push(`${j.type} ${j.status}`); if (j.status === 'queued') s.run('update production_jobs set run_after=0') } return done }
  enqueue(s, 'produce', { instruction: '3-slide carousel about agents', platforms: ['instagram'], publishAt: '2027-03-01 09:00' }); await drain(); assert.equal(pieces(s)[0].state, 'approve')
  // The stand-in always gives slide 3 the same words, so the second request changes nothing that can be seen.
  askChange(s, pieces(s)[0].id, 'Make slide 3 clearer'); await drain(); assert.equal(pieces(s)[0].state, 'approve')
  askChange(s, pieces(s)[0].id, 'Make slide 3 clearer, please'); const again = await drain(); assert.deepEqual(again, ['correct done', 'render done', 'review done', 'prepare done']); assert.equal(pieces(s)[0].state, 'approve')
})
