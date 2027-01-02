// Guard: the Supabase secret key stays server-only (supabase-copy service),
// env names stay canonical, and no project ref is hardcoded. See
// docs/supabase-mapping.md. No project is approved/linked yet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Store } from '../src/db.ts'
import { seedProviders } from '../src/governance.ts'
import { saveReview } from '../src/sentinel.ts'
import { mirror } from '../src/supabase.ts'
const ROOT = join(import.meta.dirname, '..'), REPO = join(ROOT, '..')
const SECRET = /SUPABASE_(SECRET|SERVICE_ROLE)_KEY|sb_secret_|VITE_SUPABASE|NEXT_PUBLIC_SUPABASE/
function* files(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') yield* files(p) }
    else if (/\.(html|js|mjs|ts|tsx|json|md)$/.test(e.name) && statSync(p).size < 2_000_000) yield p
  }
}
test('guard: no Supabase secret/service key in client-facing files', () => {
  const targets = [join(REPO, 'index.html'), ...['studio', 'viral-reels', 'wow-sites', 'demos'].map((d) => join(REPO, d)), join(ROOT, 'web')]
  for (const t of targets) {
    const list = statSync(t).isDirectory() ? [...files(t)] : [t]
    for (const f of list) assert.doesNotMatch(readFileSync(f, 'utf8'), SECRET, f + ' must not reference a Supabase secret/service key')
  }
})
test('guard: env.example uses canonical empty SUPABASE_* names only', () => {
  const env = readFileSync(join(ROOT, 'deploy/env.example'), 'utf8')
  for (const k of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_OWNER_ID']) assert.match(env, new RegExp('^' + k + '=$', 'm'), k + ' must exist and stay empty')
  assert.doesNotMatch(env, /SUPABASE_SERVICE_ROLE_KEY|VITE_SUPABASE|NEXT_PUBLIC_SUPABASE/)
})
test('guard: only supabase-copy receives the secret key; no hardcoded project ref', () => {
  const y = readFileSync(join(ROOT, 'deploy/docker-compose.yml'), 'utf8')
  const copy = y.slice(y.indexOf('\n  supabase-copy:'))
  assert.ok(copy.includes('SUPABASE_SECRET_KEY'), 'supabase-copy holds the key')
  assert.ok(!y.slice(0, y.indexOf('\n  supabase-copy:')).includes('SUPABASE_SECRET_KEY'), 'gateway/worker must not hold the key')
  assert.doesNotMatch(readFileSync(join(ROOT, 'src/supabase.ts'), 'utf8'), /[a-z0-9]{20}\.supabase\.co/, 'no hardcoded project ref')
})
test('guard: new secret key goes on apikey only; legacy JWT also on Bearer', async () => {
  const s = new Store(); seedProviders(s); saveReview(s, 'd'.repeat(64), 'creative', 'sentinel', [{ unit: 'whole', score: 80, findings: [] }])
  const seen: any[] = []
  const http = (async (_u: string, o: any) => { seen.push(o.headers); return new Response(null, { status: 201 }) }) as unknown as typeof fetch
  const owner = '00000000-0000-0000-0000-000000000001'
  await mirror(s, { url: 'https://abc.supabase.co', key: 'sb_secret_test', owner }, new Map(), http)
  assert.equal(seen[0].apikey, 'sb_secret_test'); assert.equal(seen[0].authorization, undefined)
  seen.length = 0
  await mirror(s, { url: 'https://abc.supabase.co', key: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature', owner }, new Map(), http)
  assert.match(seen[0].authorization, /^Bearer eyJ/)
})
