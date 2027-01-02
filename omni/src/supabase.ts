// Copies the studio's records to Supabase so they can be seen and backed up there. The studio keeps working if Supabase is away.
// One way only, changed rows only. Needs SUPABASE_URL, SUPABASE_SECRET_KEY (server only) and SUPABASE_OWNER_ID,
// and the trinity_omni schema added under Project Settings, API, Exposed schemas.
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { Store, type Row } from './db.ts'
import { COLUMNS, ORDER } from './schema.ts'
export type Target = { url: string; key: string; owner: string }
// SQLite stores true/false as 1/0 and JSON as text; Postgres wants the real types.
const convert = (r: Row, k: Record<string, string>) => Object.fromEntries(Object.entries(r).map(([c, v]) => [c, v == null ? null : k[c] === 'bool' ? !!v : k[c] === 'json' && typeof v === 'string' ? JSON.parse(v) : v]))
export async function mirror(s: Store, t: Target, seen = new Map<string, string>(), http: typeof fetch = fetch) {
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(t.url)) throw new Error('SUPABASE_URL must look like https://<project>.supabase.co')
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t.owner)) throw new Error('SUPABASE_OWNER_ID must be the user id from Authentication, Users')
  const sent: Record<string, number> = {}
  for (const name of ORDER) {
    const kinds = COLUMNS[name], rows = s.all(`select * from ${name}`).map((r) => ({ ...convert(r, kinds), owner_id: t.owner }) as Row)
    const fresh = rows.filter((r) => { const h = createHash('sha256').update(JSON.stringify(r)).digest('hex'), k = `${name}:${r.id}`; if (seen.get(k) === h) return false; seen.set(k + '?', h); return true })
    for (let i = 0; i < fresh.length; i += 200) {
      const part = fresh.slice(i, i + 200)
      // New secret keys (sb_secret_...) go on apikey only: Supabase rejects them as a Bearer JWT.
      // Legacy service_role JWTs still need Authorization so PostgREST picks the service_role.
      const headers: Record<string, string> = { apikey: t.key, 'content-type': 'application/json', 'content-profile': 'trinity_omni', prefer: 'resolution=merge-duplicates,return=minimal' }
      if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(t.key)) headers.authorization = `Bearer ${t.key}`
      const r = await http(`${t.url}/rest/v1/${name}?on_conflict=owner_id,id`, { method: 'POST', headers, body: JSON.stringify(part), signal: AbortSignal.timeout(30_000) })
      if (!r.ok) throw new Error(`Supabase refused ${name}: ${r.status} ${(await r.text()).slice(0, 200)}`)
      for (const x of part) seen.set(`${name}:${x.id}`, seen.get(`${name}:${x.id}?`)!)
    }
    if (fresh.length) sent[name] = fresh.length
  }
  return sent
}
if (import.meta.main) {
  const e = process.env, t = { url: e.SUPABASE_URL ?? '', key: e.SUPABASE_SECRET_KEY ?? '', owner: e.SUPABASE_OWNER_ID ?? '' }
  if (!t.url || !t.key || !t.owner) { console.log('Supabase is not set up; nothing is copied'); process.exit(0) }
  const s = new Store(join(e.TRI_DATA ?? 'data', 'trinity.db')), seen = new Map<string, string>(); let stop = false
  for (const g of ['SIGINT', 'SIGTERM'] as const) process.on(g, () => { stop = true })
  while (!stop) { try { const x = await mirror(s, t, seen); if (Object.keys(x).length) console.log('copied', JSON.stringify(x)) } catch (err: any) { console.error(err.message) } if (process.argv.includes('--once')) break; for (let i = 0; i < 60 && !stop; i++) await new Promise((r) => setTimeout(r, 1000)) }
}
