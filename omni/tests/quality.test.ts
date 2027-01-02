// Pictures by default, a complete plan and automatic judging. Claude and the picture tools are simulated, so scores say nothing about real quality.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
const root = mkdtempSync(join(tmpdir(), 'tri-quality-')); process.env.TRI_DATA = root; process.env.PATH = join(import.meta.dirname, 'bin') + ':' + process.env.PATH; for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CODEX_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY']) delete process.env[k]
const { Store } = await import('../src/db.ts'), { authorize, pictureProvider, resume, route, seedProviders, suspend, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, requeue, runOne } = await import('../src/queue.ts'), { canGuide, createCampaign, interpret, planAssets, preflight } = await import('../src/director.ts'), { planProblems, motionPrompt } = await import('../src/engine.ts'), { trim } = await import('../src/critic.ts'), { uploadImage } = await import('../src/images.ts'), { pieces } = await import('../src/month.ts'), { ingest, fromClaude, CLAUDE_PACK } = await import('../src/skills.ts')
const lines = (f: string) => { try { return readFileSync(join(process.env.HOME!, f), 'utf8').trim().split('\n').filter(Boolean) } catch { return [] } }
// The simulated tools behave by the name of the home folder.
const open = (name: string, tools = ['codex-image']) => { process.env.HOME = join(root, name); mkdirSync(process.env.HOME, { recursive: true }); const s = new Store(); seedProviders(s); for (const p of ['claude-code', ...tools]) verify(s, p, 'test'); return s }
const drain = async (s: any, until?: string) => { const done: string[] = []; for (let j; done.length < 30 && (j = await runOne(s, handlers)); ) { done.push(`${j.type} ${j.status}`); if (j.type === until) break } return done }
const errors = (s: any) => s.all('select type,error from production_jobs where error is not null').map((x: any) => `${x.type}: ${x.error}`).join(' | ')
const REEL = 'Reinvent a bar of soap, a 14 second reel', CAROUSEL = '3-slide carousel about our soap', asks = () => lines('picture-calls.log').map((x) => JSON.parse(x) as { tool: string; args: string[]; input: string })

test('Quality: a reinvention reel is planned in full, made from one master and rendered from its frames, with nobody asked', { timeout: 300_000 }, async () => {
  const s = open('plan-loose'); enqueue(s, 'produce', { instruction: REEL, platforms: ['instagram'] }); const jobs = await drain(s)
  assert.deepEqual(jobs, ['produce done', 'direct done', ...Array(6).fill('image done'), 'render done', 'review done'], errors(s))
  // The first plan forgot the master picture. It went back by itself, with the reason.
  const asked = lines('claude-args.log').map((x) => JSON.parse(x)).filter((x) => x.who === 'director'); assert.equal(asked.length, 2); assert.match(asked[1].input, /does not start from its master picture/)
  const a = asks(); assert.equal(a.length, 6); assert.ok(a.every((x) => x.input.startsWith('$imagegen'))); const refs = a.filter((x) => x.args.includes('--image')); assert.equal(refs.length, 3); assert.ok(refs.every((x) => /Keep the product in them identical/.test(x.input) && /The product, exactly: silhouette/.test(x.input)))
  const p = JSON.parse(s.get('select plan from production_plans order by version desc')!.plan); assert.equal(p.brief.mode, 'FLAGSHIP'); assert.deepEqual(p.creative.scenes[4].images, ['use-a', 'use-b']); assert.equal(p.planScore, 96)
  const v = s.get("select location from asset_versions where kind='video'")!.location, frame = (t: number) => sharp(execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', v, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], { maxBuffer: 1e8 })).resize(108, 192).grayscale().raw().toBuffer(), [x, y] = await Promise.all([frame(7.2), frame(8.5)]); let d = 0; x.forEach((n, i) => { d += Math.abs(n - y[i]) }); assert.ok(d / x.length > 3, 'the end frame differs from the start frame')
  const view = pieces(s, s.get('select id from campaigns')!.id)[0] as any; assert.equal(view.pictures.length, 6); assert.match(view.shots[4].prompt, /^1.8 seconds, one continuous shot, 85mm/); assert.equal(s.get("select count(*) n from asset_versions where kind='candidate'")!.n, 6)
})
test('Quality: a weak plan and a weak picture are improved by themselves', { timeout: 200_000 }, async () => {
  const s = open('plan-weak pictures-weak'); enqueue(s, 'produce', { instruction: CAROUSEL, platforms: ['instagram'] }); assert.deepEqual(await drain(s, 'image'), ['produce done', 'direct done', 'image done'], errors(s))
  assert.equal(lines('claude-calls.log').filter((x) => x === 'director').length, 2); const a = asks(); assert.equal(a.length, 2); assert.match(a[1].input, /correct only this:\n- The shadow does not touch/); assert.ok(a[1].args.includes('--image'), 'the second try edits the first')
  assert.deepEqual(s.all("select quality_status q from asset_versions where kind='candidate' order by rowid").map((x) => x.q), ['failed', 'passed']); assert.deepEqual(JSON.parse(s.get("select params from asset_versions where kind='image'")!.params), { score: 96, tries: 2 })
})
test('Quality: a picture refused three times stops the piece, costs nothing more, and can be tried again', async () => {
  const s = open('pictures-refused'); enqueue(s, 'produce', { instruction: CAROUSEL, platforms: ['instagram'] }); assert.deepEqual(await drain(s), ['produce done', 'direct done', 'image blocked']); assert.equal(asks().length, 3); assert.match(errors(s), /refused 3 times.*cap changed shape/)
  assert.equal(s.get("select count(*) n from asset_versions where kind='image'")!.n, 0); assert.ok(!asks()[2].args.includes('--image'), 'the last try starts fresh')
  requeue(s, s.get("select id from production_jobs where type='image'")!.id); process.env.HOME = join(root, 'better'); mkdirSync(process.env.HOME, { recursive: true }); writeFileSync(join(process.env.HOME, 'picture-calls.log'), '{}\n{}\n{}\n'); assert.equal((await runOne(s, handlers))!.status, 'done'); assert.equal(asks().length, 4)
})
test('Quality: a plan below the floor never reaches the picture tool', async () => {
  const s = open('plan-refused'); enqueue(s, 'produce', { instruction: CAROUSEL, platforms: ['instagram'] }); assert.deepEqual(await drain(s), ['produce done', 'direct blocked']); assert.equal(asks().length, 0); assert.equal(lines('claude-calls.log').filter((x) => x === 'PLAN CRITIC').length, 3); assert.match(errors(s), /scored 70 and needs 90/)
})
test('Quality: a stopped picture job judges what it already made instead of paying for it again', async () => {
  const s = open('resume'); enqueue(s, 'produce', { instruction: CAROUSEL, platforms: ['instagram'] }); await drain(s, 'direct'); const real = process.env.PATH; suspend(s, 'claude-code', 'allowance exhausted')
  assert.equal((await runOne(s, handlers))!.status, 'paused'); assert.equal(asks().length, 1); resume(s, 'claude-code'); requeue(s, s.get("select id from production_jobs where type='image'")!.id); assert.equal((await runOne(s, handlers))!.status, 'done'); assert.equal(asks().length, 1); assert.equal(process.env.PATH, real)
})
test('Quality: a fault inside a picture makes that picture again, and everything that starts from it', async () => {
  const s = open('pictures-redo'); enqueue(s, 'produce', { instruction: REEL, platforms: ['instagram'] }); await drain(s, 'direct'); for (let i = 0; i < 6; i++) await runOne(s, handlers)
  const c = s.get('select id from campaigns')!.id; s.run("update production_jobs set status='done' where type='render'"); enqueue(s, 'correct', { campaign: c, round: 1, note: 'The base looks cheap' }, { campaign: c }); const j = await runOne(s, handlers); assert.deepEqual(JSON.parse(j!.output).redone.sort(), ['hero', 'master', 'use-a', 'use-b'], j!.error)
  for (let i = 0; i < 4; i++) assert.equal((await runOne(s, handlers))!.type, 'image'); assert.match(asks()[6].input, /The base looks like plastic/); assert.deepEqual(s.all("select asset_key k,max(version) v from asset_versions where kind='image' group by asset_key order by asset_key").map((x) => x.k.split('/')[1] + x.v), ['hero2', 'master2', 'old1', 'texture1', 'use-a2', 'use-b2'])
})
test('Quality: ChatGPT goes first, Gemini takes over at its limit, and a used-up allowance waits instead of making a plainer piece', async () => {
  const s = open('gemini', ['gemini-image', 'codex-image']); assert.equal(route(s, 'image')!.provider, 'codex-image'); suspend(s, 'codex-image', 'allowance exhausted'); assert.equal(route(s, 'image')!.provider, 'gemini-image')
  enqueue(s, 'produce', { instruction: CAROUSEL, platforms: ['instagram'] }); assert.deepEqual(await drain(s, 'image'), ['produce done', 'direct done', 'image done'], errors(s)); const [a] = asks(); assert.equal(a.tool, 'agy'); assert.ok(a.args.includes('--sandbox') && !a.args.some((x) => /skip-permissions/.test(x)))
  assert.throws(() => authorize(s, 'gemini-image', 'image', null, 0, { GEMINI_API_KEY: 'x' }), /Google API key/)
  suspend(s, 'gemini-image', 'allowance exhausted'); assert.equal(pictureProvider(s), 'later'); enqueue(s, 'produce', { instruction: 'A carousel about candles', platforms: ['instagram'] }); s.run("update production_jobs set status='done' where status='queued' and type<>'produce'"); assert.deepEqual(await drain(s), ['produce done', 'direct paused'])
  const none = open('none', []); assert.equal(pictureProvider(none), null); enqueue(none, 'produce', { instruction: CAROUSEL, platforms: ['instagram'] }); assert.deepEqual(await drain(none, 'direct'), ['produce done', 'direct done']); assert.equal(none.get("select count(*) n from system_events where kind='planned_without_pictures'")!.n, 1)
})
test('Quality: product photos guide the picture tool, the owner, the brand posts and the logo never do', async () => {
  const s = open('guides'), pic = async (n: string, r: number) => uploadImage(s, root, n, (await sharp({ create: { width: 900, height: 900, channels: 3, background: { r, g: 90, b: 120 } } }).png().toBuffer()).toString('base64')), jar = await pic('jar', 10), me = await pic('Daniela at work', 20)
  const own = (id: string, o = {}) => ({ key: 'own-1', asset: id, use: 'inspire' as const, note: '', name: s.get('select tags from asset_versions where id=?', id)!.tags, width: 900, height: 900, ...o }); assert.equal(canGuide(s, own(jar.id)), true); assert.equal(canGuide(s, own(me.id)), false); assert.equal(canGuide(s, own(jar.id, { note: 'this is me' })), false); assert.equal(canGuide(s, own(jar.id, { use: 'logo' })), false)
  s.run("update asset_versions set asset_key='brand/x' where id=?", me.id); s.run("update asset_versions set tags='Post' where id=?", me.id); assert.equal(canGuide(s, own(me.id)), false)
  enqueue(s, 'produce', { instruction: CAROUSEL, platforms: ['instagram'], images: [{ id: jar.id, use: 'inspire' }] }); await drain(s, 'image'); const a = asks(); assert.equal(a.length, 1, errors(s)); assert.ok(a[0].args.includes(s.get('select location from asset_versions where id=?', jar.id)!.location))
  const t = open('guides-me'), mine = await uploadImage(t, root, 'Daniela', (await sharp({ create: { width: 900, height: 900, channels: 3, background: '#335577' } }).png().toBuffer()).toString('base64')); enqueue(t, 'produce', { instruction: CAROUSEL, platforms: ['instagram'], images: [{ id: mine.id, use: 'inspire' }] }); assert.deepEqual(await drain(t), ['produce done', 'direct blocked']); assert.match(errors(t), /cannot guide an image tool/); assert.equal(asks().length, 0)
})
test('Quality: unfinished plans are refused with a clear reason, and pictures are cut, never stretched', async () => {
  const s = open('rules'), b = interpret('Reinvent soap, 14 second reel'), P = (c: any, a: any[] = []) => planProblems(b, c, planAssets(s, b, a), true).join(' | ')
  const bad = P({ scenes: [{ start: 0, end: 14 }], shots: [{ index: 0, start: 'ghost', end: 'b', lens: '12mm', move: 'spin' }, { index: 4 }] }, [{ key: '../x', description: 'zebra', synthetic: true }]); for (const w of ['missing whyDifferent', 'missing startFrame', 'lens must be', 'move must be', 'missing accept', 'unknown picture ghost', 'no scene 4', 'short picture key', 'missing question', 'missing silhouette', 'master must name', 'no shot tells the proof act']) assert.ok(bad.includes(w), w + ' in ' + bad)
  assert.match(P({ scenes: [{ start: 0, end: 14 }] }, [{ key: 'a', description: 'one', synthetic: true, from: ['b'] }, { key: 'b', description: 'two', synthetic: true, from: ['a'] }]), /circle/); assert.equal(preflight(b, {}, []).ok, false)
  assert.deepEqual([b.seconds, interpret('Reinvent a comb, reel').seconds, interpret('A cinematic commercial with a storyboard and a carousel adaptation').format, interpret('Rebrand a comb').mode], [14, 29, 'reel', 'SMART'])
  const f = join(root, 'in.png'), size = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 90, sigma: 30 } } }).png().toFile(f); await size(1024, 1536); let t = await trim(f, 1080, 1920, join(root, 'o.png')); assert.deepEqual([t.width, t.height, t.problems], [864, 1536, []]); await size(1536, 800); t = await trim(f, 1080, 1920, join(root, 'o.png')); assert.match(t.problems.join(), /Wrong shape.*Too small/)
  await sharp({ create: { width: 1080, height: 1920, channels: 3, background: '#FF6A00' } }).png().toFile(join(root, 'flat.png')); assert.match((await trim(join(root, 'flat.png'), 1080, 1920, join(root, 'flat-cut.png'))).problems.join(), /blank.*Orange covers 100%/); assert.match(motionPrompt({ lens: '35mm', move: 'push' }, 3), /^3 seconds/)
})
test('Quality: skills brought over from Claude advise, two at most, and never replace the lead style', () => {
  const s = open('pack'), d = join(root, 'packed'), f = join(d, CLAUDE_PACK); mkdirSync(d, { recursive: true }); execFileSync('python3', ['-I', '-c', "import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1],'w')\nfor i,w in enumerate(['hook','caption','thumbnail','storyboard']): z.writestr(f'{w}/SKILL.md', f'---\\nname: {w}-craft\\ndescription: carousel {w} soap\\n---\\n' + ' '.join(f'{w}{chr(97+n)}{w}' for n in range(20)) + ' carousel soap')", f])
  assert.equal(ingest(s, [f]).newSkills, 4); const c = createCampaign(s, 'A carousel about soap'); assert.equal(c.skills.filter((k) => fromClaude(s, k.id)).length, 2)
})
