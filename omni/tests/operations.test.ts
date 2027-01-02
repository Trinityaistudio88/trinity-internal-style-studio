// Recovery, storage, owner-made images, learning and the real GoHighLevel client, each on its own.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { register } from '../src/assets.ts'
import { loadCalendar } from '../src/calendar.ts'
import { filmProblems, shotSpec } from '../src/cinema.ts'
import { Store, id, now, type Row } from '../src/db.ts'
import { createCampaign } from '../src/director.ts'
import { TOOLS } from '../src/gateway.ts'
import { seedProviders, verify } from '../src/governance.ts'
import { addMetrics, insights, learn } from '../src/learning.ts'
import { certification, recover, supplyImage, verifyStorage } from '../src/operations.ts'
import { LiveGhl, syncAccounts } from '../src/publishing.ts'
import { NeedsHuman, enqueue, requeue, runOne } from '../src/queue.ts'
import { saveReview } from '../src/sentinel.ts'
const store = () => { const s = new Store(); seedProviders(s); return s }, dir = () => mkdtempSync(join(tmpdir(), 'tri-ops-'))
const png = async (d: string, n: string, c = '#123456') => { const f = join(d, n); await sharp({ create: { width: 40, height: 50, channels: 3, background: c } }).png().toFile(f); return f }
const post = (s: Store, c: string, o: Row = {}) => s.insert('publication_jobs', { id: id('pub'), campaign_id: c, platform: 'instagram', account_id: 'a', content_type: 'static', caption: 'x', media: [], publish_at: now(), timezone: 'America/Bogota', status: 'SCHEDULED', dedupe_key: id('k'), created_at: now(), ...o }).id as string

test('Recovery: a lost job goes back in line, a used-up one stops, and a cut-off send is only marked for checking', () => {
  const s = store(), c = createCampaign(s, 'a post').campaign, a = enqueue(s, 'a', {}).id, b = enqueue(s, 'b', {}).id, fresh = post(s, c, { status: 'SUBMITTING' }), old = post(s, c, { status: 'SUBMITTING', created_at: new Date(Date.now() - 36e5).toISOString() })
  s.run("update production_jobs set status='running',lease_until=1,attempts=1 where id=?", a); s.run("update production_jobs set status='running',lease_until=1,attempts=3 where id=?", b)
  const r = recover(s); assert.deepEqual([r.released, r.unsure], [2, 1]); assert.deepEqual(r.needsYou.map((x) => x.id), [b]); assert.equal(s.get('select status from production_jobs where id=?', a)!.status, 'queued')
  assert.equal(s.get('select status from publication_jobs where id=?', old)!.status, 'UNCERTAIN'); assert.equal(s.get('select status from publication_jobs where id=?', fresh)!.status, 'SUBMITTING')
})
test('Owner images: only a waiting job takes one, only a real picture is accepted, and the work after it continues', async () => {
  const s = store(), d = dir(), c = createCampaign(s, 'a post').campaign, j = enqueue(s, 'image', { campaign: c, key: 'hero', brief: { subject: 'orb' }, width: 40, height: 50 }, { campaign: c }), next = enqueue(s, 'render', {}, { after: [j.id] })
  const pic = (await sharp(await png(d, 'a.png')).png().toBuffer()).toString('base64'); assert.throws(() => supplyImage(s, j.id, pic, d), /not waiting/)
  await runOne(s, { image: async () => { throw new NeedsHuman('make it') } }); assert.equal(await runOne(s, { render: async () => 1 }), null)
  assert.throws(() => supplyImage(s, j.id, Buffer.from('<script>').toString('base64'), d), /PNG, JPG or WebP/)
  const a = supplyImage(s, j.id, pic, d).asset; assert.deepEqual({ ...s.get('select asset_key,provider from asset_versions where id=?', a) }, { asset_key: `${c}/hero`, provider: 'owner' }); assert.equal((await runOne(s, { render: async () => 1 }))!.id, next.id)
})
test('Queue: only a stopped job can be tried again', async () => {
  const s = store(), j = enqueue(s, 't', {}).id; assert.equal(requeue(s, j), 0); await runOne(s, { t: async () => 1 }); assert.equal(requeue(s, j), 0); s.run("update production_jobs set status='dead' where id=?", j); assert.equal(requeue(s, j), 1)
})
test('Storage and readiness: a missing file is reported, and the studio is never called ready while something is', async () => {
  const s = store(), d = dir(), a = register(s, { key: 'k', kind: 'slide', provider: 'renderer', file: await png(d, 'a.png'), rights: 'own' }, d); rmSync(a.location); assert.deepEqual(verifyStorage(s).bad.map((x) => x.why), ['missing'])
  const r = certification(s, { ghl: true, media: true, studio: true }), ok = (n: string) => r.checks.find((x) => x.name === n)!.ok; assert.equal(r.operational, false); assert.equal(ok('Stored media intact'), false); assert.equal(ok('Claude signed in on the worker'), false); assert.equal(ok('Paid services locked outside the monthly limit'), true)
  verify(s, 'claude-code', 't'); assert.equal(certification(s, { ghl: true, media: true, studio: true }).checks.find((x) => x.name === 'Claude signed in on the worker')!.ok, true)
})
test('Learning: rates stay empty below five pieces, then use only the last result of each', () => {
  const s = store(), add = (publish: boolean) => { const c = createCampaign(s, 'a static post').campaign; learn(s, c, { lowest: publish ? 99 : 90, publish, problems: [] }); return c }
  const first = add(false); for (let i = 0; i < 3; i++) add(true); assert.equal(insights(s).formats[0].passRate, null)
  learn(s, first, { lowest: 99, publish: true, problems: [] }); add(false); const f = insights(s).formats[0]; assert.deepEqual([f.samples, f.passRate, f.averageCorrections], [5, 0.8, 0])
})
test('Learning: a figure needs a known post, a number and a source', () => {
  const s = store(), p = post(s, createCampaign(s, 'a post').campaign); assert.equal(addMetrics(s, [{ publicationId: p, metric: 'saves', value: 4, source: 'GoHighLevel' }]).added, 1); assert.equal(insights(s).posts[0].average, null)
  for (const bad of [{ publicationId: 'x' }, { value: 'many' }, { source: '' }]) assert.throws(() => addMetrics(s, [{ publicationId: p, metric: 'saves', value: 1, source: 'x', ...bad }]), /a known measure/)
})
test('GoHighLevel client: sends the key and the post, and says which failures may have landed', async () => {
  const seen: { u: string; o: RequestInit }[] = [], live = (code: number, b: unknown) => new LiveGhl('key', 'loc/1', (async (u: string, o: RequestInit) => { seen.push({ u, o }); return new Response(JSON.stringify(b), { status: code }) }) as typeof fetch)
  assert.deepEqual(await live(201, { results: { post: { _id: 'p1' } } }).create({ summary: 'x' }), { id: 'p1' }); assert.match(seen[0].u, /\/social-media-posting\/loc%2F1\/posts$/); assert.equal((seen[0].o.headers as Row).authorization, 'Bearer key'); assert.deepEqual(JSON.parse(String(seen[0].o.body)), { summary: 'x' })
  await assert.rejects(live(500, {}).create({}), (e: Row) => e.ambiguous === true); await assert.rejects(live(422, {}).create({}), (e: Row) => e.ambiguous === false && e.status === 422); await assert.rejects(live(200, {}).create({}), (e: Row) => e.ambiguous === true)
  const s = store(), g = live(200, { results: { accounts: [{ _id: 'a1', platform: 'Instagram', name: 'IG' }, { id: 'a2', platform: 'pinterest', name: 'P' }] } }); await syncAccounts(s, g); await syncAccounts(s, g); assert.deepEqual(s.all('select platform,account_id from platform_destinations').map((r) => ({ ...r })), [{ platform: 'instagram', account_id: 'a1' }])
})
test('Quality report: judges the finished files, not the pictures inside them or versions already replaced', async () => {
  const s = store(), d = dir(), c = createCampaign(s, 'a static post').campaign, p = JSON.parse(s.get('select plan from production_plans where campaign_id=?', c)!.plan); s.run('update production_plans set plan=? where campaign_id=?', { ...p, makers: ['claude-code/sonnet'] }, c)
  const file = async (key: string, kind: string, color: string) => register(s, { key: `${c}/${key}`, campaign: c, kind, provider: 'renderer', file: await png(d, color.slice(1) + '.png', color), rights: 'own' }, d).checksum as string
  const score = (sum: string, n: number) => { saveReview(s, sum, 'deterministic', 'm', [{ unit: 'whole', score: 100, findings: [] }]); saveReview(s, sum, 'creative', 'claude-code/opus', [{ unit: 'whole', score: n, findings: [] }]) }
  await file('hero', 'image', '#111111'); score(await file('static/1', 'slide', '#222222'), 80); score(await file('static/1', 'slide', '#333333'), 99)
  const report = () => (TOOLS.get_quality_report.run(s, { campaign: c }) as Row).gate; assert.deepEqual([report().publish, report().lowest], [true, 99])
  await file('cover/1', 'cover', '#444444'); assert.equal(report().publish, false) // a cover nobody reviewed
})
test('Camera: impossible shots are refused, and only listed choices reach the renderer', () => {
  const film = { form: 'bar', material: 'soap', set: 'halo', move: 'orbit', frame: 'macro' }, bad = filmProblems([{ start: 0, end: 8, film: { ...film, form: 'person', color: 'red' }, images: ['a'] }]).join(' | ')
  for (const w of [/film form/, /hex value/, /cannot also hold pictures/, /six seconds/]) assert.match(bad, w); assert.match(filmProblems(Array.from({ length: 6 }, () => ({ start: 0, end: 3, film }))).join(), /limit is five/); assert.deepEqual(filmProblems([{ start: 0, end: 30 }]), [])
  const x = shotSpec({ ...film, color: '#ffffff', script: 'evil' }, 3) as Row; assert.deepEqual([x.frames, x.color, x.script], [30, [1, 1, 1], undefined]); assert.equal(shotSpec({ ...film, form: 'morph' }, 60).frames, 240)
})
test('Calendar files: quoted commas survive and other file types are refused', () => {
  const f = join(dir(), 'c.csv'); writeFileSync(f, 'Date,Topic\r\n2027-01-01,"One, two ""three"""'); appendFileSync(f, '\r\n\r\n'); assert.deepEqual(loadCalendar(f), [{ Date: '2027-01-01', Topic: 'One, two "three"' }]); assert.throws(() => loadCalendar('x.pdf'), /CSV or XLSX/)
})
