// The paid video tool and the finished reel designs. LTX is simulated here: no test reaches the real service or spends money.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
const root = mkdtempSync(join(tmpdir(), 'tri-ltx-')); process.env.TRI_DATA = root; process.env.HOME = join(root, 'template'); mkdirSync(process.env.HOME); process.env.PATH = join(import.meta.dirname, 'bin') + ':' + process.env.PATH; for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CODEX_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'LTX_API_KEY']) delete process.env[k]
const { Store } = await import('../src/db.ts'), { authorize, seedProviders, verify, SpendBlocked } = await import('../src/governance.ts'), { ltxClip, ltxSpent, ltxState, paidSeconds, realMotion, wantsLtx } = await import('../src/ltx.ts'), { interpret } = await import('../src/director.ts'), { TEMPLATES, askedTemplate, templateProblems, templateRules } = await import('../src/templates.ts'), { cutOut } = await import('../src/images.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts')
const pic = async (n: string, color: string) => { const f = join(root, n + '.png'); await sharp({ create: { width: 540, height: 960, channels: 3, background: color } }).png().toFile(f); return f }
const video = join(root, 'made.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=270x480:r=25:d=6', '-pix_fmt', 'yuv420p', video])
const store = () => { const s = new Store(); seedProviders(s); return s }, env = { LTX_API_KEY: 'secret-key', LTX_MONTHLY_USD: '2' }, wait = async () => {}
// Answers like the documented service and keeps every call.
const service = (o: { fail?: boolean; order?: number } = {}) => { const calls: { url: string; init: any }[] = []; let polls = 0
  const net = async (url: string, init: any = {}) => { calls.push({ url, init }); const j = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status })
    if (url.endsWith('/v1/upload')) return j({ upload_url: 'https://up.example/x', storage_uri: 'ltx://f' + calls.length, required_headers: { 'x-a': '1' } })
    if (url === 'https://up.example/x') return new Response('')
    if (url.endsWith('/v2/image-to-video')) return o.order ? j({ error: 'bad secret-key' }, o.order) : j({ id: 'job1' }, 202)
    if (url.endsWith('/job1')) return ++polls === 1 ? new Response('', { status: 503 }) : polls === 2 ? j({ status: 'processing' }) : o.fail ? j({ status: 'failed', error: { type: 'content_filtered_error', message: 'no' } }) : j({ status: 'completed', result: { video_url: 'https://down.example/v' } })
    if (url === 'https://down.example/v') return new Response(readFileSync(video)); throw new Error('unexpected ' + url) }
  return { net, calls } }

test('LTX: a clip follows the documented order, is paid once, and is cut to the length of its scene', async () => {
  const s = store(), v = service(), dir = join(root, 'a'), x = { start: await pic('s', '#222'), end: await pic('e', '#888'), prompt: 'Slow push', seconds: 3 }, r = await ltxClip(s, 'c', x, dir, { net: v.net, env, wait })
  const order = v.calls.find((c) => c.url.endsWith('image-to-video'))!, body = JSON.parse(order.init.body); assert.equal(body.resolution, '1080x1920'); assert.equal(body.duration, 6); assert.equal(body.generate_audio, false); assert.match(body.image_uri, /^ltx:/); assert.match(body.last_frame_uri, /^ltx:/); assert.match(order.init.headers['Idempotency-Key'], /^tri-/)
  assert.ok(!v.calls.some((c) => c.url.includes('example') && c.init?.headers?.Authorization), 'the key only goes to LTX')
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', r.location]).toString()); assert.deepEqual([p.streams.length, p.streams[0].width, p.streams[0].height], [1, 1080, 1920]); assert.ok(Math.abs(+p.format.duration - 3) < 0.1)
  assert.equal(ltxSpent(s), 0.78); const n = v.calls.length; await ltxClip(s, 'c', x, dir, { net: v.net, env, wait }); assert.equal(v.calls.length, n, 'a finished clip is reused'); assert.equal(ltxSpent(s), 0.78)
})
test('LTX: nothing is ordered without a key, a limit and room under the limit', async () => {
  const x = { start: await pic('n', '#333'), prompt: 'x', seconds: 4 }
  for (const [e, why] of [[{ LTX_MONTHLY_USD: '5' }, /no LTX key/], [{ LTX_API_KEY: 'k' }, /no monthly limit/], [{ LTX_API_KEY: 'k', LTX_MONTHLY_USD: '0.5' }, /pass the monthly limit/], [{ ...env, LTX_MODEL: 'other' }, /LTX_MODEL must be/]] as const) { const s = store(), v = service(); await assert.rejects(ltxClip(s, 'c', x, join(root, 'b'), { net: v.net, env: e, wait }), (er: any) => er instanceof SpendBlocked && why.test(er.message)); assert.equal(v.calls.length, 0); assert.equal(ltxSpent(s), 0) }
  assert.throws(() => paidSeconds(11), /ten seconds/); assert.deepEqual([paidSeconds(2), paidSeconds(7), paidSeconds(10)], [6, 8, 10]); assert.throws(() => authorize(store(), 'ltx-video', 'video', 'c', 1), SpendBlocked); assert.deepEqual(ltxState(store(), {}), { key: false, limitUsd: 0, spentUsd: 0, ready: false })
})
test('LTX: a clip that fails leaves its scene to the free camera, and the key never reaches a message', async () => {
  const s = store(), start = await pic('f1', '#444'), end = await pic('f2', '#999'), shot = { start: 'a', end: 'b', lens: '85mm', move: 'push', startFrame: 's', endFrame: 'e', subjectMove: 'm', environment: 'n', physics: 'p', light: 'l', keep: 'k', negative: 'x' }
  const creative = { scenes: [{ start: 0, end: 3 }, { start: 3, end: 6, film: {} }, { start: 6, end: 9 }, { start: 9, end: 12 }], shots: [{ ...shot, index: 0 }, { ...shot, index: 1 }, { ...shot, index: 2, move: 'still' }, { ...shot, index: 3, end: undefined }] }, images = [{ asset_key: 'c/a', location: start }, { asset_key: 'c/b', location: end }]
  assert.equal((await realMotion(s, 'c', creative, images, join(root, 'd'), { net: service({ order: 401 }).net, env, wait })).size, 0); const why = s.all("select detail from system_events where kind='video_fell_back'").map((x) => x.detail).join(); assert.match(why, /401/); assert.doesNotMatch(why, /secret-key/)
  await assert.rejects(ltxClip(s, 'c', { start, prompt: 'z', seconds: 3 }, join(root, 'd'), { net: service({ fail: true }).net, env: { ...env, LTX_MONTHLY_USD: '9' }, wait }), /content_filtered_error/)
  assert.deepEqual([...(await realMotion(store(), 'c', creative, images, join(root, 'g'), { net: service().net, env, wait })).keys()], [0, 3])
  assert.equal((await realMotion(store(), 'c', creative, images, join(root, 'h'), { env: {}, wait })).size, 0)
  for (const [t, yes] of [['A reel about soap with LTX', true], ['Use the LTX camera', true], ['Reel without LTX', false], ["Don't use LTX here", false], ['What is LTX', false]] as const) assert.equal(wantsLtx(t), yes, t)
  assert.equal(interpret('Reinvent soap, reel, with LTX').motion, 'ltx'); assert.equal(interpret('Reinvent soap, reel').motion, undefined)
})
test('Templates: each design states what it needs, and a wrong plan is refused with the reason', () => {
  const b = interpret('Use the Moving Posters template for a reel on launching'); assert.equal(b.template, 'posters'); assert.equal(b.seconds, 9); assert.equal(askedTemplate('Posters about soap'), undefined); assert.match(templateRules(b, false), /The owner asked for this finished design/)
  const six = ['hourglass', 'key', 'box', 'light', 'stones', 'door'].map((o) => 'IDEA=' + o), ok = { id: 'posters', words: ['a', 'B'], pics: [], items: six }; assert.deepEqual(templateProblems(b, ok, new Set()), [])
  assert.match(templateProblems(b, { ...ok, items: ['X=cat', ...six.slice(1)] }, new Set()).join(), /no known object/); assert.match(templateProblems(b, { ...ok, words: ['a'] }, new Set()).join(), /words needs 2/); assert.match(templateProblems(b, { id: 'nope' }, new Set()).join(), /must be one of/); assert.match(templateProblems(b, { ...ok, id: 'menu' }, new Set()).join(), /asked for the posters/)
  const o = { ...interpret('A 9 second reel'), images: [{ key: 'own-1', use: 'show' }] } as any; assert.match(templateProblems(o, { id: 'founder', words: ['a', 'b', 'c', 'd'], pics: ['x', 'y'] }, new Set(['x', 'y'])).join(), /own photo.*must be in template pics/); assert.match(templateRules(o, true), /founder:/); assert.equal(templateRules(interpret('A 40 second reel'), true), '')
  const code = ['Templates', 'Cinema', 'Scenes'].map((f) => readFileSync(join(import.meta.dirname, `../workers/remotion/${f}.tsx`), 'utf8')).join(''); for (const id of Object.keys(TEMPLATES)) assert.match(code, new RegExp(`['\\s{]${id}'?(: \\w+|[,\\]])`), id)
})
test('Templates: an object is cut from a plain background, and a busy one is refused', async () => {
  const f = join(root, 'plain.png'); await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#d8d8d8"/><rect x="100" y="150" width="200" height="300" fill="#111"/><circle cx="200" cy="300" r="40" fill="#d8d8d8"/></svg>')).png().toFile(f)
  const { data, info } = await sharp(await cutOut(f)).raw().toBuffer({ resolveWithObject: true }); assert.ok(Math.abs(info.width - 200) < 6 && Math.abs(info.height - 300) < 6); assert.equal(data[(Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4 + 3], 255, 'a light part inside the object stays')
  const pale = join(root, 'pale.png'); await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#e4e4e4"/><stop offset="1" stop-color="#d2d2d2"/></linearGradient></defs><rect width="600" height="800" fill="url(#g)"/><rect x="150" y="200" width="300" height="400" fill="#e9e6da"/></svg>')).png().toFile(pale)
  const cream = await sharp(await cutOut(pale)).raw().toBuffer({ resolveWithObject: true }), whole = cream.data.filter((_, i) => i % 4 === 3 && cream.data[i] > 200).length; assert.ok(Math.abs(cream.info.width - 300) < 8 && Math.abs(cream.info.height - 400) < 8 && whole > 300 * 400 * 0.97, 'a pale object on a pale ground stays whole')
  const busy = join(root, 'busy.png'); await sharp(Buffer.from(Array.from({ length: 300 * 300 * 3 }, (_, i) => (i * 7919) % 256)), { raw: { width: 300, height: 300, channels: 3 } }).png().toFile(busy); await assert.rejects(cutOut(busy), /no plain background/)
})
test('Templates: a reel asked for by its design is planned, rendered and reviewed', { timeout: 200_000 }, async () => {
  const s = store(); verify(s, 'claude-code', 'test'); enqueue(s, 'produce', { instruction: 'Use the Moving Posters template for a 6 second reel on launching', platforms: ['instagram'] }); const done: string[] = []; for (let j; done.length < 6 && (j = await runOne(s, handlers)); ) done.push(`${j.type} ${j.status}`)
  assert.deepEqual(done, ['produce done', 'direct done', 'render done', 'review done'], JSON.stringify(s.all('select error from production_jobs where error is not null'))); assert.ok(readdirSync(join(root, 'work')).length)
  const c = s.get('select id from campaigns')!.id; enqueue(s, 'correct', { campaign: c, round: 1, note: 'Say six small rules' }, { campaign: c }); assert.equal((await runOne(s, handlers))!.status, 'done', JSON.stringify(s.all('select error from production_jobs where error is not null'))); assert.equal(JSON.parse(s.get('select plan from production_plans order by version desc')!.plan).creative.template.words[1], 'SIX SMALL RULES')
})
