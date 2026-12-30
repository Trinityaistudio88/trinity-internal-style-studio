// Skill packs and Instagram research: locked text, own slots, measured standouts, no copying, and a key that never leaks.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
const home = mkdtempSync(join(tmpdir(), 'tri-res-')); mkdirSync(join(home, 'bin')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(home, 'bin') + ':' + process.env.PATH }); delete process.env.ANTHROPIC_API_KEY
const answer = (x: unknown) => { writeFileSync(join(home, 'bin', 'claude'), `#!/usr/bin/env node\nconst i=require('fs').readFileSync(0,'utf8');require('fs').writeFileSync(${JSON.stringify(join(home, 'args.json'))},JSON.stringify({a:process.argv,i,env:Object.keys(process.env)}));process.stdout.write(${JSON.stringify(JSON.stringify({ is_error: false, usage: {}, structured_output: x }))})`); chmodSync(join(home, 'bin', 'claude'), 0o755) }
const { Store } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), packs = await import('../src/packs.ts'), R = await import('../src/research.ts'), { ingestBundled, library, search, select } = await import('../src/skills.ts'), { createCampaign, contextFor } = await import('../src/director.ts'), { runOne } = await import('../src/queue.ts'), { handlers } = await import('../src/handlers.ts'), { gateway } = await import('../src/gateway.ts'), { seedBrain, setControl } = await import('../src/brain.ts')
const fresh = () => { const s = new Store(); seedProviders(s); verify(s, 'claude-code', 'test'); seedBrain(s); return s }
const skill = (d: string, n: string, body = 'Open with the strongest true detail.') => { mkdirSync(join(d, n, 'references'), { recursive: true }); writeFileSync(join(d, n, 'SKILL.md'), `---\nname: ${n}\ndescription: 'Use to write the ${n}. It''s short.'\nlicense: MIT\n---\n\n# ${n}\n\n${body}\n`); writeFileSync(join(d, n, 'references', 'more.md'), 'More about it.') }
const pack = (d: string, id = 'social') => { const f = packs.readPack(d); return { p: { id, name: id, repo: 'x/y', commit: 'a'.repeat(40), root: 'skills', licence: 'MIT', digest: packs.digestOf(f) }, f } }
const names = ['hook-writer', 'scripting-and-storyboarding', 'carousel-writer', 'before-after-and-transformation', 'viral-reverse-engineering', 'podcast-and-audiograms']
test('Skills: only the tested text is accepted, links and scripts are ignored, and a second import changes nothing', () => {
  const s = fresh(), d = mkdtempSync(join(tmpdir(), 'pk-')); for (const n of names) skill(d, n); mkdirSync(join(d, 'evil')); symlinkSync('/etc/passwd', join(d, 'evil', 'SKILL.md')); writeFileSync(join(d, 'hook-writer', 'run.sh'), 'exit 1')
  const { p, f } = pack(d); assert.equal(f.length, 6); assert.throws(() => packs.importPack(s, { ...p, digest: 'other' }, f), /not the version that was tested/); assert.equal(packs.techniques(s).length, 0)
  assert.equal(packs.importPack(s, p, f).added, 6); assert.equal(packs.importPack(s, p, f).same, 6); const h = packs.techniques(s).find((x) => x.id === 'cs-social-hook-writer')!; assert.equal(h.description, "Use to write the hook-writer. It's short."); assert.match(h.source, /x\/y@aaaaaaa, MIT/)
  skill(d, 'hook-writer', 'New text.'); const b = pack(d); assert.equal(packs.importPack(s, b.p, b.f).updated, 1); assert.equal(s.get("select current_version v from skills where id='cs-social-hook-writer'")!.v, 2)
})
test('Skills: the download reads a pack and refuses a changed one', async () => {
  const src = mkdtempSync(join(tmpdir(), 'src-')); mkdirSync(join(src, 'y-1', 'skills'), { recursive: true }); for (const n of names) skill(join(src, 'y-1', 'skills'), n); const { p } = pack(join(src, 'y-1', 'skills')); execFileSync('tar', ['-czf', join(src, 'a.tgz'), '-C', src, 'y-1'])
  let asked = ''; const get = (async (u: string) => { asked = u; return new Response(readFileSync(join(src, 'a.tgz'))) }) as any, s = fresh(); assert.equal((await packs.installPacks(s, [p], get))[0].added, 6); assert.equal(asked, `https://codeload.github.com/x/y/tar.gz/${'a'.repeat(40)}`)
  await assert.rejects(packs.installPacks(fresh(), [{ ...p, digest: 'z' }], get), /tested/); await assert.rejects(packs.installPacks(s, [p], (async () => new Response('', { status: 404 })) as any), /answered 404/)
  assert.equal(packs.PACKS.length, 4); assert.ok(packs.PACKS.every((x) => /^[0-9a-f]{40}$/.test(x.commit) && /^[0-9a-f]{64}$/.test(x.digest)))
})
test('Skills: they help beside the Trinity styles and never replace one', () => {
  const plain = fresh(), s = fresh(), d = mkdtempSync(join(tmpdir(), 'pk-')); for (const n of names) skill(d, n); ingestBundled(plain); ingestBundled(s); const { p, f } = pack(d); packs.importPack(s, p, f)
  assert.equal(library(s).length, library(plain).length); for (const [q, t] of [['A carousel about five hooks', 'carousel'], ['Reinvent honey as single spoons', 'reel']] as const) assert.deepEqual(select(s, q, t, 5), select(plain, q, t, 5)); assert.ok(search(s, 'hook writer', { packs: true }).some((x) => x.id === 'cs-social-hook-writer'))
  const c = createCampaign(s, 'Reinvent honey as single spoons', { format: 'reel' }); assert.equal(c.brief.style, 'ST40'); const x = contextFor(s, c.campaign, 'director'); assert.deepEqual(x.techniques.map((k: any) => k.name), ['Before after and transformation', 'Hook writer', 'Scripting and storyboarding']); assert.match(x.techniques[1].advice, /strongest true detail/); assert.ok(!x.skills.some((k: any) => k.id.startsWith('cs-'))); assert.equal(packs.techniques(s).find((k) => /Hook/.test(k.name))!.used, 1)
  assert.equal(packs.pickTechniques(s, 'A post, use the podcast and audiograms skill', 'static')[0].why, 'You named this skill'); assert.deepEqual(contextFor(plain, createCampaign(plain, 'Reinvent soap', { format: 'reel' }).campaign, 'director').techniques, [])
})
const T0 = Date.now(), jpg = await sharp({ create: { width: 1600, height: 2000, channels: 3, background: '#a60' } }).jpeg().toBuffer(), KEY = 'EAAsecretkey123'
const media = (who: string, n: number, likes: number | undefined, more: any = {}) => ({ id: `${who}${n}`, caption: `Caption ${who} ${n}`, like_count: likes, comments_count: 10, timestamp: new Date(T0 - (n + 2) * 864e5).toISOString(), media_type: 'IMAGE', permalink: `https://www.instagram.com/p/${who}${n}/`, media_url: 'https://scontent.cdninstagram.com/x.jpg', ...more })
const fake = (o: { reject?: string; seen?: string[]; old?: boolean } = {}) => (async (u: any, q: any) => {
  const url = decodeURIComponent(String(u)).replace(/\+/g, ' '); o.seen?.push(url); if (url.includes('cdninstagram')) return new Response(jpg, { headers: { 'content-type': 'image/jpeg' } })
  assert.equal(q.headers.authorization, 'Bearer ' + KEY); assert.ok(!url.includes(KEY)); const bad = (code: number, message: string) => Response.json({ error: { code, message } }, { status: 400 })
  if (o.reject) return bad(190, `Token ${KEY} expired`); if (o.old && url.includes('view_count')) return bad(100, 'Tried accessing nonexisting field (view_count)')
  if (url.includes('ig_hashtag_search')) return bad(10, 'Application does not have permission'); const who = url.match(/username\((.+?)\)/)?.[1]; if (who === 'private') return bad(110, 'The user cannot be found')
  return Response.json({ business_discovery: { followers_count: 5, media: { data: who === 'few' ? [media('few', 1, 5)] : [900, 100, 110, 90, 100, 105, 95].map((l, n) => media(who!, n, l)) } } })
}) as any
test('Research: names are cleaned, and anything else is refused', () => {
  const s = fresh(); assert.deepEqual(R.setWatch(s, { accounts: '@Good.One, https://www.instagram.com/two_/?hl=en\ngood.one', hashtags: '#Design packaging' }), { accounts: ['good.one', 'two_'], hashtags: ['design', 'packaging'] })
  assert.throws(() => R.setWatch(s, { accounts: 'a){id}' }), /not an account/); assert.throws(() => R.setWatch(s, { accounts: 'https://www.instagram.com/reel/abc/' }), /not an account/); assert.throws(() => R.setWatch(s, { accounts: Array.from({ length: 31 }, (_, i) => 'a' + i) }), /at most 30/)
})
test('Research: better than usual is counted, hidden likes and young posts are left out', () => {
  const P = (l: number | null, d = 5) => ({ permalink: 'x' + Math.random(), kind: 'post', caption: '', posted: new Date(T0 - d * 864e5).toISOString(), likes: l, comments: 0, views: null, picture: null })
  const r = R.rate([P(300), P(100), P(100), P(100), P(100), P(100), P(null), P(9999, 0.5)], T0); assert.equal(r.length, 6); assert.equal(r[0].ratio, 3); assert.equal(R.rate([P(1), P(2)], T0).length, 0)
})
test('Research: a run finds the standout, Claude studies its picture, and the owner plans the idea', async () => {
  const s = fresh(), seen: string[] = []; R.setWatch(s, { accounts: 'maker few private', hashtags: 'design' }); const m = new R.Meta(KEY, '17', fake({ seen, old: true })), r = await R.runResearch(s, m, home)
  assert.equal(r.standouts, 1); assert.equal(r.studying, 1); assert.match(r.notes['@private'], /personal account/); assert.match(r.notes['@few'], /Too few/); assert.match(r.notes['#design'], /not allowed/); assert.equal(readdirSync(R.pictures(home)).length, 1); assert.equal((await sharp(join(R.pictures(home), readdirSync(R.pictures(home))[0])).metadata()).width, 900)
  assert.equal((await R.runResearch(s, m, home)).studying, 0) // the same post is never studied twice
  const idea = { series: 'S01', format: 'static', topic: 'Tea sheets that melt', hook: 'No bag, no string', prompt: 'A thin sheet of tea melts over ice.', cta: '', why: 'A small surprise', from: [1] }
  answer({ patterns: [{ post: 1, mechanism: 'One odd detail', visual: 'Warm light', transfer: 'One odd detail on a new object' }], ideas: [idea, { ...idea, hook: 'Again' }] }); assert.equal((await runOne(s, handlers))!.status, 'done')
  const call = JSON.parse(readFileSync(join(home, 'args.json'), 'utf8')); assert.match(call.i, /"timesUsual":9\.\d*|"timesUsual":8\.\d*/); assert.ok(call.a.includes(R.pictures(home))); assert.equal(call.a[call.a.indexOf('--allowedTools') + 1], 'Read'); assert.ok(!JSON.stringify(call).includes(KEY)); assert.ok(!call.env.includes('META_TOKEN')); assert.equal(readdirSync(R.pictures(home)).length, 0)
  const v = R.researchView(s, true); assert.equal(v.ideas.length, 1); assert.equal(v.ideas[0].from[0], 'https://www.instagram.com/p/maker0/'); assert.equal(v.posts.find((x) => x.study)!.study.mechanism, 'One odd detail'); assert.equal(s.get('select count(*) n from content_calendar')!.n, 0)
  const u = R.useIdea(s, { id: v.ideas[0].id, action: 'plan' }); assert.equal(u.planned, R.openDay(new Store())); assert.equal(s.get("select status from content_calendar where source='research'")!.status, 'PLANNED'); assert.throws(() => R.useIdea(s, { id: v.ideas[0].id }), /already used/); assert.equal(s.get("select count(*) n from production_jobs where type='produce'")!.n, 0)
})
test('Research: an expired key stops the run, says what to do and never shows the key', async () => {
  const s = fresh(), seen: string[] = []; R.setWatch(s, { accounts: 'one two' }); const r = await R.runResearch(s, new R.Meta(KEY, '17', fake({ reject: 'x', seen })), home); assert.match(r.stopped!, /Connect Instagram again/); assert.equal(seen.length, 1); assert.ok(!JSON.stringify([r, s.all('select * from system_events'), s.all('select * from studio_settings')]).includes(KEY)); assert.throws(() => new R.Meta(KEY, 'me/../x'), /number/)
})
test('Research: web trends work without Instagram and keep only dated pages', async () => {
  const s = fresh(), x = { format: 'reel', mechanism: 'm', visual: 'v', transfer: 't', title: 'Report', url: 'https://example.org/r', published: new Date().toISOString().slice(0, 10) }; answer({ items: [x, { ...x, url: 'https://example.org/old', published: '2020-01-01' }, { ...x, url: 'https://example.org/no', published: 'unknown' }] })
  const { enqueue } = await import('../src/queue.ts'); enqueue(s, 'trends', {}); assert.deepEqual(JSON.parse((await runOne(s, handlers))!.output), { found: 1 }); assert.equal(R.patterns(s)[0].from, 'web')
})
test('Research: only the owner can change it, and it waits politely when Instagram is not connected', async () => {
  const s = fresh(), g = gateway(s, { service: 's'.repeat(32), owner: 'o'.repeat(32), web: home, data: home }); await new Promise<void>((k) => g.listen(0, '127.0.0.1', () => k())); const u = `http://127.0.0.1:${(g.address() as any).port}`, call = (t: string, p: string, b?: any) => fetch(u + p, { method: b ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + t.repeat(32) }, ...(b ? { body: JSON.stringify(b) } : {}) })
  try { assert.equal((await call('s', '/api/research/watch', { accounts: 'a' })).status, 403); assert.equal((await call('o', '/api/research/watch', { accounts: 'maker' })).status, 200); assert.equal((await call('o', '/api/research/run', {})).status, 409); const v = await (await call('s', '/api/research')).json() as any; assert.deepEqual([v.connected, v.watch.accounts], [false, ['maker']]); assert.deepEqual(await (await call('s', '/api/techniques')).json(), []) } finally { g.close() }
  setControl(s, { production: 'paused' }); const seen: string[] = [], t = R.startResearch(s, new R.Meta(KEY, '17', fake({ seen })), home, 1e6); clearInterval(t); assert.equal(seen.length, 0); assert.ok(existsSync(home))
})
