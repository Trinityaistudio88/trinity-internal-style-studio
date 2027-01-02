// The monthly limit, and what happens when a plan rests. Every service is simulated, so tests spend nothing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { askClaude, fits, generateImage, type Exec } from '../src/adapters.ts'
import { MONTHLY_MAX_USD, ask, connected, estimate, helpers, keysFrom, readPrices, refreshPrices, managerView, rules, serveOne, setRules, spent, startPaid, usable, type Service } from '../src/budget.ts'
import { Store } from '../src/db.ts'
import { createCampaign } from '../src/director.ts'
import { AllowanceExhausted, authorize, seedProviders, suspend, verify } from '../src/governance.ts'
import { liveShots } from '../src/handlers.ts'
import { control, seedBrain } from '../src/brain.ts'
delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY; delete process.env.CODEX_API_KEY
const ENV = { LTX_API_KEY: 'ltx-secret', GEMINI_API_KEY: 'gem-secret', RELAY_API_KEY: 'rel-secret', RELAY_MODEL: 'small', RELAY_PRICE_IN: '1', RELAY_PRICE_OUT: '2' }, K = keysFrom(ENV)
const off = (async () => { throw new Error('no network in tests') }) as unknown as typeof fetch
const setup = async (env: Record<string, string> = ENV) => {
  const d = mkdtempSync(join(tmpdir(), 'tri-pay-')), s = new Store(join(d, 't.db')); seedProviders(s); seedBrain(s); clearInterval(startPaid(s, env as any, d, 1e9, off))
  mkdirSync(join(d, 'media')); const pic = join(d, 'media', 'p.png'); await sharp({ create: { width: 90, height: 160, channels: 3, background: '#a52' } }).png().toFile(pic); return { s, d, pic }
}
const res = (body: any, status = 200) => new Response(Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body), { status })
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(50)])
const ltx = (o: { status?: string; error?: any; post?: number } = {}) => { const sent: any[] = []; return { sent, http: (async (u: any, r: any = {}) => { sent.push({ u: String(u), ...r }); if (r.method === 'POST') return o.post ? res({ error: { message: 'no ltx-secret' } }, o.post) : res({ id: 'job1' }, 202); return /googleapis/.test(String(u)) ? res(MP4) : res(o.status === 'failed' ? { status: 'failed', error: o.error } : { status: 'completed', result: { video_url: 'https://storage.googleapis.com/v.mp4' } }) }) as typeof fetch } }
// Runs the worker's request and the gateway's answer side by side, as they do on the server.
const both = async (s: Store, d: string, p: Service, input: any, http: typeof fetch) => { const a = ask(s, p, null, input, { every: 5 }); await serveOne(s, K, d, { http, pause: 1 }); return a }
const clip = (pic: string, n = 0) => ({ image: pic, prompt: 'honey falls ' + n, model: 'ltx-2-5-fast', seconds: 6 })

test('Limit: a clip is made once, costs what it should and is never paid for twice', async () => {
  const { s, d, pic } = await setup(), f = ltx(), a = await both(s, d, 'ltx-video', clip(pic), f.http); assert.ok(existsSync(a!.file)); assert.equal(spent(s), 0.78)
  const body = JSON.parse(f.sent[0].body); assert.equal(body.generate_audio, false); assert.equal(body.resolution, '1080x1920'); assert.match(f.sent[0].headers['idempotency-key'], /^paid_/)
  assert.deepEqual(await ask(s, 'ltx-video', null, clip(pic)), a); assert.equal(f.sent.filter((x) => x.method === 'POST').length, 1); assert.equal(spent(s), 0.78)
  assert.equal(s.get("select sum(cost_usd) n from spending_ledger where provider='ltx-video'")!.n, 0.78)
})
test('Limit: spending stops before the limit is passed, and nothing is sent', async () => {
  const { s, d, pic } = await setup(), f = ltx(); setRules(s, { limit: 2 }); for (const n of [1, 2]) await both(s, d, 'ltx-video', clip(pic, n), f.http); assert.equal(spent(s), 1.56); const sent = f.sent.length
  assert.equal(await both(s, d, 'ltx-video', clip(pic, 3), f.http), null); assert.equal(f.sent.length, sent); assert.equal(spent(s), 1.56); assert.match(s.get("select error from paid_calls where status='refused'")!.error, /limit of \$2 would be passed/)
  assert.throws(() => setRules(s, { limit: MONTHLY_MAX_USD + 1 }), /\$0 to \$25/); assert.throws(() => setRules(s, { limit: 'lots' })); setRules(s, { limit: 0 }); assert.equal(usable(s, 'ltx-video'), false)
})
test('Limit: requests at the same moment cannot pass it together', async () => {
  const { s, d, pic } = await setup(); setRules(s, { limit: 1 }); const f = ltx(), a = ask(s, 'ltx-video', null, clip(pic, 1), { every: 5 }), b = ask(s, 'ltx-video', null, clip(pic, 2), { every: 5 })
  await Promise.all([serveOne(s, K, d, { http: f.http, pause: 1 }), serveOne(s, K, d, { http: f.http, pause: 1 })]); assert.equal([await a, await b].filter(Boolean).length, 1); assert.equal(spent(s), 0.78)
})
test('Limit: a refused request is free, an unclear one counts as spent, and no key is ever written down', async () => {
  const { s, d, pic } = await setup(); assert.equal(await both(s, d, 'ltx-video', clip(pic, 1), ltx({ post: 402 }).http), null); assert.equal(spent(s), 0)
  assert.equal(await both(s, d, 'ltx-video', clip(pic, 2), ltx({ post: 500 }).http), null); assert.equal(spent(s), 0.78)
  assert.equal(await both(s, d, 'ltx-video', clip(pic, 3), ltx({ status: 'failed', error: { type: 'content_filtered_error', message: 'no' } }).http), null); assert.equal(spent(s), 1.56)
  s.db.exec('pragma wal_checkpoint(truncate)'); assert.ok(!/ltx-secret|gem-secret|rel-secret/.test(readFileSync(join(d, 't.db'), 'latin1')))
})
test('Limit: after a restart a clip is picked up again without a second charge; other open requests count as spent', async () => {
  const { s, d, pic } = await setup(), f = ltx(), a = ask(s, 'ltx-video', null, clip(pic), { every: 5 }); s.run("update paid_calls set status='running',reserved_usd=0.78,external_id='job1'")
  s.insert('paid_calls', { id: 'g', provider: 'gemini-api', input: {}, status: 'running', month: s.get('select month from paid_calls')!.month, reserved_usd: 0.15, created_at: 'x', updated_at: 'x' })
  clearInterval(startPaid(s, ENV as any, d, 1e9, off)); await serveOne(s, K, d, { http: f.http, pause: 1 }); assert.ok((await a)!.file); assert.equal(f.sent.filter((x) => x.method === 'POST').length, 0); assert.equal(spent(s), 0.93)
})
test('Limit: a service without a key or a price, or switched off, never runs; OpenAI is not in the list', async () => {
  const { s, d, pic } = await setup({ RELAY_API_KEY: 'k', RELAY_MODEL: 'm' }); assert.deepEqual(connected(s), { 'ltx-video': false, 'gemini-api': false, relaymodels: false, neokens: false }); assert.equal(await ask(s, 'ltx-video', null, clip(pic)), null)
  const y = await setup(); setRules(y.s, { on: { 'ltx-video': false } }); assert.equal(await ask(y.s, 'ltx-video', null, clip(y.pic)), null); assert.throws(() => setRules(y.s, { on: { 'openai-api': true } }), /Unknown/); assert.equal(rules(y.s).on.relaymodels, true)
  assert.throws(() => authorize(y.s, 'openai-api', 'image', null)); assert.equal(keysFrom({ NEOKENS_API_KEY: 'k', NEOKENS_MODEL: 'm', NEOKENS_PRICE_IN: '1', NEOKENS_PRICE_OUT: '1', NEOKENS_BASE_URL: 'http://plain.example' }).text.neokens, undefined)
  assert.equal(await both(y.s, y.d, 'gemini-api', { prompt: 'x', width: 1080, height: 1350, references: ['/etc/hostname'] }, (async () => { throw new Error('must not be called') }) as any), null); assert.equal(spent(y.s), 0)
})
test('Pictures: Gemini steps in only while ChatGPT rests, and its real cost is counted', async () => {
  const { s, d, pic } = await setup(), out = join(d, 'work'); let sent: any; const png = (await sharp({ create: { width: 90, height: 160, channels: 3, background: '#111' } }).jpeg().toBuffer()).toString('base64')
  const http = (async (u: any, r: any) => { sent = { u: String(u), ...r }; return res({ candidates: [{ content: { parts: [{ inlineData: { data: png } }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 1680, candidatesTokensDetails: [{ modality: 'IMAGE', tokenCount: 1680 }] } }) }) as typeof fetch, brief = { prompt: 'a jar', width: 1080, height: 1920, references: [pic] }
  await assert.rejects(generateImage(s, 'c', brief, out)); assert.equal(s.get('select count(*) n from paid_calls')!.n, 0) // not signed in: nothing is spent
  verify(s, 'codex-image', 't'); mkdirSync(out); const c = createCampaign(s, 'a reel about honey').campaign, limit: Exec = async () => ({ code: 1, stdout: '', stderr: 'usage limit reached' }), t = setInterval(() => void serveOne(s, K, d, { http }), 20)
  const g = await generateImage(s, c, brief, out, limit); clearInterval(t); assert.equal(g.provider, 'gemini-api'); assert.ok(existsSync(g.file)); assert.equal(JSON.parse(sent.body).generationConfig.imageConfig.aspectRatio, '9:16'); assert.equal(sent.headers['x-goog-api-key'], 'gem-secret'); assert.ok(!sent.u.includes('gem-secret')); assert.equal(spent(s), 0.1013)
})
test('Words: a helper answers only small text jobs while Claude rests, and only in the right shape', async () => {
  const { s, d } = await setup(), shape = { type: 'object', properties: { ideas: { type: 'array', items: { type: 'string' } } }, required: ['ideas'] }; verify(s, 'claude-code', 't'); let reply = '{"ideas":["one"]}', n = 0
  const http = (async () => { n++; return res({ choices: [{ message: { content: reply } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } }) }) as unknown as typeof fetch, limit: Exec = async () => ({ code: 1, stdout: JSON.stringify({ is_error: true, result: 'usage limit reached' }), stderr: '' }), t = setInterval(() => void serveOne(s, K, d, { http }), 20)
  await assert.rejects(askClaude(s, null, 'a', 'review', shape, limit, { task: 'final review' }), AllowanceExhausted); assert.equal(n, 0)
  assert.deepEqual(await askClaude(s, null, 'a', 'b', shape, limit, { backup: true }), { ideas: ['one'] }); assert.equal(spent(s), 0.002)
  reply = '{"ideas":"no"}'; await assert.rejects(askClaude(s, null, 'a', 'c', shape, limit, { backup: true }), AllowanceExhausted); await assert.rejects(askClaude(s, null, 'a', 'x'.repeat(25_000), shape, limit, { backup: true }), AllowanceExhausted); clearInterval(t); assert.equal(n, 2)
  assert.ok(!fits({ a: 1.5 }, { type: 'object', properties: { a: { type: 'integer' } } }))
})
test('Claude: each call loads only its own tools, and tokens are counted by job and by post', async () => {
  const { s } = await setup(); verify(s, 'claude-code', 't'); const c = createCampaign(s, 'a post about tea').campaign; let args: string[] = []
  const run: Exec = async (_c, a) => { args = a; return { code: 0, stderr: '', stdout: JSON.stringify({ structured_output: { ok: 1 }, usage: { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 900, output_tokens: 20 } }) } }
  await askClaude(s, c, 's', 'p', {}, run, { task: 'picture check' }); assert.equal(args[args.indexOf('--tools') + 1], 'Read'); assert.ok(args.includes('--strict-mcp-config'))
  const v = managerView(s); assert.deepEqual({ ...v.tokens[0] }, { operation: 'picture check', calls: 1, fresh: 105, cached: 900, written: 20 }); assert.equal(v.pieces[0].tokens, 125)
})
test('Live shots: a shot is used only with the exact picture it was made from', async () => {
  const { s } = await setup(), add = (id: string, key: string, refs: string[] = []) => s.insert('asset_versions', { id, asset_key: key, version: 1, kind: 'x', provider: 'x', reference_ids: refs, params: {}, quality_status: 'passed', approval_status: 'pending', usage_rights: 'own', checksum: id, location: '/m/' + id, usage_count: 0, tags: '', invalidated: false, created_at: 'x' })
  add('p1', 'c/jar'); add('m1', 'c/motion/jar', ['p1']); const sc = [{ start: 0, end: 5, images: ['jar'], motion: { prompt: 'x' } }]; assert.equal(liveShots(s, 'c', sc)[0].live, '/m/m1')
  assert.equal(liveShots(s, 'c', [{ ...sc[0], end: 9 }])[0].live, undefined); s.run("update asset_versions set invalidated=1 where id='p1'"); s.run("update asset_versions set asset_key='old' where id='p1'"); add('p2', 'c/jar'); assert.equal(liveShots(s, 'c', sc)[0].live, undefined)
})
test('Limit: the emergency stop also stops paid requests', async () => {
  const { s, d, pic } = await setup(); s.run("insert or replace into studio_settings (id,value,updated_at) values ('control','{\"production\":\"paused\"}','x')"); assert.notEqual(control(s).production, 'on')
  const t = startPaid(s, ENV as any, d, 5, off); void ask(s, 'ltx-video', null, clip(pic), { every: 5, wait: 60 }); await new Promise((r) => setTimeout(r, 80)); clearInterval(t); assert.equal(s.get('select status from paid_calls')!.status !== 'running' && spent(s), 0); assert.ok(estimate('ltx-video', clip(pic), K) === 0.78)
})
test('Words: the manager picks the best value of every priced model, moves on when one fails, and rests a bad one', async () => {
  const E2 = { RELAY_API_KEY: 'r', RELAY_MODELS: 'dear=5/25,cheap=0.1/0.4,noprice,free=0/0', NEOKENS_API_KEY: 'n', NEOKENS_BASE_URL: 'https://n.example/v1', NEOKENS_MODELS: 'middle=0.5/2' }, k = keysFrom(E2), { s, d } = await setup(E2); verify(s, 'claude-code', 't'); suspend(s, 'claude-code', 'allowance exhausted')
  assert.deepEqual(helpers(s, 1000).map((x) => x.model), ['cheap', 'middle', 'dear']); const used: string[] = [], http = (async (_u: any, r: any) => { const m = JSON.parse(r.body).model; used.push(m); return res({ choices: [{ message: { content: m === 'cheap' ? '{"no":1}' : '{"word":"ok"}' } }], usage: { prompt_tokens: 100, completion_tokens: 10 } }) }) as typeof fetch, t = setInterval(() => void serveOne(s, k, d, { http }), 10)
  const shape = { type: 'object', properties: { word: { type: 'string' } }, required: ['word'] }; for (const n of [1, 2, 3, 4]) assert.deepEqual(await askClaude(s, null, 'a', 'b' + n, shape, undefined, { backup: true }), { word: 'ok' }); clearInterval(t)
  assert.equal(used[0], 'cheap'); assert.ok(used.filter((x) => x === 'cheap').length <= 3); assert.equal(used.at(-1), 'middle'); assert.ok(!helpers(s, 1000).some((x) => x.model === 'cheap' && x.usd < helpers(s, 1000)[0].usd)); setRules(s, { on: { neokens: false } }); assert.ok(!helpers(s, 1000).some((x) => x.provider === 'neokens'))
})
test('Prices: both public lists are read, only this key\'s text models are kept, and a job gets a model strong enough for it', async () => {
  const relay = 'claude-haiku-5-5 | Haiku | — | text | text | ×1.3 | no | x | y\nhy4.1-flash | Hy | — | text | text | ×0.001 | no | x | y\ngpt-4o-transcribe | T | 16K | audio | text | ×1 | no | x | y\ngpt-6-luna | L | 1M | text+image | text | ×0.25 | r | x | y\nnot-mine | N | — | text | text | ×0.3 | no | x | y'
  const neo = '| Model | API ID | Usage | NEOKENS PRO |\n| --- | --- | ---: | ---: |\n| Claude Haiku 5.5 | claude-haiku-5-5 | 1.3× | $0.13 | $0.078 |\n| GLM Uncensored | glm-uncensored | 59.85× | $5.985 | $3.5 |'
  assert.deepEqual(readPrices('neokens', neo), [{ id: 'claude-haiku-5-5', in: 0.13, out: 0.13, weight: 1.3 }]); assert.deepEqual(readPrices('relaymodels', relay).map((m) => m.id), ['claude-haiku-5-5', 'hy4.1-flash', 'gpt-6-luna', 'not-mine'])
  const e = { RELAY_API_KEY: 'r', NEOKENS_API_KEY: 'n' }, { s, d } = await setup(e), k = keysFrom(e); assert.equal(connected(s).relaymodels, false); let up = true
  const http = (async (u: any) => { if (!up) throw new Error('away'); return /llms/.test(u) ? new Response(relay) : /pricing/.test(u) ? new Response(neo) : res({ data: ['claude-haiku-5-5', 'hy4.1-flash', 'gpt-6-luna', 'glm-uncensored'].map((id) => ({ id })) }) }) as typeof fetch
  await refreshPrices(s, k, http); assert.equal(connected(s).relaymodels && connected(s).neokens, true); assert.deepEqual(helpers(s, 1000, 'month plan')[0].provider + ' ' + helpers(s, 1000, 'month plan')[0].model, 'neokens claude-haiku-5-5'); assert.equal(helpers(s, 1000)[0].model, 'gpt-6-luna'); assert.equal(helpers(s, 1000).at(-1)!.model, 'hy4.1-flash')
  up = false; clearInterval(startPaid(s, e as any, d, 1e9, http)); await new Promise((r) => setTimeout(r, 20)); assert.equal(connected(s).neokens, true) // the last list stays
})
