// Running the line day to day: recovery, storage checks, library uploads and owner-made images.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { Store, now, sha, type Row } from './db.ts'
import { ingest } from './skills.ts'
import { register } from './assets.ts'
import { rules, spent } from './budget.ts'
import { ltxLimit, ltxSpent } from './ltx.ts'
const TYPES = ['.pdf', '.md', '.txt', '.csv', '.xlsx', '.docx', '.skill', '.py', '.json', '.html']
// Uploaded documents are read as text. Nothing in them is ever executed.
export function saveToLibrary(s: Store, folder: string, name: string, base64: string) {
  const n = basename(String(name ?? '')).replace(/[^\w .()-]/g, '_'), b = Buffer.from(String(base64 ?? ''), 'base64')
  if (!n || n.startsWith('.') || !TYPES.includes(extname(n).toLowerCase())) throw new Error('This file type is not accepted')
  if (!b.length || b.length > 25e6) throw new Error('The file is empty or over 25 MB')
  mkdirSync(folder, { recursive: true }); const f = join(folder, n)
  if (!existsSync(f) || sha(readFileSync(f)) !== sha(b)) writeFileSync(f, b)
  return ingest(s, [f])
}
// The human-assisted path: the owner makes the image in ChatGPT or Gemini and hands it in here. The production continues.
export function supplyImage(s: Store, jobId: string, base64: string, data: string) {
  const j = s.get("select * from production_jobs where id=? and type='image' and status in ('waiting_owner','paused','blocked','dead')", jobId); if (!j) throw new Error('This job is not waiting for an image')
  const b = Buffer.from(String(base64 ?? ''), 'base64'), ext = b.subarray(0, 4).toString('hex') === '89504e47' ? '.png' : b.subarray(0, 3).toString('hex') === 'ffd8ff' ? '.jpg' : b.subarray(8, 12).toString() === 'WEBP' ? '.webp' : null
  if (!ext) throw new Error('Use a PNG, JPG or WebP image')
  const i = JSON.parse(j.input), d = join(data, 'work', j.campaign_id); mkdirSync(d, { recursive: true }); const f = join(d, `owner-${jobId}${ext}`); writeFileSync(f, b)
  const a = register(s, { key: `${j.campaign_id}/${i.key}`, campaign: j.campaign_id, kind: 'image', provider: 'owner', file: f, width: i.width, height: i.height, prompt: JSON.stringify(i.brief), rights: 'Supplied by the owner' }, join(data, 'media'))
  s.run("update production_jobs set status='done',error=null,output=?,updated_at=? where id=?", { asset: a.id }, now(), jobId)
  return { asset: a.id }
}
export function verifyStorage(s: Store) {
  const bad: Row[] = [], rows = s.all('select id,asset_key,checksum,location from asset_versions where invalidated=0')
  for (const a of rows) { const why = !existsSync(a.location) ? 'missing' : sha(readFileSync(a.location)) !== a.checksum ? 'changed' : null; if (why) bad.push({ id: a.id, key: a.asset_key, why }) }
  if (bad.length) s.event('storage_alert', { bad })
  return { checked: rows.length, bad }
}
export function recover(s: Store, t = Date.now()) {
  const released = s.run("update production_jobs set status=case when attempts>=max_attempts then 'dead' else 'queued' end,error=coalesce(error,'worker lost') where status='running' and lease_until<?", t)
  // A send that was cut off may have reached GoHighLevel. Mark it for checking instead of sending it twice.
  const unsure = s.run("update publication_jobs set status='UNCERTAIN',error='The send was interrupted. Check GoHighLevel before retrying.' where status='SUBMITTING' and created_at<?", new Date(t - 600_000).toISOString())
  return { released, unsure, needsYou: s.all("select id,type,status,error,campaign_id from production_jobs where status in ('dead','blocked','waiting_owner','paused') order by updated_at desc limit 50") }
}
// Reports only what the records show. A missing connection is reported as missing.
export function certification(s: Store, c: { ghl: boolean; media: boolean; studio: boolean }) {
  const ent = (p: string) => !!s.get('select id from subscription_entitlements where provider=? and verified=1 and suspended=0', p), n = (q: string) => s.get(q)!.n as number
  const checks = [
    { name: 'Claude signed in on the worker', ok: ent('claude-code') }, { name: 'Image provider signed in', ok: ent('codex-image') || ent('gemini-image') || ent('human-gemini') || ent('human-chatgpt') },
    { name: 'GoHighLevel configured', ok: c.ghl }, { name: 'Signed media links configured', ok: c.media }, { name: 'Social accounts read from GoHighLevel', ok: n('select count(*) n from platform_destinations where verified_at is not null') > 0 },
    { name: 'F1 to F23 studio attached', ok: c.studio }, { name: 'Skills indexed', ok: n('select count(*) n from skills') > 0 }, { name: 'Stored media intact', ok: !verifyStorage(s).bad.length },
    { name: 'Paid services locked outside the monthly limit', ok: n('select count(*) n from subscription_entitlements where billable=1 and suspended=0') === 0 }, { name: 'This month is inside the limit', ok: spent(s) <= rules(s).limit },
    { name: 'No money spent outside the paid services', ok: n("select coalesce(sum(cost_usd),0) n from spending_ledger where provider not in ('ltx-video','gemini-api','relaymodels','neokens')") === 0 }, { name: 'LTX is inside the owner-set limit', ok: ltxSpent(s) <= ltxLimit() },
    { name: 'One production passed the 99 gate', ok: n("select count(*) n from learning_registry where json_extract(record,'$.passed')=1") > 0 }, { name: 'One post confirmed live', ok: n("select count(*) n from publication_jobs where status='PUBLISHED'") > 0 },
  ]
  return { operational: checks.every((x) => x.ok), passed: checks.filter((x) => x.ok).length, total: checks.length, checks }
}
