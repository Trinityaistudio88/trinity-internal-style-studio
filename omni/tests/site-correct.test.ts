// A website below the gate is corrected by itself, at most twice, and works without any paid shot.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const home = mkdtempSync(join(tmpdir(), 'tri-site-fix-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH }); for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CODEX_API_KEY']) delete process.env[k]
const { Store } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts'), { pieces } = await import('../src/month.ts')
test('Cinematic website: a weak one is corrected twice and then left for the owner', { timeout: 300_000 }, async () => {
  const s = new Store(join(home, 't.db')); seedProviders(s); verify(s, 'claude-code', 'test'); verify(s, 'codex-image', 'test'); enqueue(s, 'produce', { instruction: 'Website for a bakery, low-score', format: 'website3d' }); const done: string[] = []
  for (let j; (j = await runOne(s, handlers)); ) { done.push(j.type); assert.equal(j.status, 'done', `${j.type}: ${j.error}`) }
  assert.equal(done.filter((x) => x === 'sitefix').length, 2); assert.equal(done.filter((x) => x === 'image').length, 4); assert.equal(done.filter((x) => x === 'review').length, 3)
  assert.equal(s.get('select count(*) n from paid_calls')!.n, 0); const p = pieces(s)[0]; assert.equal(p.state, 'below_gate'); assert.equal(p.lowest, 80); assert.ok(s.get("select id from system_events where kind='quality_blocked'"))
})
