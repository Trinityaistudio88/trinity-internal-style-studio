// The animation studio from pictures to a finished video.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { join } from 'node:path'
import { spent } from '../src/budget.ts'
import { control, setControl } from '../src/brain.ts'
import { id, now, type Row } from '../src/db.ts'
import { gateway } from '../src/gateway.ts'
import { currentBatch } from '../src/month.ts'
import { prepare, syncAccounts } from '../src/publishing.ts'
import { captions, storyProblems } from '../src/toon/story.ts'
import * as T from '../src/toon/studio.ts'
import { STORY, make, shot, studio } from './toon-kit.ts'
test('Animation: the first video is made with both qualities from the same drawings, and choosing one starts the automatic work', async () => {
  const x = await studio(), { t, main } = x; assert.equal(T.cast(t)[0].sheet, 'Round, green, 2 arms'); assert.equal(T.tick(main, t), null)
  T.startTest(main, t); assert.throws(() => T.startTest(main, t), /already/); await x.work()
  const e = T.view(main, t).episodes; assert.deepEqual(e.map((v) => v.status), ['READY', 'READY']); assert.deepEqual(new Set(e.map((v) => v.model)), new Set(['ltx-2-3-fast', 'ltx-2-5-fast'])); assert.equal(x.n.draw, 3)
  assert.deepEqual(x.retries, []); assert.equal(spent(main), 5.7); assert.equal(T.toonSpent(main), 5.7)
  assert.equal(x.sent.length, 6); assert.equal(x.sent.filter((s) => s.last_frame_uri).length, 2); assert.ok(x.sent.every((s) => s.resolution === '1080x1920' && s.generate_audio === false))
  const last = x.sent.find((s) => s.last_frame_uri)!, open = x.sent.find((s) => !s.last_frame_uri)!; assert.equal(last.last_frame_uri, open.image_uri)
  assert.ok(x.log[0].refs.some((f: string) => f === t.get('select location from asset_versions where id=?', x.img)!.location)); assert.match(x.log[0].draw, /exactly like the attached pictures of Bean/)
  const v = t.get("select * from asset_versions where kind='video'")!, p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', v.location], { encoding: 'utf8' })); assert.ok(Math.abs(+p.format.duration - 30) < 0.1); assert.ok(p.streams.some((s: Row) => s.codec_type === 'audio'))
  T.choose(t, e.find((v) => v.model === 'ltx-2-3-fast')!.id); assert.equal(T.settings(t).model, 'ltx-2-3-fast'); assert.equal(control(t).autopilot, true); assert.equal(T.view(main, t).episodes.length, 1)
  // It plans the next two free days by itself, from twenty ideas, and makes them.
  T.tick(main, t); await x.work(); const plan = t.all("select * from content_calendar where status='PLANNED'"); assert.ok(plan.length >= 1 && plan.length <= 2); assert.equal(plan[0].priority, 19)
  assert.equal(T.tick(main, t)!.planned, false)
})
test('Animation: a drawing or shot gets one remake with the correction, then the video is held and no more is spent', async () => {
  const x = await studio({ picture: (n) => (n === 1 ? { same_characters: false, fix: 'Give Bean two arms' } : {}), motion: () => ({ holds_together: false, fix: 'Keep the hat on' }) }), [c] = await make(x)
  assert.equal(x.n.draw, 4); assert.match(x.log[1].draw, /Give Bean two arms/); assert.equal(x.n.post, 2); assert.match(x.sent[1].prompt, /Keep the hat on/); assert.equal(T.status(x.t, c), 'HELD'); assert.equal(spent(x.main), 1.2)
  await x.work(); assert.equal(x.n.post, 2); assert.equal(currentBatch(x.t, c), null)
})
test('Animation: a restart after a shot was paid for does not buy it again', async () => {
  let crash = true; const x = await studio({ motion: () => { if (crash) { crash = false; throw new Error('power cut') } return {} } }), [c] = await make(x)
  assert.equal(T.status(x.t, c), 'READY'); assert.equal(x.n.post, 3); assert.equal(spent(x.main), 1.8)
})
test('Animation: at the limit the video waits, and goes on by itself later', async () => {
  const x = await studio(), { t, main } = x; T.setSettings(t, { share: 0.7 }); const [c] = await make(x); assert.equal(x.n.post, 1)
  const j = t.get("select * from production_jobs where type='toon_clip' and status='paused'")!; assert.match(j.error, /^Money: The animation share/); assert.equal(T.toonWake(main, t), 0); assert.equal(T.status(t, c), 'MAKING')
  T.setSettings(t, { share: 13 }); assert.equal(T.toonWake(main, t), 1); await x.work(); assert.equal(T.status(t, c), 'READY'); assert.equal(x.n.post, 3)
  setControl(main, { production: 'paused' }); assert.match(T.moneyReason(main, t, 0.1)!, /main studio is stopped/)
})
test('Animation: an answer after the planned time moves the post to the next free day', async () => {
  const x = await studio(), { t, main, G } = x; await T.claim(main, t, G, { instagram: 'ig-toon', youtube: 'yt-toon' }); const [c] = await make(x), seen = currentBatch(t, c)!.batch, late = Date.parse(t.get('select publish_at from campaigns where id=?', c)!.publish_at) + 36e5
  const r = T.approveEpisode(t, c, seen, false, late); assert.ok(Date.parse(r.publishAt) > late); assert.equal(currentBatch(t, c)!.publications[0].publishAt, r.publishAt)
  await assert.rejects(async () => T.approveEpisode(t, c, seen), /not waiting/)
  const y = await studio(), [d] = await make(y); assert.throws(() => T.approveEpisode(y.t, d, currentBatch(y.t, d)!.batch), /accounts/); assert.equal(T.status(y.t, d), 'READY')
})
test('Animation: the characters and Trinity never post to each other\'s accounts', async () => {
  const { main, t, G } = await studio(); const { createCampaign } = await import('../src/director.ts'), k = createCampaign(main, 'a reel about agents', { platforms: ['instagram'] } as any).campaign
  main.run("update campaigns set publish_at='2030-01-01T15:00:00.000Z' where id=?", k); main.insert('publication_jobs', { id: id('pub'), campaign_id: k, platform: 'instagram', account_id: 'ig-tri', content_type: 'reel', caption: 'x', media: [], publish_at: now(), timezone: 'x', status: 'PUBLISHED', dedupe_key: 'k', created_at: now() })
  await syncAccounts(main, G); await assert.rejects(T.claim(main, t, G, { instagram: 'ig-tri' }), /Trinity already posts/); await T.claim(main, t, G, { instagram: 'ig-toon' })
  const p = prepare(main, k, { base: 'https://x.test', secret: 's' }); assert.equal(p.publications.find((q) => q.platform === 'instagram')?.accountId, 'ig-tri')
  await syncAccounts(main, G); assert.equal(prepare(main, k, { base: 'https://x.test', secret: 's' }).publications.find((q) => q.platform === 'instagram')?.accountId, 'ig-tri')
})
test('Animation: a named character gets its locked look from the production bible, and the checks read it', async () => {
  const { t } = await studio(); const bean = T.cast(t)[0]; assert.match(bean.notes, /curious|curled forelock/)
  const r = T.saveCharacter(t, { name: 'Rocco', images: [bean.images[0]] }); assert.match(r.notes, /two blunt ivory horns on the nose only/); assert.match(T.saveCharacter(t, { name: 'Ada', notes: 'Own look', images: [bean.images[0]] }).notes, /^Own look$/)
})

test('Animation: characters and stories are checked before anything is drawn', async () => {
  const { t, img } = await studio(); assert.throws(() => T.saveCharacter(t, { name: '', images: [img] }), /name/); assert.throws(() => T.saveCharacter(t, { name: 'Bean', images: [img] }), /already has/); assert.throws(() => T.saveCharacter(t, { name: 'Z', images: ['no'] }), /no longer here/); assert.throws(() => T.saveCharacter(t, { name: 'Z', images: [] }), /1 to 4/)
  const c = T.cast(t); assert.deepEqual(storyProblems(STORY, c), []); assert.match(storyProblems({ ...STORY, shots: [shot(1), { ...shot(2), characters: ['Mickey'] }] }, c).join(), /Mickey/); assert.ok(storyProblems({ ...STORY, shots: [shot(1)] }, c).length); assert.ok(storyProblems({} as Row, c).length)
  assert.deepEqual(captions(STORY).instagram.hashtags, ['cartoon', 'funnyanimals']); const s = T.nextSlots(t, 3, Date.parse('2027-01-05T21:30:00Z')); assert.deepEqual(s, ['2027-01-08T22:00:00.000Z', '2027-01-12T22:00:00.000Z', '2027-01-15T22:00:00.000Z'])
})
test('Animation: the page is open, its data needs the key, and only the owner can change things', async () => {
  const { main, t, data } = await studio(), web = join(import.meta.dirname, '../web'), SV = 'service-token-for-tests-only-1', OW = 'owner-token-for-tests-only-22', g = gateway(main, { service: SV, owner: OW, web, toon: t, data }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r()))
  try {
    const u = `http://127.0.0.1:${(g.address() as any).port}`, call = (m: string, p: string, k?: string, b?: unknown) => fetch(u + p, { method: m, headers: { ...(k ? { authorization: 'Bearer ' + k } : {}) }, body: b ? JSON.stringify(b) : undefined })
    assert.equal((await call('GET', '/animation')).status, 200); assert.equal((await call('GET', '/api/toon')).status, 401); const v = await (await call('GET', '/api/toon', OW)).json() as Row; assert.equal(v.cast[0].name, 'Bean'); assert.equal((await call('GET', '/media/' + v.cast[0].pictures[0], OW)).status, 200)
    for (const p of ['approve', 'test', 'choose', 'cast', 'start', 'settings', 'accounts', 'autopilot']) assert.equal((await call('POST', '/api/toon/' + p, SV, {})).status, 403)
    assert.equal((await call('POST', '/api/toon/stop', SV, {})).status, 403); assert.equal((await call('POST', '/api/toon/stop', OW, {})).status, 200); assert.equal(control(t).publishing, 'stopped'); assert.equal(control(main).publishing, 'on')
  } finally { g.close() }
})

test('Animation: every picture the owner sent is a reference for drawing the shots', async () => {
  const x = await studio(), { t, main, data } = x, { uploadImage } = await import('../src/images.ts')
  const png = (await sharp({ create: { width: 600, height: 800, channels: 3, background: '#c84' } }).png().toBuffer()).toString('base64')
  const side = await uploadImage(t, T.toonDir(data), 'side.png', png), back = await uploadImage(t, T.toonDir(data), 'back.png', png), bean = T.cast(t)[0]
  T.saveCharacter(t, { id: bean.id, name: 'Bean', notes: bean.notes, images: [x.img, side.id, back.id] }); await x.work()
  T.startTest(main, t); await x.work()
  const want = [x.img, side.id, back.id].map((id) => t.get('select location from asset_versions where id=?', id)!.location)
  for (const w of want) assert.ok(x.log[0].refs.includes(w), 'missing reference ' + w)
})
