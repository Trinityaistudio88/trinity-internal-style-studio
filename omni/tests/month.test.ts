// One month of content, from pasted prompts to a piece waiting for approval. Claude is simulated.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const home = mkdtempSync(join(tmpdir(), 'tri-month-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH, TRI_PUBLIC_URL: 'https://studio.test', TRI_MEDIA_SECRET: 'm'.repeat(32) }); delete process.env.ANTHROPIC_API_KEY
const { Store, id, now } = await import('../src/db.ts'), { seedProviders, suspend, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne, wake } = await import('../src/queue.ts'), { importCalendar } = await import('../src/calendar.ts'), { askChange, pieces, planMonth, slots } = await import('../src/month.ts'), { approve, runApproved } = await import('../src/publishing.ts'), { interpret } = await import('../src/director.ts')
const fresh = () => { const s = new Store(); seedProviders(s); verify(s, 'claude-code', 'test'); s.insert('platform_destinations', { id: id('dst'), platform: 'instagram', account_id: 'acc1', label: 'IG', verified_at: now() }); return s }
const drain = async (s: any, max = 200) => { const done: any[] = []; for (let j; done.length < max && (j = await runOne(s, handlers)); ) { done.push(j); if (j.status === 'queued') s.run('update production_jobs set run_after=0') } return done }
test('Month: days follow the weekly rhythm in order, and too many ideas are refused', () => {
  const x = slots('2027-01-04', 4, { 1: 'reel', 3: 'carousel', 5: 'static' }, '18:00', [{ text: 'First idea' }, { text: '# Long prompt\nwith details', format: 'reel' }])
  assert.equal(x.length, 12); assert.deepEqual(x.slice(0, 3).map((v) => [v.date, v.format, v.topic]), [['2027-01-04', 'reel', 'First idea'], ['2027-01-06', 'reel', 'Long prompt'], ['2027-01-08', 'static', '']]); assert.match(x[1].prompt!, /with details/)
  assert.throws(() => slots('2027-01-04', 1, { 1: 'reel' }, '18:00', [{ text: 'a' }, { text: 'b' }]), /2 ideas for 1/); assert.throws(() => slots('2027-01-04', 4, {}, '18:00'), /at least one day/)
})
test('Month: Claude fills only the empty days, and nothing is made until the plan is accepted', async () => {
  const s = fresh(), a = planMonth(s, { start: '2027-01-04', weeks: 4, rhythm: { 1: 'static', 4: 'static' }, time: '18:00', theme: 'AI for small shops', fill: true, ideas: [{ text: 'My own idea' }] }); assert.equal(a.open, 7)
  const [j] = await drain(s), out = JSON.parse(j.output).slots; assert.equal(out[0].topic, 'My own idea'); assert.ok(out.every((v: any) => v.topic)); assert.equal(out[1].by, 'claude'); assert.equal(s.get('select count(*) n from campaigns')!.n, 0)
  assert.throws(() => planMonth(s, { start: '2027-01-04', weeks: 4, rhythm: { 1: 'reel' }, time: '18:00', fill: true }), /what the month is about/)
})
test('Month: pieces are finished one at a time in date order, keep their date and wait for approval', async () => {
  const s = fresh(); importCalendar(s, 'studio', [{ Date: '2027-01-04', Time: '18:00', Topic: 'One', Format: 'Static post', Platforms: 'instagram', Prompt: 'Full pasted prompt', CTA: 'Save this' }, { Date: '2027-01-06', Time: '18:00', Topic: 'Two', Format: 'Static post', Platforms: 'instagram' }])
  enqueue(s, 'produce', { instruction: 'static post: urgent', platforms: ['instagram'] }); const all = await drain(s); assert.match(s.get('select name from campaigns order by rowid')!.name, /urgent/); const types = all.slice(4).map((j) => j.type + (j.status === 'done' ? '' : ' ' + j.error)); assert.deepEqual(types, ['produce', 'direct', 'render', 'review', 'prepare', 'produce', 'direct', 'render', 'review', 'prepare'])
  const p = pieces(s).filter((x) => x.publishAt); assert.deepEqual(p.map((x) => [x.title, x.state, x.publishAt]), [['One', 'approve', '2027-01-04T23:00:00.000Z'], ['Two', 'approve', '2027-01-06T23:00:00.000Z']])
  assert.match(s.get("select instruction from creative_briefs where instruction like 'One%'")!.instruction, /Full pasted prompt\nCall to action: Save this/)
  // A change sends the piece back through every check, and an approval of the old version is not used.
  const old = pieces(s, p[0].id)[0].batch!; askChange(s, p[0].id, 'Make the title shorter'); assert.throws(() => askChange(s, p[0].id, 'x'), /still being made/); approve(s, old.publications as any, 'owner')
  const sent: any[] = [], g = { accounts: async () => [{ id: 'acc1', platform: 'instagram', name: 'IG' }], create: async (b: any) => { sent.push(b); return { id: 'p1' } }, get: async () => ({}) }; await runApproved(s, g); assert.equal(sent.length, 0)
})
test('Month: work stopped by a plan limit continues by itself, never sooner than an hour', async () => {
  const s = fresh(); enqueue(s, 'produce', { instruction: 'static post: usage-limit' }); const d = await drain(s); assert.equal(d.at(-1).status, 'paused'); assert.equal(pieces(s)[0].state, 'paused')
  assert.equal(wake(s), 0); assert.equal(wake(s, Date.now() + 3_700_000), 1); assert.equal(s.get("select status from production_jobs where type='direct'")!.status, 'queued')
  suspend(s, 'claude-code', 'turned off by the owner'); assert.equal(wake(s, Date.now() + 9e6), 0); assert.equal(s.get("select suspended n from subscription_entitlements where provider='openai-api'")!.n, 1)
})
test('Prompts: a long pasted prompt keeps the full length of the video and gets a readable name', () => {
  assert.equal(interpret('30-second reel. Hook 0-3s, proof 3-8s', { format: 'reel' }).seconds, 30); assert.equal(interpret('anything', { format: 'reel', seconds: 15 }).seconds, 15)
})
