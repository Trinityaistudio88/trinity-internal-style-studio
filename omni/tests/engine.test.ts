import { existsSync } from 'node:fs'
// Rules, routing, reuse, spending, publishing and storage. Each name carries the test numbers from the three directives.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { Store } from '../src/db.ts'
import { authorize, record, resume, route, seedProviders, suspend, verify, SpendBlocked } from '../src/governance.ts'
import { ingest, load, restoreSkills, search, setState } from '../src/skills.ts'
import { createCampaign, interpret, optimizePrompt, planAssets, preflight } from '../src/director.ts'
import { correct, findReusable, invalidate, register } from '../src/assets.ts'
import { csv, importCalendar } from '../src/calendar.ts'
import { claim, enqueue, runOne } from '../src/queue.ts'
import { approve, batchHash, checkSigned, schedule, signature, toGhl, validate, verifyPublished, type Pub } from '../src/publishing.ts'
import { certify, checkImage, nearDuplicates, saveReview } from '../src/sentinel.ts'
import { askClaude, generateImage, geminiApiImage, openaiApiImage, type Exec } from '../src/adapters.ts'
import { saveToLibrary, verifyStorage } from '../src/operations.ts'
import { efficiency, manifest } from '../src/manifest.ts'
import { TOOLS } from '../src/gateway.ts'
const dir = () => mkdtempSync(join(tmpdir(), 'tri-t-')), store = () => { const s = new Store(); seedProviders(s); return s }
const png = async (f: string, c: string, w = 1080, h = 1350, t = '') => { await sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="${c}"/><circle cx="${w / 2}" cy="${h / 3}" r="200" fill="#C9A24B"/><text x="90" y="${h - 200}" font-size="90" fill="#F5EFE3">${t}</text></svg>`)).png().toFile(f); return f }
const LIB = join(import.meta.dirname, '../library/drive')
// A finished file whose piece was planned by one model, so another one may score it.
const owned = (s: Store, sum: string, maker = 'claude-code/sonnet') => {
  const c = createCampaign(s, 'a post').campaign; s.run('update production_plans set plan=? where campaign_id=?', { ...JSON.parse(s.get('select plan from production_plans where campaign_id=?', c)!.plan), makers: [maker] }, c)
  s.insert('asset_versions', { id: 'ast_' + sum, asset_key: `${c}/static/1`, version: 1, campaign_id: c, kind: 'slide', provider: 'renderer', quality_status: 'unreviewed', approval_status: 'pending', usage_rights: 'own', checksum: sum, location: '/none', usage_count: 0, invalidated: false, created_at: new Date().toISOString() }); return c
}
const future = new Date(Date.now() + 5 * 864e5).toISOString()
const pub = (sum: string, o: Partial<Pub> = {}): Pub => ({ platform: 'instagram', accountId: 'acc1', contentType: 'static', caption: 'Hello', publishAt: future, media: [{ url: 'https://x.test/a.png', type: 'image/png', checksum: sum, width: 1080, height: 1350 }], ...o })
const ghl = (o: { fail?: number; state?: any } = {}) => { const sent: any[] = []; return { sent, accounts: async () => [{ id: 'acc1', platform: 'instagram', name: 'IG' }], create: async (b: any) => { sent.push(b); if (o.fail) throw Object.assign(new Error('answered ' + o.fail), { status: o.fail, ambiguous: o.fail >= 500 }); return { id: 'post' + sent.length } }, get: async () => o.state ?? { status: 'scheduled' } } }

test('DEPLOY-01, EFF-A, MP-01: finds one skill among many and loads only what is asked', { skip: !existsSync(LIB) && 'the private style library is not in this copy' }, () => {
  const s = store(), r = ingest(s, [LIB]); assert.equal(r.newSkills, 21)
  const h = search(s, 'plumber list of services portfolio', { limit: 3 }); assert.match(h[0].name, /^ST20 SHOWCASE MENU REEL/)
  const size = (l: 1 | 2 | 3) => JSON.stringify(load(s, h[0].id, l)).length; assert.ok(size(1) < size(2) && size(2) < size(3))
  assert.equal(ingest(s, [LIB]).unchanged, 21)
})
const SAVED = join(import.meta.dirname, '../skills')
test('Vault: a new server gets the saved skills once, and the originals still update them', { skip: !(existsSync(SAVED) && existsSync(LIB)) && 'the private skills are not in this copy' }, () => {
  const s = store(), n = readdirSync(SAVED).length; assert.equal(restoreSkills(s, SAVED), n); assert.equal(restoreSkills(s, SAVED), 0)
  const d = (load(s, 'brand-3d', 3) as any).definition; assert.ok(d.body.startsWith('# Brand 3D') && !d.body.includes('Do not use for'))
  assert.match(search(s, 'plumber list of services portfolio', { limit: 1 })[0].id, /^st20-/)
  const r = ingest(s, [LIB]); assert.equal(r.newSkills, 0); assert.equal(s.get('select count(*) n from skills')!.n, n)
})
test('Vault: a changed document makes a new version and the old one stays readable', () => {
  const s = store(), d = dir(), f = join(d, 'x.md'); writeFileSync(f, '# Soft light\nUse one soft key light for a carousel.'); ingest(s, [f]); appendFileSync(f, '\nAdd a rim light.'); const r = ingest(s, [f])
  assert.equal(r.updated, 1); assert.equal((load(s, 'soft-light', 2) as any).version, 2); assert.ok(!JSON.stringify(load(s, 'soft-light', 2, 1)).includes('rim light'))
  assert.throws(() => setState(s, 'soft-light', 'ACTIVE', {}), /ACTIVE needs/)
})
test('Vault: uploaded scripts are stored as text and other file types are refused', () => {
  const s = store(), d = dir(); saveToLibrary(s, d, '../../evil.py', Buffer.from('open("/tmp/tri-pwned","w")').toString('base64'))
  assert.deepEqual(readdirSync(d), ['evil.py']); assert.throws(() => readFileSync('/tmp/tri-pwned')); assert.throws(() => saveToLibrary(s, d, 'a.sh', 'aGk='), /not accepted/)
})
test('DEPLOY-02, MP-07, EFF-I: a 30-day calendar becomes 30 jobs once, with shared themes found', () => {
  const s = store(), rows = csv('Date,Time,Topic,Format,Platforms\n' + Array.from({ length: 30 }, (_, i) => `2027-02-${String((i % 28) + 1).padStart(2, '0')},${i < 28 ? '09:00' : '18:00'},Claude skills idea ${i + 1},${['reel', 'carousel', 'static', 'auto'][i % 4]},"instagram, tiktok"`).join('\n'))
  const a = importCalendar(s, 'sheet', rows); assert.equal(a.created, 30); assert.deepEqual(a.problems, []); assert.ok(a.shared.length > 0)
  assert.equal(a.entries[0].publish_at, '2027-02-01T14:00:00.000Z') // 09:00 in Bogotá
  const b = importCalendar(s, 'sheet', rows); assert.equal(b.created, 0); assert.equal(b.existing, 30); assert.equal(s.get('select count(*) n from production_jobs')!.n, 30)
  // The chosen format wins over words in the topic.
  const f = importCalendar(s, 'formats', [['Static post', 'static'], ['Reel', 'reel'], ['Carousel', 'carousel'], ['Ad', 'ad'], ['Website', 'website']].map(([Format], i) => ({ Date: `2027-03-0${i + 1}`, Topic: 'How to plan a website video', Format })))
  assert.deepEqual(f.entries.map((e) => e.format), ['static', 'reel', 'carousel', 'ad', 'website'])
  assert.match(importCalendar(s, 'sheet', [{ Date: '', Topic: 'x' }]).problems[0], /row 2/)
})
test('Direction: plain words become the right format, length and platforms', () => {
  const f = (t: string) => interpret(t).format
  assert.deepEqual([f('30-second educational reel on how to use Claude Skills'), f('7-slide carousel about five ways to use AI agents'), f('cinematic landing page for a beauty brand'), f('Reinvent a perfume as wearable jewelry, advertising campaign')], ['reel', 'carousel', 'website', 'product'])
  assert.equal(interpret('30-second reel').seconds, 30); assert.equal(interpret('7-slide carousel').slides, 7); assert.equal(interpret('a reel').mode, 'SMART')
})
test('EFF-C: an incomplete or off-canon brief is stopped before anything is generated', () => {
  const s = store(), b = interpret('12 second reel about agents'), bad = preflight(b, { concept: 'x', scenes: [{ start: 0, end: 5 }, { start: 6, end: 12 }] }, planAssets(s, b, [{ key: 'm', description: 'glass sphere', synthetic: true }]))
  assert.equal(bad.ok, false); for (const w of ['missing direction', 'scene timing breaks at 6s', 'no authorized image provider', 'image brief lacks subject']) assert.ok(bad.problems.some((p) => p.includes(w)), w)
  const o = optimizePrompt({ palette: 'obsidian, obsidian, gold', subject: 'perfume bottle with logo', lighting: 'orange background' }); assert.equal(o.problems.length, 2); assert.equal(o.prompt.match(/obsidian/g)!.length, 1); assert.ok(o.prompt.startsWith('subject'))
})
test('EFF-F: SMART mode refuses more than eight generated masters', () => { const s = store(), b = interpret('30 second reel'); assert.throws(() => planAssets(s, b, Array.from({ length: 9 }, (_, i) => ({ key: 'k' + i, description: 'unique scene ' + i, synthetic: true }))), /Derive more scenes/) })
test('EFF-B: an approved asset is reused, an unapproved one is not, and a changed master invalidates what came from it', async () => {
  const s = store(), d = dir(), f = await png(join(d, 'a.png'), '#0A0A0A'), a = register(s, { key: 'orb', kind: 'image', provider: 'owner', file: f, width: 1080, height: 1350, prompt: 'black glass sphere on dark marble', rights: 'own' }, d)
  const need = { kind: 'image', description: 'black glass sphere on marble', width: 1080, height: 1350 }; assert.equal(findReusable(s, need), null)
  s.run("update asset_versions set quality_status='passed',approval_status='approved' where id=?", a.id); assert.equal(findReusable(s, need)!.id, a.id); assert.equal(findReusable(s, { ...need, description: 'pink flamingo beach' }), null); assert.equal(findReusable(s, { ...need, width: 1080, height: 1920 }), null)
  const c = register(s, { key: 'child', kind: 'image', provider: 'owner', file: await png(join(d, 'b.png'), '#1A1714'), references: [a.id], rights: 'own' }, d)
  assert.equal(invalidate(s, a.id, 'new master'), 2); assert.equal(s.get('select invalidated i from asset_versions where id=?', c.id)!.i, 1); assert.equal(findReusable(s, need), null)
})
test('EFF-D: a type problem is fixed in code, never by generating again, twice at most', async () => {
  const s = store(), d = dir(), a = register(s, { key: 'k', kind: 'slide', provider: 'renderer', file: await png(join(d, 'a.png'), '#0A0A0A'), rights: 'own' }, d)
  assert.deepEqual(correct(s, a.id, 'typography'), { method: 'deterministic', attempt: 1 }); correct(s, a.id, 'color'); assert.ok('blocked' in correct(s, a.id, 'typography')); assert.ok('blocked' in correct(s, a.id, 'vibes'))
})
test('EFF-E: one provider is chosen, never several, and never a paid one', () => {
  const s = store(); assert.equal(route(s, 'image'), null); verify(s, 'human-gemini', 't'); assert.equal(route(s, 'image')!.provider, 'human-gemini'); verify(s, 'codex-image', 't'); assert.equal(route(s, 'image')!.provider, 'codex-image')
  suspend(s, 'codex-image', 'allowance exhausted'); assert.equal(route(s, 'image')!.provider, 'human-gemini'); assert.equal(route(s, 'image', { unattended: true }), null); verify(s, 'openai-api', 't'); assert.notEqual(route(s, 'image')!.provider, 'openai-api')
})
test('DEPLOY-14, EFF-J, MP-10: every paid route is refused, logged and cannot be switched on', async () => {
  const s = store(); await assert.rejects(openaiApiImage(s, 'c', 'x'), SpendBlocked); await assert.rejects(geminiApiImage(s, 'c', 'x'), SpendBlocked); assert.throws(() => authorize(s, 'generative-video', 'video', 'c'), SpendBlocked); assert.throws(() => resume(s, 'gemini-api'), SpendBlocked)
  verify(s, 'claude-code', 't'); assert.throws(() => authorize(s, 'claude-code', 'reason', 'c', 0, { ANTHROPIC_API_KEY: 'k' }), /ANTHROPIC_API_KEY/); assert.throws(() => authorize(s, 'renderer', 'x', 'c', 1), /exceeds/)
  assert.equal(efficiency(s).costUsd, 0); assert.equal(efficiency(s).spendDenied, 5)
})
test('DEPLOY-05 (simulated): the image job asks ChatGPT for exactly one file and passes no API key', async () => {
  const s = store(), d = dir(); verify(s, 'codex-image', 't'); process.env.OPENAI_API_KEY = ''; let seen: any
  const run: Exec = async (cmd, args, o) => { seen = { cmd, args, o }; await png(join(o.cwd, 'made.png'), '#0A0A0A'); return { code: 0, stdout: '', stderr: '' } }
  const g = await generateImage(s, 'c', { prompt: 'subject: orb', width: 1080, height: 1350, references: ['/m.png'] }, d, run)
  assert.equal(g.file, join(d, 'made.png')); assert.equal(seen.cmd, 'codex'); assert.match(seen.o.input, /exactly one image/); assert.ok(!('OPENAI_API_KEY' in seen.o.env)); assert.ok(seen.args.includes('/m.png'))
})
test('DEPLOY-06 (simulated): Gemini waits for the owner with a ready prompt instead of using a paid API', async () => { const s = store(); verify(s, 'human-gemini', 't'); await assert.rejects(generateImage(s, 'c', { prompt: 'subject: orb', width: 1, height: 1 }, dir()), /with gemini and upload it:\nsubject: orb/) })
test('DEPLOY-13, MP-09: when Claude reaches its limit the job is kept and nothing paid takes over', async () => {
  const s = store(); verify(s, 'claude-code', 't'); enqueue(s, 'direct', { a: 1 }); let calls = 0
  const run: Exec = async () => { calls++; return { code: 1, stdout: JSON.stringify({ is_error: true, result: 'Claude usage limit reached' }), stderr: '' } }, h = { direct: async () => askClaude(s, 'c', 's', 'p', {}, run) }
  assert.equal((await runOne(s, h))!.status, 'paused'); assert.equal(await runOne(s, h), null); assert.equal(calls, 1); assert.equal(efficiency(s).costUsd, 0)
})
test('DEPLOY-03, DEPLOY-04: jobs are unique, survive a lost worker, retry three times and then stop for the owner', async () => {
  const d = dir(), s = new Store(join(d, 'a.db')), a = enqueue(s, 't', { x: 1 }); assert.equal(enqueue(s, 't', { x: 1 }).duplicate, true)
  claim(s, ['t'], 1000, 1000); s.db.close(); const r = new Store(join(d, 'a.db')); assert.equal(claim(r, ['t'], 1000, Date.now() + 1)!.id, a.id)
  r.run("update production_jobs set status='queued',attempts=0,lease_until=null"); const h = { t: async () => { throw new Error('boom') } }
  for (let i = 0; i < 3; i++) { r.run('update production_jobs set run_after=0'); await runOne(r, h) } assert.equal(r.get('select status from production_jobs')!.status, 'dead'); assert.equal(await runOne(r, h), null)
  const p = enqueue(r, 'x', { n: 1 }), q = enqueue(r, 'y', { n: 2 }, { after: [p.id] }); assert.equal(claim(r, ['y']), null); await runOne(r, { x: async () => 1 }); assert.equal(claim(r, ['y'])!.id, q.id)
})
test('DEPLOY-11: stored media is found by checksum and damage is reported', async () => {
  const s = store(), d = dir(), a = register(s, { key: 'k', kind: 'slide', provider: 'renderer', file: await png(join(d, 'a.png'), '#0A0A0A'), rights: 'own' }, d); assert.deepEqual(verifyStorage(s).bad, []); appendFileSync(a.location, 'x'); assert.equal(verifyStorage(s).bad[0].why, 'changed')
  const sec = 's'.repeat(32), exp = Math.floor(Date.now() / 1000) + 60; assert.ok(checkSigned(sec, a.checksum, String(exp), signature(sec, a.checksum, exp))); assert.ok(!checkSigned(sec, 'f'.repeat(64), String(exp), signature(sec, a.checksum, exp))); assert.ok(!checkSigned(sec, a.checksum, '1000000000', signature(sec, a.checksum, 1000000000)))
})
test('MP-12, DEPLOY-10: a deficient file fails, one weak slide blocks the set and nothing is averaged', async () => {
  const s = store(), d = dir(); assert.ok((await checkImage(await png(join(d, 'o.png'), '#E86A17'), 1080, 1350)).some((x) => x.check === 'orange share' && !x.ok)); assert.ok((await checkImage(await png(join(d, 'w.png'), '#0A0A0A', 1000, 1000), 1080, 1350)).some((x) => x.check === 'dimensions' && !x.ok))
  const ok = (c: string, score: number) => { owned(s, c); saveReview(s, c, 'deterministic', 'm', [{ unit: 'u', score: 100, findings: [] }]); saveReview(s, c, 'creative', 'claude-code/opus', [{ unit: 'whole', score, findings: [] }]) }
  ok('a', 100); ok('b', 98.9); assert.deepEqual([certify(s, ['a', 'b']).publish, certify(s, ['a', 'b']).advance, certify(s, ['a', 'b']).lowest], [false, true, 98.9]); ok('c', 94.9); assert.equal(certify(s, ['a', 'c']).advance, false); assert.equal(certify(s, ['zz']).advance, false)
  owned(s, 'd'); saveReview(s, 'd', 'deterministic', 'm', [{ unit: 'u', score: 100, findings: [] }]); saveReview(s, 'd', 'creative', 'claude-code/sonnet', [{ unit: 'whole', score: 100, findings: [] }]); assert.equal(certify(s, ['d']).publish, false)
  const x = await png(join(d, '1.png'), '#0A0A0A', 1080, 1350, 'One'), y = await png(join(d, '2.png'), '#0A0A0A', 1080, 1350, 'One'); assert.deepEqual(await nearDuplicates([x, y]), [[0, 1]])
})
test('DEPLOY-12, MP-08 (simulated GoHighLevel): drafts, exact approval, no duplicates, honest status', async () => {
  const s = store(), c = owned(s, 'sum1'), p = pub('sum1'), g = ghl(); assert.equal((await schedule(s, g, c, [p], { draft: true }))[0].status, 'DRAFT'); assert.equal(g.sent[0].status, 'draft'); assert.ok(!('scheduleDate' in g.sent[0]))
  await assert.rejects(schedule(s, g, c, [p]), /no owner approval/); approve(s, [p], 'owner'); await assert.rejects(schedule(s, g, c, [p]), /Quality gate/)
  saveReview(s, 'sum1', 'deterministic', 'm', [{ unit: 'u', score: 100, findings: [] }]); saveReview(s, 'sum1', 'creative', 'claude-code/opus', [{ unit: 'whole', score: 99, findings: [] }])
  assert.equal((await schedule(s, g, c, [p]))[0].status, 'SCHEDULED'); assert.equal((await schedule(s, g, c, [p]))[0].duplicate, true); assert.equal(g.sent.length, 2)
  await assert.rejects(schedule(s, g, c, [{ ...p, caption: 'Changed' }]), /no owner approval/); assert.notEqual(batchHash([p]), batchHash([{ ...p, publishAt: new Date(+new Date(future) + 6e4).toISOString() }]))
  assert.equal((await verifyPublished(s, ghl()))[0].status, 'SCHEDULED'); assert.equal((await verifyPublished(s, ghl({ state: { status: 'published', publishedAt: 'x' } })))[0].status, 'PUBLISHED')
})
test('Publishing: a cut-off send is never sent twice, a clear refusal can be retried', async () => {
  const s = store(), c = createCampaign(s, 'a post').campaign, cut = ghl({ fail: 502 }), p = pub('a'), q = pub('b'); assert.equal((await schedule(s, cut, c, [p], { draft: true }))[0].status, 'UNCERTAIN'); await schedule(s, cut, c, [p], { draft: true }); assert.equal(cut.sent.length, 1)
  const no = ghl({ fail: 422 }); assert.equal((await schedule(s, no, c, [q], { draft: true }))[0].status, 'FAILED'); assert.equal((await schedule(s, ghl(), c, [q], { draft: true }))[0].status, 'DRAFT')
})
test('Publishing: platform limits are checked before sending', () => {
  assert.deepEqual(validate(pub('a')), []); assert.ok(validate(pub('a', { caption: 'x'.repeat(2300) })).length); assert.ok(validate(pub('a', { publishAt: '2020-01-01 09:00' })).some((e) => /future/.test(e))); assert.ok(validate(pub('a', { platform: 'youtube' })).some((e) => /title/.test(e)))
  const v = pub('v', { contentType: 'reel', platform: 'youtube', title: 'T', media: [{ url: 'https://x.test/v.mp4', type: 'video/mp4', checksum: 'v', width: 1080, height: 1920, seconds: 30 }] }); assert.deepEqual(validate(v), []); assert.equal(toGhl(v, 'scheduled').youtubePostDetails.type, 'short')
})
test('Manifest: reports real state, holds no secret and offers no approval tool', () => {
  process.env.GHL_TOKEN = 'super-secret-value'; const s = store(), m = JSON.stringify(manifest(s, Object.keys(TOOLS))); assert.ok(!m.includes('super-secret-value')); assert.ok(!Object.keys(TOOLS).some((t) => /approve|publish(?!_)/i.test(t) && t !== 'preview_publication'))
  assert.equal(efficiency(s).firstPassRate, null); record(s, null, 'claude-code', 'x', 5, 'input tokens', true); assert.equal(efficiency(s).usage[0].total, 5)
})
