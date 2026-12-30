// The audit's P1s about data: the Supabase copy, the SQL files, the Docker image and what the containers receive.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, chownSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Store } from '../src/db.ts'
import { ddl, migrations, ORDER } from '../src/schema.ts'
import { mirror } from '../src/supabase.ts'
const ROOT = join(import.meta.dirname, '..'), SQL = join(ROOT, 'deploy/supabase'), A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b'
const PG = existsSync('/usr/lib/postgresql') ? join('/usr/lib/postgresql', readdirSync('/usr/lib/postgresql').sort().at(-1)!, 'bin') : null
// A private throwaway Postgres that only listens on a socket file.
function postgres() {
  const d = mkdtempSync(join(tmpdir(), 'pg-')), root = process.getuid?.() === 0, who = root ? { uid: +execFileSync('id', ['-u', 'postgres'], { encoding: 'utf8' }), gid: +execFileSync('id', ['-g', 'postgres'], { encoding: 'utf8' }) } : {}
  if (root) chownSync(d, who.uid!, who.gid!)
  const run = (c: string, a: string[]) => execFileSync(join(PG!, c), a, { ...who, cwd: d, stdio: 'pipe', timeout: 60_000 })
  run('initdb', ['-D', join(d, 'data'), '-A', 'trust', '-U', 'postgres']); run('pg_ctl', ['-D', join(d, 'data'), '-w', '-l', join(d, 'log'), '-o', `-k ${d} -c listen_addresses= -c fsync=off`, 'start'])
  const sql = (q: string) => { const r = spawnSync(join(PG!, 'psql'), ['-h', d, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt', '-f', '-'], { input: q, encoding: 'utf8', timeout: 60_000 }); if (r.status) throw new Error(r.stderr); return r.stdout.trim() }
  // What Supabase provides before any migration runs.
  sql(`create role authenticated; create role service_role bypassrls; create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$; grant usage on schema auth to authenticated;`)
  return { sql, stop: () => run('pg_ctl', ['-D', join(d, 'data'), '-m', 'immediate', 'stop']) }
}
const file = (f: string) => readFileSync(join(SQL, f), 'utf8'), all = () => readdirSync(SQL).filter((f) => f.endsWith('.sql')).sort()
const keys = `select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='trinity_omni' and c.contype='p' and array_length(c.conkey,1)=2`
const loose = `select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='trinity_omni' and c.contype='f' and array_length(c.conkey,1)<>2`
const links = `select count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='trinity_omni' and c.contype='f'`

test('P1 Supabase: the copy only ever updates rows of its own owner', async () => {
  const s = new Store(), urls: string[] = []; s.event('x', {})
  const http = (async (u: string) => { urls.push(u); return new Response(null, { status: 201 }) }) as unknown as typeof fetch
  await mirror(s, { url: 'https://abc.supabase.co', key: 'k', owner: A }, new Map(), http)
  assert.ok(urls.length); for (const u of urls) assert.equal(new URL(u).searchParams.get('on_conflict'), 'owner_id,id')
  await assert.rejects(mirror(s, { url: 'https://abc.supabase.co', key: 'k', owner: 'daniela' }, new Map(), http), /SUPABASE_OWNER_ID/)
})
test('P1 Supabase: the local database keeps its own simple keys', () => { assert.match(ddl('sqlite'), /id TEXT primary key/); assert.doesNotMatch(ddl('sqlite'), /owner_id/) })
test('P1 migrations: the SQL files are exactly what the table definition produces', () => { const m = migrations(); assert.deepEqual(all(), Object.keys(m).sort()); for (const [f, t] of Object.entries(m)) assert.equal(file(f), t, f + ' is out of date, run npm run schema:build') })
test('P1 migrations: every file runs twice, and two owners can hold the same id', { skip: PG ? false : 'Postgres is not installed here', timeout: 120_000 }, () => {
  const p = postgres()
  try {
    for (const f of [...all(), ...all()]) p.sql(file(f))
    assert.equal(p.sql(keys), String(ORDER.length)); assert.equal(p.sql(loose), '0')
    const put = (o: string, name: string) => p.sql(`set role service_role; insert into trinity_omni.skill_categories (id,name,owner_id) values ('same','${name}','${o}') on conflict (owner_id,id) do update set name=excluded.name`)
    put(A, 'of A'); put(B, 'of B'); put(B, 'of B again')
    assert.equal(p.sql("select string_agg(name, ', ' order by owner_id) from trinity_omni.skill_categories"), 'of A, of B again')
    // A row can only point to a row of the same owner, and a signed-in person sees only their own.
    p.sql(`insert into trinity_omni.skill_categories (id,name,owner_id) values ('only-a','x','${A}')`)
    assert.throws(() => p.sql(`insert into trinity_omni.skill_categories (id,name,parent_id,owner_id) values ('b2','x','only-a','${B}')`), /foreign key/)
    assert.equal(p.sql(`set test.uid='${B}'; set role authenticated; select string_agg(name, ', ') from trinity_omni.skill_categories`), 'of B again')
  } finally { p.stop() }
})
test('P1 migrations: a database made with the first version is upgraded and keeps its rows', { skip: PG ? false : 'Postgres is not installed here', timeout: 120_000 }, () => {
  const p = postgres()
  try {
    p.sql(readFileSync(join(import.meta.dirname, 'fixtures/supabase-before.sql'), 'utf8')); const before = p.sql(links)
    p.sql(`insert into trinity_omni.skill_categories (id,name,owner_id) values ('c','kept','${A}'); insert into trinity_omni.skills (id,name,description,category_id,kind,state,current_version,enabled,owner_id) values ('s','n','d','c','k','s',1,true,'${A}')`)
    for (const f of [...all(), ...all()]) p.sql(file(f))
    assert.equal(p.sql(keys), String(ORDER.length)); assert.equal(p.sql(loose), '0'); assert.equal(p.sql(links), before); assert.equal(p.sql('select name from trinity_omni.skill_categories'), 'kept')
    p.sql(`insert into trinity_omni.skill_categories (id,name,owner_id) values ('c','other','${B}')`)
  } finally { p.stop() }
})

// The rules of .dockerignore: the last line that matches a path or one of its folders decides.
const rules = readFileSync(join(ROOT, '.dockerignore'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
const re = (g: string) => new RegExp('^' + g.replace(/^\/|\/$/g, '').split(/(\*\*\/|\*\*|\*|\?)/).map((x) => (x === '**/' ? '(?:.*/)?' : x === '**' ? '.*' : x === '*' ? '[^/]*' : x === '?' ? '[^/]' : x.replace(/[.+^${}()|[\]\\]/g, '\\$&'))).join('') + '$')
const inImage = (p: string) => { let keep = true; const parts = p.split('/'), paths = parts.map((_, i) => parts.slice(0, i + 1).join('/')); for (const l of rules) { const not = l.startsWith('!'), r = re(not ? l.slice(1) : l); if (paths.some((x) => r.test(x))) keep = not } return keep }
test('P1 Docker: no key, database, private id or backup can enter the image', () => {
  for (const p of ['.env', 'deploy/.env', 'deploy/.env.a1B2c3', '.env.local', 'src/.env.production', 'n8n/private.json', 'data/trinity.db', 'trinity.db', 'src/trinity.db-wal', 'library/copy.sqlite3', 'backup/trinity-2026-12-30.db', 'src/server.pem', 'web/id_ed25519', 'library/client.key', '.git/config', '.claude/settings.local.json', 'credentials.json', 'src/credentials.json', 'notes.txt', 'node_modules/x/index.js', 'tests/bin/claude', '.npmrc', 'workers/remotion/public/raw-score-4.wav']) assert.equal(inImage(p), false, p + ' would be copied into the image')
})
test('P1 Docker: everything the studio needs to run is still copied', () => {
  for (const f of execFileSync('git', ['ls-files', 'src', 'web', 'workers', 'library', 'skills', 'package.json', 'package-lock.json'], { cwd: ROOT, encoding: 'utf8', timeout: 20_000 }).trim().split('\n').filter((f) => !f.startsWith('"'))) assert.equal(inImage(f), true, f + ' is missing from the image')
})
test('P1 worker: it receives the public address and the media key, and stops at start when they are missing', () => {
  const y = readFileSync(join(ROOT, 'deploy/docker-compose.yml'), 'utf8'), worker = y.slice(y.indexOf('\n  worker:'), y.indexOf('\n  supabase-copy:'))
  for (const k of ['TRI_PUBLIC_URL', 'TRI_MEDIA_SECRET']) { assert.match(worker, new RegExp(`^ {6}${k}: \\$\\{${k}:\\?`, 'm')); assert.match(readFileSync(join(ROOT, 'deploy/env.example'), 'utf8'), new RegExp(`^${k}=`, 'm')) }
  for (const k of ['TRI_OWNER_TOKEN', 'TRI_SERVICE_TOKEN', 'GHL_TOKEN', 'SUPABASE_SECRET_KEY']) assert.ok(!worker.includes(k), 'the worker must not hold ' + k)
})
