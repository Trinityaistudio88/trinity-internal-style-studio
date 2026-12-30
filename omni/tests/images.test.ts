// The owner's own pictures, the chosen style and the complete library, from the request to the finished file.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
const home = mkdtempSync(join(tmpdir(), 'tri-img-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH }); delete process.env.ANTHROPIC_API_KEY
const { Store } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { runOne } = await import('../src/queue.ts'), { uploadImage, placeImages, resolveImages } = await import('../src/images.ts'), { TOOLS, gateway } = await import('../src/gateway.ts'), { ingestBundled, library, references, matchReferences } = await import('../src/skills.ts'), { chooseStyle, contextFor, createCampaign } = await import('../src/director.ts'), { importCalendar } = await import('../src/calendar.ts'), { askChange } = await import('../src/month.ts')
const LIB = join(import.meta.dirname, '../library'), fresh = () => { const s = new Store(); seedProviders(s); verify(s, 'claude-code', 'test'); return s }
const drain = async (s: any) => { const done: any[] = []; for (let j; (j = await runOne(s, handlers)); ) { done.push(j); if (j.status !== 'done') break } return done }
const pic = async (w: number, h: number, bg: any, fmt: 'png' | 'jpeg' = 'png') => (await sharp({ create: { width: w, height: h, channels: bg.alpha === undefined ? 3 : 4, background: bg } })[fmt]().toBuffer()).toString('base64')
// A flat colour that nothing else in the design uses, so finding it proves the picture is really there.
const box = async (f: string, [r, g, b]: number[]) => { const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let i = 0; i < data.length; i += 3) if (Math.abs(data[i] - r) < 14 && Math.abs(data[i + 1] - g) < 14 && Math.abs(data[i + 2] - b) < 14) { const p = i / 3, x = p % info.width, y = (p / info.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } return x1 < 0 ? null : { w: x1 - x0 + 1, h: y1 - y0 + 1 } }
test('Images: uploads are checked, turned upright, stripped of hidden details and stored once', async () => {
  const s = fresh(), raw = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#2060c0' } }).withMetadata({ orientation: 6 }).withExif({ IFD0: { Copyright: 'secret place' } }).jpeg().toBuffer(), a = await uploadImage(s, home, 'My shop!.jpg', raw.toString('base64'))
  assert.deepEqual([a.width, a.height, a.name], [raw.length ? a.width : 0, a.height, 'My shop']); assert.ok(!(await sharp(s.get('select location from asset_versions where id=?', a.id)!.location).metadata()).exif)
  assert.equal((await uploadImage(s, home, 'again', raw.toString('base64'))).id, a.id); await assert.rejects(uploadImage(s, home, 'x', Buffer.from('<svg/>').toString('base64')), /PNG, JPG or WebP/)
  assert.throws(() => resolveImages(s, [{ id: 'nope', use: 'show' }], 'reel'), /no longer/); assert.throws(() => resolveImages(s, [{ id: a.id, use: 'x' }], 'reel'), /how each/); assert.throws(() => resolveImages(s, Array(5).fill({ id: a.id, use: 'show' }), 'static'), /room for 4/)
})
test('Images: a picture the director forgot still gets a place, and unknown keys are dropped', () => {
  const own = ['own-1', 'own-2'].map((key) => ({ key, asset: 'a', use: 'show' as const, note: '', name: '', width: 1, height: 1 })), r = placeImages([{ title: 'a', images: ['own-2', 'made-up'] }, { title: 'b' }], [...own, { ...own[0], key: 'own-3', use: 'inspire' as const }])
  assert.deepEqual(r.map((x) => x.images), [['own-2'], ['own-1']])
})
test('Images: a carousel shows two owner pictures whole, puts the logo on every slide and takes a new one on request', { timeout: 240_000 }, async () => {
  const s = fresh(), a = await uploadImage(s, home, 'wide', await pic(1600, 900, { r: 32, g: 96, b: 192 })), t = await uploadImage(s, home, 'tall', await pic(700, 1400, { r: 20, g: 160, b: 60 }, 'jpeg')), logo = await uploadImage(s, home, 'logo', await pic(400, 100, { r: 200, g: 20, b: 200, alpha: 0.999 })), mood = await uploadImage(s, home, 'mood', await pic(900, 900, { r: 250, g: 240, b: 0 }))
  TOOLS.create_production.run(s, { instruction: '5-slide carousel about our shop', platforms: ['instagram'], images: [{ id: a.id, use: 'show', note: 'on the first slide' }, { id: t.id, use: 'show' }, { id: logo.id, use: 'logo' }, { id: mood.id, use: 'inspire' }] })
  const jobs = await drain(s); assert.deepEqual(jobs.map((j) => `${j.type} ${j.status}`), ['produce done', 'direct done', 'render done', 'review done'], jobs.map((j) => j.error).join())
  const c = JSON.parse(jobs[0].output).campaign, files = () => s.all("select location,checksum from asset_versions a where campaign_id=? and kind='slide' and version=(select max(version) from asset_versions b where b.asset_key=a.asset_key) order by asset_key", c), f = files(), find = async (rgb: number[]) => (await Promise.all(f.map((x) => box(x.location, rgb)))).filter(Boolean) as { w: number; h: number }[]
  const wide = await find([32, 96, 192]), tall = await find([20, 160, 60]); assert.equal(wide.length, 1); assert.equal(tall.length, 1); assert.ok(Math.abs(wide[0].w / wide[0].h - 1600 / 900) < 0.03, JSON.stringify(wide)); assert.ok(Math.abs(tall[0].w / tall[0].h - 0.5) < 0.02, JSON.stringify(tall)); assert.ok(wide[0].w > 850 && tall[0].h > 600)
  assert.equal((await find([200, 20, 200])).length, 5); assert.equal((await find([250, 240, 0])).length, 0)
  const extra = await uploadImage(s, home, 'extra', await pic(1000, 1000, { r: 0, g: 200, b: 220 })); askChange(s, c, '', [{ id: extra.id, use: 'show' }]); const more = await drain(s); assert.deepEqual(more.map((j) => `${j.type} ${j.status}`), ['correct done', 'render done', 'review done'], more.map((j) => j.error).join())
  assert.equal((await Promise.all(files().map((x) => box(x.location, [0, 200, 220])))).filter(Boolean).length, 1)
})
test('Images: a reel shows the owner picture, a website carries it with a description', { timeout: 600_000 }, async () => {
  const s = fresh(), a = await uploadImage(s, home, 'shop front', await pic(1600, 900, { r: 32, g: 96, b: 192 }))
  TOOLS.create_production.run(s, { instruction: '12 second reel on how to use Claude Skills', platforms: ['tiktok'], images: [{ id: a.id, use: 'show' }] }); let jobs = await drain(s); assert.deepEqual(jobs.map((j) => `${j.type} ${j.status}`), ['produce done', 'direct done', 'render done', 'review done'], jobs.map((j) => j.error).join())
  const v = s.get("select location from asset_versions where kind='video'")!.location, shot = join(home, 'f.png'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1.5', '-i', v, '-frames:v', '1', shot]); const b = await box(shot, [32, 96, 192]); assert.ok(b && b.w > 800 && Math.abs(b.w / b.h - 16 / 9) < 0.08, JSON.stringify(b))
  TOOLS.create_production.run(s, { instruction: 'Landing page for our shop', images: [{ id: a.id, use: 'show', note: 'Our shop front' }] }); jobs = await drain(s); assert.ok(jobs.every((j) => j.status === 'done'), jobs.map((j) => j.error).join()); assert.match(readFileSync(s.get("select location from asset_versions where kind='site'")!.location, 'utf8'), /alt="Our shop front"/)
})
test('Library: every prompt is complete, the chosen style reaches the director in full and styles rotate', { skip: !existsSync(join(LIB, 'files')) && 'the private library is not in this copy' }, () => {
  const s = fresh(); ingestBundled(s); const l = library(s), codes = l.filter((x) => x.code); assert.equal(codes.length, 48); assert.ok(l.every((x) => x.complete)); assert.equal(references(s).length, 188)
  for (const f of readdirSync(join(LIB, 'drive'))) assert.ok(l.some((x) => x.text === readFileSync(join(LIB, 'drive', f), 'utf8').trim()), f)
  const c = createCampaign(s, 'A carousel for plumbers', { style: 'ST12' }), x = contextFor(s, c.campaign, 'director'), full = l.find((k) => k.code === 'ST12')!.text; assert.equal(c.brief.style, 'ST12'); assert.equal(x.skills[0].procedure[0], full); assert.ok(full.length > 13_000)
  assert.equal(chooseStyle(s, 'Use P04 for our soap', 'static')!.code, 'P04'); assert.throws(() => chooseStyle(s, '', 'reel', 'ST99'), /not in your library/)
  const lead = Array.from({ length: 4 }, () => createCampaign(s, 'A reel for a restaurant menu', { format: 'reel' }).brief.style); assert.ok(lead.every((x, i) => x && x !== lead[i - 1]) && new Set(lead).size > 1, lead.join()); assert.equal(matchReferences(s, 'copy R019', 'reel')[0].id, 'R019')
})
test('Calendar and access: a day keeps its images and style, and only the owner can upload', async () => {
  const s = fresh(); ingestBundled(s); const a = await uploadImage(s, home, 'x', await pic(900, 900, { r: 1, g: 2, b: 200 })), day = new Date(Date.now() + 9e8).toISOString().slice(0, 10)
  const r = importCalendar(s, 't', [{ Date: day, Topic: 'One', Format: 'Reel', Style: 'ST7', Images: [{ id: a.id, use: 'show', note: 'n' }] }, { Date: day, Topic: 'Two', Format: 'Reel', Images: [{ id: 'gone', use: 'show' }] }]); assert.equal(r.created, 1); assert.match(r.problems[0], /no longer/)
  const i = JSON.parse(s.get("select input from production_jobs where type='produce'")!.input); assert.deepEqual(i.images, [{ id: a.id, use: 'show', note: 'n' }]); assert.match(i.style, /^st7-/)
  const g = gateway(s, { service: 's'.repeat(32), owner: 'o'.repeat(32), web: LIB, data: home }); await new Promise<void>((k) => g.listen(0, '127.0.0.1', () => k())); const u = `http://127.0.0.1:${(g.address() as any).port}`, post = (t: string, p: string, b: any) => fetch(u + p, { method: 'POST', headers: { authorization: 'Bearer ' + t.repeat(32) }, body: JSON.stringify(b) })
  try { const b = { name: 'a.png', base64: await pic(900, 500, { r: 9, g: 9, b: 9 }) }; assert.equal((await post('s', '/api/images', b)).status, 403); const ok = await (await post('o', '/api/images', b)).json(); assert.equal(ok.width, 900); assert.equal((await post('o', '/api/jobs', { instruction: 'x', images: [{ id: 'bad', use: 'show' }] })).status, 422); assert.equal((await fetch(u + '/media/' + ok.checksum, { headers: { authorization: 'Bearer ' + 'o'.repeat(32) } })).headers.get('content-type'), 'image/jpeg') } finally { g.close() }
})
