// The audit's P1s about access: what the n8n key may do, what is public, and programs that never end.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { Store, id, now, type Row } from '../src/db.ts'
import { seedProviders } from '../src/governance.ts'
import { setControl } from '../src/brain.ts'
import { gateway, SERVICE_CALLS, TOOLS } from '../src/gateway.ts'
import { batchHash, signedUrl, type Pub } from '../src/publishing.ts'
import { exec } from '../src/adapters.ts'
import { capture, limited, program } from '../src/run.ts'
const ROOT = join(import.meta.dirname, '..'), SV = 's'.repeat(32), OW = 'o'.repeat(32), AS = 'm'.repeat(32), KEY = 'k'.repeat(64)
async function open(s: Store, more: Row = {}) {
  const g = gateway(s, { service: SV, owner: OW, web: join(ROOT, 'web'), drop: mkdtempSync(join(tmpdir(), 'a-')), data: mkdtempSync(join(tmpdir(), 'a-')), mediaSecret: KEY, ...more }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r()))
  const u = `http://127.0.0.1:${(g.address() as any).port}`
  return { u, close: () => { g.closeAllConnections(); g.close() }, call: (key: string, m: string, p: string, b: Row = {}) => fetch(u + p, { method: m, headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: m === 'POST' ? JSON.stringify(b) : undefined }) }
}
const routes = [...readFileSync(join(ROOT, 'src/gateway.ts'), 'utf8').matchAll(/^ {4}'((?:GET|POST) \/api\/[^']+)'/gm)].map((m) => m[1])

test('P1 service key: it may do exactly what the n8n workflows call, plus the emergency stop', () => {
  const used = new Set((JSON.parse(readFileSync(join(ROOT, 'n8n/contracts.json'), 'utf8')) as Row[]).flatMap((f) => f.calls as string[]).map((c) => c.replace(/\?.*$/, '')))
  assert.deepEqual([...SERVICE_CALLS].sort(), [...used, 'POST /api/stop'].sort()); for (const c of SERVICE_CALLS) assert.ok(routes.includes(c), c)
})
test('P1 service key: every other route answers 403, also routes added later', async () => {
  const s = new Store(); seedProviders(s); const g = await open(s)
  try {
    assert.ok(routes.length > 40)
    for (const r of routes.filter((x) => !SERVICE_CALLS.has(x))) { const [m, p] = r.split(' '); assert.equal((await g.call(SV, m, p)).status, 403, r) }
    for (const r of ['GET /api/manifest', 'GET /api/job?id=x', 'GET /api/skills?q=reel', 'POST /api/recover', 'POST /api/stop']) { const [m, p] = r.split(' '); assert.equal((await g.call(SV, m, p)).status, 200, r) }
    assert.equal((await g.call(SV, 'GET', '/media/' + 'a'.repeat(64))).status, 403)
    assert.equal((await g.call(OW, 'GET', '/api/overview')).status, 200)
  } finally { g.close() }
})
test('P1 service key: Claude has its own key for /mcp, and that key opens nothing else', async () => {
  const s = new Store(); seedProviders(s); const g = await open(s, { assistant: AS }), list = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
  try {
    assert.equal((await g.call(SV, 'POST', '/mcp', list)).status, 403)
    assert.equal((await (await g.call(AS, 'POST', '/mcp', list)).json()).result.tools.length, Object.keys(TOOLS).length); assert.equal((await g.call(OW, 'POST', '/mcp', list)).status, 200)
    for (const r of routes) { const [m, p] = r.split(' '); assert.equal((await g.call(AS, m, p)).status, 403, r) }
  } finally { g.close() }
  assert.throws(() => gateway(s, { service: SV, owner: OW, web: '', assistant: SV }), /different/)
})

const when = new Date(Date.now() + 86400_000).toISOString()
function piece(s: Store, kind = 'slide') {
  const c = id('cam'), sum = id('x').replace(/\W/g, '').padEnd(64, '0').replace(/[^0-9a-f]/g, 'a').slice(0, 64), f = join(mkdtempSync(join(tmpdir(), 'm-')), 'a.png'); writeFileSync(f, 'picture')
  s.insert('campaigns', { id: c, name: 'n', mode: 'SMART', status: 'REVIEW', publish_at: when, created_at: now() })
  s.insert('asset_versions', { id: id('ast'), asset_key: c + '/1', version: 1, campaign_id: c, kind, provider: 'renderer', quality_status: 'passed', approval_status: 'pending', usage_rights: 'r', checksum: sum, location: f, usage_count: 0, invalidated: false, created_at: now() })
  const url = signedUrl('https://x.test', KEY, sum, when), pubs: Pub[] = [{ platform: 'instagram', accountId: 'a', contentType: 'static', caption: 'c', publishAt: when, media: [{ url, type: 'image/png', checksum: sum, width: 1080, height: 1350 }] }], batch = batchHash(pubs)
  s.insert('production_jobs', { id: id('job'), campaign_id: c, type: 'prepare', input: {}, output: { publications: pubs, batch, missing: [] }, status: 'done', attempts: 1, max_attempts: 3, idempotency_key: id('k'), run_after: 0, created_at: now(), updated_at: now() })
  return { c, sum, url: new URL(url).pathname, pubs, batch, approve: () => s.insert('owner_approvals', { id: id('apr'), batch_hash: batch, asset_checksums: [sum], publications: pubs, decision: 'approved', approved_by: 'owner', created_at: now() }) }
}
test('P1 public links: a file is public only after the owner approved the batch that carries that exact link', async () => {
  const s = new Store(); seedProviders(s); const g = await open(s), get = async (p: string, m = 'GET') => (await fetch(g.u + p, { method: m })).status
  try {
    const x = piece(s); assert.equal(await get(x.url), 404, 'not approved yet'); x.approve(); assert.equal(await get(x.url), 200); assert.equal(await get(x.url, 'HEAD'), 200)
    for (const m of ['POST', 'PUT', 'DELETE']) assert.equal(await get(x.url, m), 401, 'only reading is public')
    // A good signature is not enough: not for a longer life, and not for a file outside the batch.
    const later = new URL(signedUrl('https://x.test', KEY, x.sum, new Date(Date.now() + 900 * 86400_000).toISOString())).pathname; assert.equal(await get(later), 404)
    assert.equal(await get(piece(s, 'image').url), 404)
    setControl(s, { publishing: 'stopped' }); assert.equal(await get(x.url), 404, 'the emergency stop closes the links'); setControl(s, { publishing: 'on' }); assert.equal(await get(x.url), 200)
  } finally { g.close() }
})
test('P1 public links: replacing the piece closes the old link, unless that post is already on its way', async () => {
  const s = new Store(); seedProviders(s); const g = await open(s), get = async (p: string) => (await fetch(g.u + p)).status
  try {
    const x = piece(s); x.approve(); assert.equal(await get(x.url), 200)
    s.insert('production_jobs', { id: id('job'), campaign_id: x.c, type: 'prepare', input: {}, output: { publications: [], batch: 'newer', missing: [] }, status: 'done', attempts: 1, max_attempts: 3, idempotency_key: id('k'), run_after: 0, created_at: new Date(Date.now() + 1000).toISOString(), updated_at: now() })
    assert.equal(await get(x.url), 404)
    const job = id('pub'); s.insert('publication_jobs', { id: job, campaign_id: x.c, platform: 'instagram', account_id: 'a', content_type: 'static', caption: 'c', media: x.pubs[0].media, publish_at: when, timezone: 'America/Bogota', batch_hash: x.batch, status: 'SCHEDULED', dedupe_key: 'k', created_at: now() })
    assert.equal(await get(x.url), 200); s.run("update publication_jobs set status='CANCELLED' where id=?", job); assert.equal(await get(x.url), 404)
  } finally { g.close() }
})
test('P1 public links: tailscale.sh opens nothing to the internet unless it is asked to', async () => {
  const bin = mkdtempSync(join(tmpdir(), 'ts-')), log = join(bin, 'log'); writeFileSync(join(bin, 'tailscale'), `#!/bin/sh\necho "$@" >> ${log}\n[ "$2" = status ] && echo '{}'\nexit 0\n`); chmodSync(join(bin, 'tailscale'), 0o755)
  const run = (...a: string[]) => { writeFileSync(log, ''); capture('bash', [join(ROOT, 'deploy/tailscale.sh'), ...a], { env: { ...process.env, PATH: bin + ':' + process.env.PATH } }); return readFileSync(log, 'utf8') }
  assert.doesNotMatch(run(), /^funnel/m); assert.match(run('public'), /^funnel --bg --https=443 --set-path=\/signed /m); assert.match(run('private'), /^funnel --https=443 --set-path=\/signed off$/m); assert.doesNotMatch(run('private'), /^serve --https=8443 off/m); assert.match(run('off'), /^serve --https=8443 off$/m)
})

const gone = (pid: number) => { try { process.kill(pid, 0); return readFileSync(`/proc/${pid}/stat`, 'utf8').includes(') Z') } catch { return true } }
test('P1 time limits: a program that ignores a polite stop is killed, with everything it started', { timeout: 30_000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'h-')), t = Date.now()
  // The child ignores SIGTERM and leaves a grandchild that keeps the output open: both used to hang the worker for good.
  const r = await exec('bash', ['-c', `trap '' TERM; (trap '' TERM; exec sleep 60) & echo $! > ${d}/pid; while true; do sleep 1; done`], { cwd: d, env: { PATH: process.env.PATH }, timeoutMs: 400, graceMs: 300 })
  assert.notEqual(r.code, 0); assert.match(r.stderr, /stopped/); assert.ok(Date.now() - t < 8000); await wait(200); assert.ok(gone(+readFileSync(join(d, 'pid'), 'utf8')))
})
test('P1 time limits: a silent program is stopped, a busy one is left alone', { timeout: 30_000 }, async () => {
  const env = { PATH: process.env.PATH }; let beats = 0
  await assert.rejects(program('sleep', ['30'], { env, timeoutMs: 20_000, quietMs: 300, graceMs: 200 }), /sleep.*stopped/)
  await program('bash', ['-c', 'for i in 1 2 3 4 5 6; do echo $i; sleep .1; done'], { env, timeoutMs: 20_000, quietMs: 2000, onOutput: () => beats++ }); assert.ok(beats >= 2)
  await assert.rejects(program('bash', ['-c', 'echo broken >&2; exit 3'], { env, timeoutMs: 5000 }), /broken/)
})
test('P1 time limits: short helpers and renders have one too', { timeout: 30_000 }, async () => {
  const t = Date.now(); assert.throws(() => capture('bash', ['-c', "trap '' TERM; while true; do :; done"], { timeout: 300 }), /took longer/); assert.ok(Date.now() - t < 5000)
  let stopped = false; await assert.rejects(limited('The render', 200, () => new Promise(() => {}), () => { stopped = true }), /The render.*stopped/); assert.ok(stopped)
  assert.equal(await limited('x', 1000, async () => 7), 7)
  let n = 0; assert.equal(await limited('x', 300, async (beat) => { for (; n < 5; n++) { await wait(120); beat() } return n }), 5)
})
test('P1 time limits: no file starts a program without the shared limits', () => {
  for (const f of readdirSync(join(ROOT, 'src')).filter((f) => f.endsWith('.ts') && f !== 'run.ts')) assert.doesNotMatch(readFileSync(join(ROOT, 'src', f), 'utf8'), /node:child_process/, f)
})
