import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { Store } from '../src/db.ts'
import { seedProviders } from '../src/governance.ts'
import { gateway } from '../src/gateway.ts'
const s = new Store(); seedProviders(s)
const SV = 'service-token-for-tests-only-1', OW = 'owner-token-for-tests-only-22', CL = 'claude-token-for-tests-only-3', g = gateway(s, { service: SV, owner: OW, assistant: CL, web: join(import.meta.dirname, '../web'), drop: mkdtempSync(join(tmpdir(), 'tri-g-')) })
await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r())); after(() => g.close())
const url = `http://127.0.0.1:${(g.address() as any).port}`
const call = async (m: string, p: string, t?: string, body?: unknown) => { const r = await fetch(url + p, { method: m, headers: { ...(t ? { authorization: 'Bearer ' + t } : {}), 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { code: r.status, body: await r.json().catch(() => null) as any } }
test('Gateway: health is open, everything else needs a key', async () => { assert.equal((await call('GET', '/health')).code, 200); assert.equal((await call('GET', '/api/jobs')).code, 401); assert.equal((await call('GET', '/api/jobs', 'wrong')).code, 401); assert.equal((await call('GET', '/api/jobs', OW)).code, 200); assert.equal((await call('GET', '/api/manifest', SV)).code, 200) })
test('Gateway: the key n8n holds cannot approve, retry or change providers', async () => { for (const p of ['/api/approvals', '/api/assets/approve', '/api/skills/state', '/api/jobs/supply', '/api/jobs/retry', '/api/providers/verify', '/api/pieces/change']) assert.equal((await call('POST', p, SV, {})).code, 403, p) })
test('DEPLOY-03: Claude can list tools, start a production over MCP and read the saved job', async () => {
  const rpc = (method: string, params: unknown) => call('POST', '/mcp', CL, { jsonrpc: '2.0', id: 1, method, params }); const l = await rpc('tools/list', {}); assert.ok(l.body.result.tools.some((t: any) => t.name === 'get_integration_manifest'))
  const a = await rpc('tools/call', { name: 'create_production', arguments: { instruction: 'a carousel about agents' } }), j = JSON.parse(a.body.result.content[0].text); assert.equal(j.duplicate, false); assert.equal((await call('GET', '/api/job?id=' + j.id, SV)).body.status, 'queued')
  assert.ok((await rpc('tools/call', { name: 'create_production', arguments: { instruction: 'x', extra: 1 } })).body.result?.isError ?? true)
})
test('Gateway: bad input is refused with a clear reason', async () => { assert.equal((await call('POST', '/api/jobs', SV, { instruction: 'x', format: 'hologram' })).code, 400); assert.equal((await call('POST', '/api/jobs', SV, {})).code, 400); assert.equal((await call('GET', '/signed/' + 'a'.repeat(64) + '/9999999999/' + 'b'.repeat(64))).code, 404); assert.equal((await call('POST', '/api/publications/run', SV, {})).code, 409) })
