// Master Prompt 07: originality, plan, autopilot limits, emergency stop, radar honesty and brand locks.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
const home = mkdtempSync(join(tmpdir(), 'tri-brain-')); mkdirSync(join(home, 'bin')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(home, 'bin') + ':' + process.env.PATH }); delete process.env.ANTHROPIC_API_KEY
const answer = (x: unknown) => { writeFileSync(join(home, 'bin', 'claude'), `#!/usr/bin/env node\nrequire('fs').readFileSync(0);require('fs').writeFileSync(${JSON.stringify(join(home, 'args.json'))},JSON.stringify(process.argv));process.stdout.write(${JSON.stringify(JSON.stringify({ is_error: false, usage: {}, structured_output: x }))})`); chmodSync(join(home, 'bin', 'claude'), 0o755) }
const { Store } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), brain = await import('../src/brain.ts'), { runOne } = await import('../src/queue.ts'), { handlers } = await import('../src/handlers.ts'), { runApproved } = await import('../src/publishing.ts'), { optimizePrompt, chooseStyle } = await import('../src/director.ts'), { ingestBundled } = await import('../src/skills.ts'), { seedBrand } = await import('../src/brand.ts'), { SERIES, MIX } = await import('../src/series.ts'), { uploadClip, resolveImages } = await import('../src/images.ts'), { renderReel } = await import('../src/render.ts'), { gateway } = await import('../src/gateway.ts')
const fresh = () => { const s = new Store(); seedProviders(s); brain.seedBrain(s); return s }, day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), idea = (o: any = {}) => ({ date: day(3), series: 'S01', format: 'reel' as const, topic: 'Soap worn as a bracelet', hook: 'You never have it', prompt: 'A plain soap bar becomes a bracelet of soap leaves.', ...o })
test('MP07-04, 05: the same idea in other words is refused, a new idea is not', () => {
  const s = fresh(); assert.equal(brain.addPlanned(s, 't', [idea()]).added, 1)
  const r = brain.addPlanned(s, 't', [idea({ date: day(5), topic: 'A bracelet: soap, worn', hook: 'New line' }), idea({ date: day(6), topic: 'Tea sheets that melt', prompt: 'Thin tea sheets melt on ice.', hook: 'You never have it' }), idea({ date: day(7), topic: 'Umbrella that glows', prompt: 'The fabric becomes a lamp in the hallway.', hook: 'Rain is dark' })])
  assert.equal(r.added, 1); assert.equal(r.rejected.length, 2); assert.match(r.rejected[1].because, /same first line/)
})
test('MP07-37: the 90-day plan has 90 different entries, loads once and makes nothing', () => {
  const s = fresh(), list = brain.parseProgram(readFileSync(join(import.meta.dirname, '../library/program/plan-90.txt'), 'utf8'), day(2)); assert.equal(list.length, 90); assert.equal(new Set(list.map((x) => x.hook)).size, 90); assert.ok(list.every((x) => x.topic && x.prompt && x.why && x.cta && SERIES.some((k) => k.id === x.series))); assert.ok(list.every((x, i) => !i || x.series !== list[i - 1].series))
  const t = fresh(); let close = 0; for (const x of list) { if (!brain.originality(t, x).original) close++; brain.addPlanned(t, 'x', [x], true) } assert.equal(close, 0)
  assert.equal(brain.loadProgram(s, day(2)).added, 90); assert.equal(brain.loadProgram(s, day(2)).existing, 90); assert.equal(s.get('select count(*) n from production_jobs')!.n, 0); assert.equal(Object.values(MIX).reduce((a, b) => a + b), 100)
})
test('MP07-08, 12, 24: autopilot starts only what fits, skips what needs the owner, survives a repeat and is off at first', () => {
  const s = fresh(); brain.loadProgram(s, day(1)); assert.equal(brain.tick(s), null); brain.setControl(s, { autopilot: true, perDay: 1, bufferDays: 7 })
  const a = brain.tick(s)!; assert.ok(a.started >= 4 && a.started <= 7, String(a.started)); assert.equal(brain.tick(s)!.started, 0)
  const topics = s.all("select input from production_jobs where type='produce'").map((r) => JSON.parse(r.input).instruction); assert.ok(!topics.some((t) => /This week in AI/.test(t))); assert.ok(brain.batch(s, 14).waiting.some((w) => /radar/.test(w.needs)))
})
test('MP07-23, 29: the emergency stop halts posting and planning, and posting without approval cannot be switched on', async () => {
  const s = fresh(); brain.setControl(s, { autopilot: true }); const x = brain.emergencyStop(s); assert.deepEqual([x.production, x.publishing, x.autopilot], ['paused', 'stopped', false]); assert.equal(brain.tick(s), null)
  assert.deepEqual(await runApproved(s, { accounts: async () => { throw new Error('must not be called') } } as any), []); assert.throws(() => brain.setControl(s, { mode: 'C' }), /not switched on/)
  const g = gateway(s, { service: 's'.repeat(32), owner: 'o'.repeat(32), web: home, data: home }); await new Promise<void>((k) => g.listen(0, '127.0.0.1', () => k())); const u = `http://127.0.0.1:${(g.address() as any).port}`, post = (t: string, p: string, b: any) => fetch(u + p, { method: 'POST', headers: { authorization: 'Bearer ' + t.repeat(32) }, body: JSON.stringify(b) }).then((r) => r.status)
  try { assert.equal(await post('s', '/api/stop', {}), 200); assert.equal(await post('s', '/api/autopilot', { production: 'on' }), 403); assert.equal(await post('o', '/api/autopilot', { production: 'on' }), 200); assert.equal(await post('o', '/api/publications/schedule', { campaign: 'x', publications: [] }), 409) } finally { g.close() }
})
test('MP07-05, 07: the radar keeps an unsourced item as unverified, and ideas pass the originality check', async () => {
  const s = fresh(); verify(s, 'claude-code', 'test'); const now = new Date().toISOString().slice(0, 10)
  answer({ items: [{ title: 'Real', url: 'https://example.org/a', published: now, verified: ['It exists'], unverified: [], audience: 'x', treatment: 'y', freshDays: 5 }, { title: 'Rumour', url: 'https://example.org/b', published: 'unknown', verified: ['Maybe'], unverified: [], audience: '', treatment: '', freshDays: 5 }, { title: 'Bad', url: 'http://x', published: now, verified: ['q'], unverified: [], audience: '', treatment: '', freshDays: 5 }] })
  const { enqueue } = await import('../src/queue.ts'); enqueue(s, 'radar', { a: 1 }); assert.equal((await runOne(s, handlers))!.status, 'done'); assert.deepEqual(s.all('select title,status from innovation_items order by title').map((r) => `${r.title} ${r.status}`), ['Real verified', 'Rumour unverified']); assert.match(readFileSync(join(home, 'args.json'), 'utf8'), /WebSearch,WebFetch/)
  brain.addPlanned(s, 't', [idea()]); const guess = (n: number) => Object.fromEntries(Object.keys(brain.WEIGHTS).map((k) => [k, n]))
  answer({ ideas: [{ ...idea({ date: day(4) }), cta: '', why: '', guess: guess(99) }, { ...idea({ date: day(4), series: 'S07', format: 'carousel', topic: 'Name your files', hook: 'final_final_2', prompt: 'One naming rule sorts a folder.' }), cta: '', why: '', guess: guess(60) }] })
  enqueue(s, 'ideate', { days: [day(4)] }); assert.equal((await runOne(s, handlers))!.status, 'done'); assert.equal(s.get("select topic from content_calendar where source='autopilot'")!.topic, 'Name your files')
})
test('Brand: people are never generated, reinvention reels follow the coffee model, and a day can be moved', async () => {
  assert.ok(optimizePrompt({ subject: 'a woman holding perfume' }).problems.some((p) => /never generated/.test(p))); assert.equal(optimizePrompt({ subject: 'perfume pendant', negative: 'no people' }).problems.length, 0)
  const s = fresh(); ingestBundled(s); assert.equal(chooseStyle(s, 'Reinvent toothpaste as a tablet', 'reel')!.code, 'ST40'); assert.equal(await seedBrand(s, join(home, 'media')), 8); assert.equal(await seedBrand(s, join(home, 'media')), 0)
  brain.addPlanned(s, 't', [idea()]); const id = s.get('select id from content_calendar')!.id, m = brain.moveEntry(s, id, day(9)); assert.equal(m.publish_at.slice(11, 16), '23:00'); assert.throws(() => brain.moveEntry(s, id, '2020-01-01'), /passed/); const r = brain.bulkEntries(s, { ids: [id, 'nope'], shift: 2 }); assert.equal(r.changed, 1); assert.deepEqual(r.problems, ['unknown idea']); assert.equal(+new Date(s.get('select publish_at from content_calendar where id=?', id)!.publish_at) - +new Date(m.publish_at), 2 * 864e5); assert.throws(() => brain.bulkEntries(s, { ids: [id] }), /what to do/); assert.throws(() => brain.bulkEntries(s, { ids: [], remove: true }), /at least one/)
})
test('Clips: the owner clip is cleaned, shown full screen in a reel and refused elsewhere', { timeout: 300_000 }, async () => {
  const s = fresh(), f = join(home, 'c.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=0x2060c0:s=720x1280:d=3:r=24', '-f', 'lavfi', '-i', 'sine=d=3', '-pix_fmt', 'yuv420p', f]); const c = await uploadClip(s, home, 'My clip.mp4', readFileSync(f).toString('base64')); assert.equal(c.seconds, 3); assert.equal(c.name, 'My clip'); await assert.rejects(uploadClip(s, home, 'x.mp4', Buffer.from('nope').toString('base64')), /could not be read/)
  assert.throws(() => resolveImages(s, [{ id: c.id, use: 'show' }], 'carousel'), /only be shown in reels/); const own = resolveImages(s, [{ id: c.id, use: 'show' }], 'reel').map((x) => ({ ...x, location: s.get('select location from asset_versions where id=?', x.asset)!.location })); assert.ok(existsSync(own[0].sheet!))
  const out = await renderReel({ scenes: [{ start: 0, end: 4, layout: 'hook', text: 'Hello there', images: ['own-1'], show: 'full' }], images: [], own }, join(home, 'o.mp4')); const px = execFileSync('ffmpeg', ['-v', 'error', '-ss', '2', '-i', out, '-frames:v', '1', '-vf', 'crop=20:20:540:900,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']); assert.ok(px[2] > 90 && px[2] > px[0] * 2, [...px].join())
})
