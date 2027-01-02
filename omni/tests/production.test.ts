// Whole productions with the real renderer and real checks. Only Claude and GoHighLevel are simulated, so scores here say nothing about real quality.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const home = mkdtempSync(join(tmpdir(), 'tri-weak3-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH, TRI_PUBLIC_URL: 'https://studio.test', TRI_MEDIA_SECRET: 'm'.repeat(32) }); delete process.env.ANTHROPIC_API_KEY
const { Store, id, now } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts'), { approve, runApproved } = await import('../src/publishing.ts')
const s = new Store(join(home, 'trinity.db')); seedProviders(s); verify(s, 'claude-code', 'test'); s.insert('platform_destinations', { id: id('dst'), platform: 'instagram', account_id: 'acc1', label: 'IG', verified_at: now() })
const drain = async () => { const done: any[] = []; for (let j; (j = await runOne(s, handlers)); ) { done.push(j); if (j.status !== 'done') { if (j.status !== 'queued') break; s.run('update production_jobs set run_after=0') } } return done }
const calls = (k: string) => readFileSync(join(home, 'claude-calls.log'), 'utf8').split('\n').filter((l) => l === k).length
test('DEPLOY-08, MP-04, EFF-D, EFF-G, EFF-K: a carousel is made, one weak slide is corrected alone, approved and scheduled', async () => {
  enqueue(s, 'produce', { instruction: '7-slide carousel: five ways to use AI agents', platforms: ['instagram'], publishAt: '2027-03-01 09:00' }); const jobs = await drain()
  assert.deepEqual(jobs.map((j) => j.type), ['produce', 'direct', 'render', 'review', 'correct', 'render', 'review', 'prepare'], jobs.map((j) => `${j.type} ${j.error ?? ''}`).join(' | '))
  const c = jobs[0] && JSON.parse(jobs[0].output).campaign, v = s.all("select asset_key,count(*) n from asset_versions where campaign_id=? and kind='slide' group by asset_key order by asset_key", c); assert.deepEqual(v.map((x) => x.n), [1, 1, 2, 1, 1, 1, 1])
  assert.equal(calls('SENTINEL'), 8) // seven slides, then only the one that changed
  const pubs = JSON.parse(jobs.at(-1)!.output).publications, sent: any[] = [], g = { accounts: async () => [{ id: 'acc1', platform: 'instagram', name: 'IG' }], create: async (b: any) => { sent.push(b); return { id: 'p1' } }, get: async () => ({}) }
  assert.deepEqual(await runApproved(s, g), []); approve(s, pubs, 'owner'); assert.equal((await runApproved(s, g))[0].status, 'SCHEDULED'); assert.equal(sent[0].media.length, 7); await runApproved(s, g); assert.equal(sent.length, 1)
})
test('DEPLOY-09, MP-06, EFF-H: a website preview is built and passes at three screen widths', { timeout: 180_000 }, async () => {
  enqueue(s, 'produce', { instruction: 'Cinematic landing page for a futuristic beauty brand' }); const jobs = await drain(); assert.deepEqual(jobs.map((j) => `${j.type} ${j.status}`), ['produce done', 'direct done', 'render done', 'review done'], jobs.map((j) => j.error).join()); assert.equal(JSON.parse(jobs[3].output).problems.length, 0, jobs[3].output)
})
test('DEPLOY-07, MP-03, EFF-F: a reel is rendered to MP4 and passes the measured checks', { timeout: 600_000 }, async () => {
  enqueue(s, 'produce', { instruction: '12 second reel on how to use Claude Skills', platforms: ['instagram'] }); const jobs = await drain(); assert.deepEqual(jobs.map((j) => `${j.type} ${j.status}`), ['produce done', 'direct done', 'render done', 'review done'], jobs.map((j) => j.error).join()); assert.equal(JSON.parse(jobs[3].output).problems.length, 0, jobs[3].output)
})
test('DEPLOY-15, MP-13: F1 to F23 still work, unchanged, inside the new studio', { timeout: 120_000 }, async () => {
  const { chromium } = await import('playwright-core'), { gateway } = await import('../src/gateway.ts'), web = join(import.meta.dirname, '../web'), root = join(import.meta.dirname, '../../studio/index.html')
  if (existsSync(root) && readFileSync(root, 'utf8').includes('Trinity Internal Style Studio')) assert.equal(readFileSync(join(web, 'style-studio.html'), 'utf8'), readFileSync(root, 'utf8'))
  const g = gateway(s, { service: 's'.repeat(32), owner: 'o'.repeat(32), web }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r()))
  const b = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' })
  try {
    const p = await b.newPage(), errors: string[] = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errors.push(m.text()) })
    await p.goto(`http://127.0.0.1:${(g.address() as any).port}/style-studio`)
    const ids = await p.$$eval('[data-pick]', (x) => x.map((e) => (e as HTMLElement).dataset.pick)); assert.deepEqual(ids, Array.from({ length: 27 }, (_, i) => `F${i + 1}`))
    assert.match(await p.textContent('#profCount') ?? '', /37 of 37/)
    for (const f of ids) { await p.click(`[data-pick="${f}"]`); await p.click('#btnPacket'); const t = await p.textContent('#packet') ?? ''; assert.ok(t.startsWith(`# TRINITY PRODUCTION PACKET \u2014 ${f} `), f); assert.ok(t.includes('## QA gates') && !t.includes('undefined'), f) }
    await p.fill('#search', 'pedestal'); assert.ok((await p.$$('[data-pick]')).length < 27); await p.fill('#search', '')
    await p.check('[data-compare="F1"]'); await p.check('[data-compare="F2"]'); assert.match(await p.textContent('#compareBox') ?? '', /Compare \(2\)/)
    await p.fill('#projName', 'kept'); await p.click('#btnSave'); await p.reload(); assert.match(await p.textContent('#projList') ?? '', /kept/)
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#btnDownload')]); assert.match(d.suggestedFilename(), /^TRINITY_F1_.*\.md$/); assert.deepEqual(errors, [])
  } finally { await b.close(); g.close() }
})
