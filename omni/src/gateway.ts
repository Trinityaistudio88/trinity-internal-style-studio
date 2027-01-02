// Creative Gateway: REST for n8n and the dashboard, MCP for Claude. Every route except /health needs a bearer token.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { timingSafeEqual, createHash, createHmac, randomBytes } from 'node:crypto'
import { program } from './run.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { readFileSync, existsSync, createReadStream, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { Store, type Row } from './db.ts'
import { seedProviders, resume, verify } from './governance.ts'
import { atlas, ingestBundled, library, load, references, restoreSkills, search, setState } from './skills.ts'
import { chooseStyle, interpret } from './director.ts'
import { listImages, resolveImages, uploadClip, uploadImage, USES } from './images.ts'
import { enqueue, requeue } from './queue.ts'
import { efficiency, manifest } from './manifest.ts'
import { csv, importCalendar } from './calendar.ts'
import { approve, batchHash, checkSigned, isPublic, LiveGhl, runApproved, publishingStopped, schedule, syncAccounts, verifyPublished, type Pub } from './publishing.ts'
import { certify } from './sentinel.ts'
import { seedBrand } from './brand.ts'
import { startSender } from './sender.ts'
import { autopilotView, batch, bulkEntries, emergencyStop, loadProgram, moveEntry, originality, seedBrain, series, setControl, editEntry } from './brain.ts'
import { COVERS } from './covers.ts'
import { TIMEZONE } from './policy.ts'
import { addMetrics, growth, insights, saveAccountStats } from './learning.ts'
import { LOOKS, looks, previewFile } from './looks.ts'
import { editable, packageFile, saveEdit, saveWords, slidesFile } from './edit.ts'
import { evidence } from './inspect.ts'
import { clipsRest, lessons } from './eye.ts'
import { certification, recover, saveToLibrary, supplyImage, verifyStorage } from './operations.ts'
import { route } from './governance.ts'
import { managerView, setRules, startPaid } from './budget.ts'
import { techniques } from './packs.ts'
import { connectInstagram, instagram, type Meta, researchView, runResearch, setWatch, useIdea } from './research.ts'
import { siteDir, siteReady } from './site.ts'
import { readSite } from './site-rules.ts'
import { askChange, currentBatch, pieces, putAway, planMonth } from './month.ts'
import { openToon } from './toon/studio.ts'
import { toonRoutes } from './toon/routes.ts'
// Small samples of the owner's thumbnail styles. They show the founder, so they are only given to a signed-in page.
const covers = () => COVERS.map((c) => { const f = join(import.meta.dirname, `../library/brand/covers/${c.code}.webp`); return { code: c.code, name: c.name, needs: c.needs ?? null, image: existsSync(f) ? 'data:image/webp;base64,' + readFileSync(f).toString('base64') : null } })
const obj = (p: Row, required: string[] = []) => ({ type: 'object', properties: p, required, additionalProperties: false }), str = { type: 'string' }, FORMAT = { type: 'string', enum: ['reel', 'carousel', 'static', 'ad', 'branding', 'product', 'website', 'website3d'] }
type Tool = { description: string; input: Row; run: (s: Store, a: Row) => unknown }
// The MCP surface has no approval tool on purpose: a model can prepare a batch but only the owner can approve it.
export const TOOLS: Record<string, Tool> = {
  get_integration_manifest: { description: 'What is connected, verified, blocked and allowed right now. Contains no secrets.', input: obj({}), run: (s) => manifest(s, Object.keys(TOOLS)) },
  search_skills: { description: 'Find creative skills by plain words. Returns names and reasons only.', input: obj({ query: str, format: FORMAT, limit: { type: 'integer', minimum: 1, maximum: 20 } }, ['query']), run: (s, a) => search(s, a.query, { format: a.format, limit: a.limit ?? 5, packs: true }) },
  load_skill: { description: 'Load one skill. Level 1 card, 2 instructions, 3 full source, 4 references. Start with 2.', input: obj({ id: str, level: { type: 'integer', minimum: 1, maximum: 4 } }, ['id']), run: (s, a) => load(s, a.id, a.level ?? 2) },
  plan_request: { description: 'Show how a plain instruction would be understood, without starting work.', input: obj({ instruction: str }, ['instruction']), run: (_s, a) => interpret(a.instruction) },
  create_production: { description: 'Start producing a deliverable from one plain instruction. Safe to repeat: the same request returns the same job.', input: obj({ instruction: str, format: FORMAT, platforms: { type: 'array', items: str }, mode: { type: 'string', enum: ['EFFICIENT', 'SMART', 'FLAGSHIP'] }, publishAt: str, seconds: { type: 'integer', minimum: 5, maximum: 60 }, slides: { type: 'integer', minimum: 2, maximum: 10 }, look: { type: 'string', enum: LOOKS.map((l) => l.id), description: 'Optional reel design' }, style: { type: 'string', description: 'Optional style code such as ST12 or P04, or a skill id' }, images: { type: 'array', description: 'Pictures already uploaded by the owner: { id, use: show | logo | inspire, note }', items: obj({ id: str, use: { type: 'string', enum: [...USES] }, note: str }, ['id', 'use']) }, site: { ...obj({ business: str, whatsapp: str, booking: str, email: str, address: str, hours: str, colors: { type: 'array', items: str } }), description: 'Only for website3d, the cinematic scroll website: real contact details and colours like #1A2B3C. Without a business name it becomes a labelled concept.' } }, ['instruction']), run: (s, a) => { const f = interpret(a.instruction, a.format ? { format: a.format } : {}).format; resolveImages(s, a.images, f); if (a.site !== undefined) { if (f !== 'website3d') throw new Error('Website details belong to a cinematic website'); readSite(a.site) } if (a.style) chooseStyle(s, '', f, a.style); return enqueue(s, 'produce', a) } },
  list_images: { description: 'Pictures the owner has uploaded, newest first, with the id to use in create_production.', input: obj({}), run: (s) => listImages(s) },
  get_job: { description: 'Status, output and error of one job.', input: obj({ id: str }, ['id']), run: (s, a) => s.get('select id,type,status,attempts,error,output,campaign_id,updated_at from production_jobs where id=?', a.id) ?? { error: 'not found' } },
  list_calendar: { description: 'Planned publications in date order.', input: obj({ from: str, to: str }), run: (s, a) => s.all('select id,publish_at,topic,format,platforms,status,campaign_id from content_calendar where publish_at>=? and publish_at<=? order by publish_at limit 200', a.from ?? '', a.to ?? '9999') },
  get_quality_report: { description: 'Gate result and reviews for a campaign.', input: obj({ campaign: str }, ['campaign']), run: (s, a) => { const c = s.all("select distinct checksum from asset_versions a where campaign_id=? and kind in ('video','slide','site','cover') and invalidated=0 and version=(select max(version) from asset_versions b where b.asset_key=a.asset_key)", a.campaign).map((r) => r.checksum as string); return { gate: certify(s, c), reviews: s.all(`select unit,stage,score,findings,reviewer from quality_reviews where asset_checksum in (${c.map(() => '?').join(',') || "''"})`, ...c) } } },
  preview_publication: { description: 'Return the approval code for an exact batch. This does not approve or publish.', input: obj({ publications: { type: 'array', items: { type: 'object' } } }, ['publications']), run: (_s, a) => ({ batch: batchHash(a.publications as Pub[]), needs: 'Owner approval in the studio' }) },
  get_efficiency: { description: 'Measured production efficiency. Null means there is no data yet.', input: obj({ campaign: str, provider: str }), run: (s, a) => efficiency(s, a) },
}
const digest = (x: string) => createHash('sha256').update(x).digest()
const same = (a: string, b: string) => !!b && timingSafeEqual(digest(a), digest(b))
class Bad extends Error { code: number; constructor(code: number, m: string) { super(m); this.code = code } }
async function body(q: IncomingMessage): Promise<Row> { const c: Buffer[] = []; let n = 0; for await (const b of q) { n += b.length; if (n > 35e6) throw new Bad(413, 'too large'); c.push(b) } if (!n) return {}; try { return JSON.parse(Buffer.concat(c).toString()) } catch { throw new Bad(400, 'invalid JSON') } }
function check(schema: Row, a: Row) {
  for (const r of schema.required) if (a[r] === undefined) throw new Bad(400, 'missing ' + r)
  for (const [k, v] of Object.entries(a)) { const p = schema.properties[k]; if (!p) throw new Bad(400, 'unknown field ' + k); const t = Array.isArray(v) ? 'array' : Number.isInteger(v) && p.type === 'integer' ? 'integer' : typeof v; if (t !== p.type || (p.enum && !p.enum.includes(v))) throw new Bad(400, 'invalid ' + k); if (p.type === 'integer' && ((v as number) < p.minimum || (v as number) > p.maximum)) throw new Bad(400, 'invalid ' + k) }
}
// The last 28 full days in Bogotá.
export async function readResults(s: Store, g: LiveGhl) { const day = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA', { timeZone: TIMEZONE }), from = day(28), to = day(1); return saveAccountStats(s, await g.statistics(from, to), from, to) }
// What the key inside n8n may do: only what the workflows in n8n/ call, and the emergency stop. Every other route is for the owner, also new ones.
export const SERVICE_CALLS = new Set(['GET /api/campaign', 'GET /api/certification', 'GET /api/insights', 'GET /api/job', 'GET /api/manifest', 'GET /api/route', 'GET /api/skills', 'POST /api/calendar/import', 'POST /api/ingest', 'POST /api/jobs', 'POST /api/library/upload', 'POST /api/metrics', 'POST /api/publications/run', 'POST /api/publications/verify', 'POST /api/recover', 'POST /api/steps', 'POST /api/stop', 'POST /api/storage/verify'])
export type Opt = { service: string; owner: string; assistant?: string; ghl?: ConstructorParameters<typeof LiveGhl> | null; web: string; meta?: Meta | null; drop?: string; mediaSecret?: string; data?: string; toon?: Store }
export function gateway(s: Store, o: Opt) {
  if (o.service.length < 24 || o.owner.length < 24 || o.service === o.owner) throw new Error('Set two different tokens of at least 24 characters')
  if (o.assistant && (o.assistant.length < 24 || [o.service, o.owner].includes(o.assistant))) throw new Error('The key for Claude must be different from the other two and at least 24 characters')
  const fails = new Map<string, { n: number; t: number }>()
  const ghl = () => { if (!o.ghl) throw new Bad(409, 'GoHighLevel is not connected yet'); return new LiveGhl(...o.ghl) }
  // A website opens in its own tab, where a key cannot be sent along, so the owner's page asks for an address that stops working after two hours.
  const secret = randomBytes(32), data = o.data ?? 'data', stamp = (c: string, exp: string) => createHmac('sha256', secret).update(`site:${c}:${exp}`).digest('hex')
  async function website(r: ServerResponse, c: string, exp: string, sig: string, path: string) {
    if (!same(sig, stamp(c, exp)) || +exp * 1000 < Date.now() || !siteReady(data, c)) throw new Bad(404, 'This address has expired. Open the website again from the studio.')
    const root = siteDir(data, c)
    if (path === 'website.zip') {
      const tmp = mkdtempSync(join(tmpdir(), 'tri-zip-')), f = join(tmp, 'website.zip'), clear = () => rmSync(tmp, { recursive: true, force: true })
      try { await program('python3', ['-m', 'zipfile', '-c', f, root + '/.'], { timeoutMs: 120_000 }) } catch (e) { clear(); throw e }
      r.on('close', clear); r.setHeader('content-disposition', 'attachment; filename="website.zip"'); return file(r, f)
    }
    if (!/^(index\.html|film\.js|logo\.png|(film\/[wp]|stills|photos)\/\d+\.webp)$/.test(path) || !existsSync(join(root, path))) throw new Bad(404, 'not found')
    // Sandboxed: the previewed page runs apart from the studio and cannot reach its key or its data.
    r.setHeader('content-security-policy', "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src 'self' data:; font-src data:; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"); r.setHeader('cache-control', 'private, max-age=600')
    if (/\.(html|js)$/.test(path)) { r.setHeader('cache-control', 'no-store'); r.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8' }).end(readFileSync(join(root, path))); return }
    return file(r, join(root, path))
  }
  const routes: Record<string, { run: (a: Row, u: URL) => unknown }> = {
    'GET /api/overview': { run: () => ({ manifest: manifest(s, Object.keys(TOOLS)), efficiency: efficiency(s), campaigns: s.all('select * from campaigns order by created_at desc limit 50'), alerts: s.all("select kind,detail,created_at from system_events where kind in ('dead_letter','publish_alert','provider_suspended') order by created_at desc limit 10") }) },
    'GET /api/manifest': { run: () => manifest(s, Object.keys(TOOLS)) },
    'GET /api/job': { run: (_a, u) => s.get('select id,type,status,attempts,error,output,campaign_id,updated_at from production_jobs where id=?', u.searchParams.get('id')) ?? { status: 'not_found' } },
    'GET /api/campaign': { run: (_a, u) => { const c = u.searchParams.get('id'), j = s.all('select id,type,status,error from production_jobs where campaign_id=? order by created_at', c); return { campaign: s.get('select * from campaigns where id=?', c) ?? null, jobs: j, settled: j.length > 0 && j.every((x) => !['queued', 'running'].includes(x.status)) } } },
    'GET /api/route': { run: (_a, u) => route(s, u.searchParams.get('task') ?? '', { unattended: u.searchParams.get('unattended') === '1' }) ?? { provider: null, reason: 'No verified provider can do this at $0. The job waits for you.' } },
    'GET /api/insights': { run: () => insights(s) },
    'GET /api/growth': { run: () => growth(s) },
    'POST /api/results/read': { run: () => readResults(s, ghl()) },
    'GET /api/looks': { run: () => looks() },
    'GET /api/piece/edit': { run: (_a, u) => editable(s, u.searchParams.get('id') ?? '-') },
    'GET /api/piece/evidence': { run: (_a, u) => evidence(s, u.searchParams.get('id') ?? '-') },
    'POST /api/pieces/away': { run: (a) => putAway(s, a.campaign, a.back === true, a.reason) },
    'POST /api/pieces/words': { run: (a) => saveWords(s, a) },
    'POST /api/calendar/bulk': { run: (a) => bulkEntries(s, a) },
    'POST /api/pieces/edit': { run: (a) => saveEdit(s, a) },
    'GET /api/certification': { run: () => certification(s, { ghl: !!o.ghl, media: !!o.mediaSecret, studio: existsSync(join(o.web, 'style-studio.html')) }) },
    'POST /api/storage/verify': { run: () => verifyStorage(s) },
    'POST /api/recover': { run: () => recover(s) },
    'POST /api/metrics': { run: (a) => addMetrics(s, a.rows ?? []) },
    'POST /api/library/upload': { run: (a) => { if (!o.drop) throw new Bad(409, 'no library folder configured'); return saveToLibrary(s, o.drop, a.name, a.base64) } },
    'POST /api/steps': { run: (a) => { if (!['direct', 'render', 'review', 'correct', 'prepare'].includes(a.type)) throw new Bad(400, 'invalid step'); if (!s.get('select id from campaigns where id=?', a.campaign)) throw new Bad(404, 'unknown campaign'); const x = s.get('select * from production_jobs where type=? and campaign_id=? order by created_at desc, rowid desc', a.type, a.campaign); if (x) return { id: x.id, duplicate: true, status: x.status }; if (a.type !== 'direct') throw new Bad(409, 'This step starts by itself when the one before it finishes'); return enqueue(s, 'direct', { campaign: a.campaign }, { campaign: a.campaign }) } },
    'GET /api/skills': { run: (_a, u) => u.searchParams.get('q') ? search(s, u.searchParams.get('q')!, { limit: 20, packs: true }) : atlas(s) },
    'GET /api/jobs': { run: () => s.all('select id,type,status,attempts,error,campaign_id,created_at,updated_at from production_jobs order by created_at desc limit 100') },
    'GET /api/assets': { run: () => s.all('select id,asset_key,kind,provider,width,height,quality_status,approval_status,checksum,version from asset_versions order by created_at desc limit 200') },
    'GET /api/calendar': { run: () => s.all('select * from content_calendar where status<>\'REMOVED\' order by publish_at limit 400') },
    'GET /api/publications': { run: () => s.all('select id,platform,publish_at,status,error,caption,provider_post_id from publication_jobs order by publish_at desc limit 200') },
    'GET /api/reviews': { run: () => s.all('select asset_checksum,unit,stage,score,findings,reviewer,created_at from quality_reviews order by created_at desc limit 200') },
    'GET /api/batches': { run: () => s.all("select id,campaign_id,output from production_jobs where type='prepare' and status='done' order by created_at desc limit 200").filter((j) => currentBatch(s, j.campaign_id)?.batch === JSON.parse(j.output).batch).map((j) => { const o = JSON.parse(j.output); return { job: j.id, campaign: j.campaign_id, ...o, approved: !!s.get("select id from owner_approvals where batch_hash=? and decision='approved'", o.batch), sent: s.get('select count(*) n from publication_jobs where batch_hash=?', o.batch)!.n } }) },
    'POST /api/accounts/sync': { run: () => syncAccounts(s, ghl()) },
    'POST /api/publications/run': { run: () => runApproved(s, ghl()) },
    'POST /api/jobs': { run: (a) => { check(TOOLS.create_production.input, a); return TOOLS.create_production.run(s, a) } },
    'POST /api/calendar/import': { run: (a) => importCalendar(s, String(a.source ?? 'upload'), a.csv ? csv(a.csv) : a.rows ?? []) },
    'POST /api/month': { run: (a) => planMonth(s, a) },
    'GET /api/pieces': { run: () => pieces(s) },
    'GET /api/piece': { run: (_a, u) => pieces(s, u.searchParams.get('id') ?? '-')[0] ?? null },
    'GET /api/site/link': { run: (_a, u) => { const c = u.searchParams.get('campaign') ?? ''; if (!s.get('select id from campaigns where id=?', c) || !siteReady(data, c)) throw new Bad(404, 'This website is not made yet'); const exp = String(Math.floor(Date.now() / 1000) + 7200), at = `/preview/${c}/${exp}/${stamp(c, exp)}/`; return { preview: at + 'index.html', download: at + 'website.zip' } } },
    'POST /api/ingest': { run: () => ingestBundled(s, o.drop) },
    'GET /api/library': { run: () => library(s) },
    'GET /api/manager': { run: () => ({ ...managerView(s), eye: lessons(s), clipsRest: clipsRest(s) }) },
    'POST /api/manager': { run: (a) => setRules(s, a) },
    'GET /api/techniques': { run: () => techniques(s) },
    'GET /api/research': { run: () => researchView(s, !!(o.meta ?? instagram())) },
    'POST /api/research/watch': { run: (a) => setWatch(s, a) },
    'POST /api/research/run': { run: () => { const m = o.meta ?? instagram(); if (!m) throw new Bad(409, 'Instagram is not connected yet'); return runResearch(s, m, o.data ?? 'data') } },
    'POST /api/research/trends': { run: () => enqueue(s, 'trends', { asked: new Date().toISOString().slice(0, 13) }) },
    'POST /api/research/idea': { run: (a) => useIdea(s, a) },
    'GET /api/references': { run: () => references(s) },
    'GET /api/images': { run: () => listImages(s) },
    'POST /api/publications/preview': { run: (a) => ({ batch: batchHash(a.publications) }) },
    'POST /api/publications/schedule': { run: (a) => { if (publishingStopped(s)) throw new Bad(409, 'Posting is stopped. Turn it on in Autopilot first.'); if (!a.draft && currentBatch(s, a.campaign)?.batch !== batchHash(a.publications ?? [])) throw new Bad(409, 'This is not the current version of the piece. Approve the newest one.'); return schedule(s, ghl(), a.campaign, a.publications, { draft: !!a.draft, userId: a.userId }) } },
    'POST /api/publications/verify': { run: () => verifyPublished(s, ghl()) },
    'GET /api/autopilot': { run: () => autopilotView(s) },
    'GET /api/series': { run: () => series(s) },
    'GET /api/radar': { run: () => s.all('select * from innovation_items order by found_at desc limit 60') },
    'GET /api/products': { run: () => s.all('select * from commercial_products order by name') },
    'POST /api/originality': { run: (a) => originality(s, { topic: String(a.topic ?? ''), hook: a.hook, prompt: a.prompt }) },
    // Anyone holding the service key may stop the studio. Only the owner may start it again.
    'POST /api/stop': { run: () => emergencyStop(s) },
    'POST /api/autopilot': { run: (a) => setControl(s, a) },
    'POST /api/program': { run: (a) => loadProgram(s, String(a.start ?? '')) },
    'POST /api/calendar/edit': { run: (a) => editEntry(s, a) },
    'GET /api/covers': { run: () => covers() },
    'POST /api/batch': { run: (a) => batch(s, a.days) },
    'POST /api/calendar/move': { run: (a) => moveEntry(s, a.id, String(a.date ?? '')) },
    'POST /api/calendar/images': { run: (a) => { const r = s.get("select * from content_calendar where id=? and status='PLANNED'", a.id); if (!r) throw new Bad(409, 'This piece is already being made'); const own = resolveImages(s, a.images, r.format).map((x) => ({ id: x.asset, use: x.use, note: x.note })); s.run('update content_calendar set raw=? where id=?', { ...JSON.parse(r.raw), Images: own }, a.id); return { images: own.length } } },
    'POST /api/radar/run': { run: () => enqueue(s, 'radar', { asked: new Date().toISOString().slice(0, 13) }) },
    'POST /api/products': { run: (a) => { if (!['not described', 'planned', 'prototype', 'available'].includes(a.state)) throw new Bad(400, 'invalid state'); if (a.url && !/^https:\/\//.test(a.url)) throw new Bad(400, 'The link must start with https'); const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => String(x).slice(0, 300)).slice(0, 20); return { changed: s.run('update commercial_products set state=?,claims=?,never=?,url=?,updated_at=? where id=?', a.state, list(a.claims), list(a.never), a.url || null, new Date().toISOString(), a.id) } } },
    'POST /api/approvals': { run: (a) => { if (s.get("select c.id from production_jobs j join campaigns c on c.id=j.campaign_id where j.type='prepare' and c.status='REJECTED' and json_extract(j.output,'$.batch')=?", String(a.batch ?? ''))) throw new Bad(409, 'You put this piece away'); const h = approve(s, a.publications, 'owner'); if (a.batch !== h) throw new Bad(409, 'The batch changed since you saw it'); return { batch: h } } },
    'POST /api/images': { run: (a) => (/\.(mp4|mov|m4v)$/i.test(String(a.name)) ? uploadClip : uploadImage)(s, o.data ?? 'data', a.name, a.base64) },
    'POST /api/pieces/change': { run: (a) => askChange(s, a.campaign, a.note, a.images) },
    'POST /api/assets/approve': { run: (a) => ({ changed: s.run("update asset_versions set approval_status=? where id=? and quality_status='passed'", a.approve === false ? 'rejected' : 'approved', a.id) }) },
    'POST /api/skills/state': { run: (a) => { setState(s, a.id, a.state, { ...a.evidence, approvedBy: 'owner' }); return { ok: true } } },
    'POST /api/jobs/supply': { run: (a) => supplyImage(s, a.id, a.base64, o.data ?? 'data') },
    'POST /api/jobs/retry': { run: (a) => ({ changed: requeue(s, a.id) }) },
    'POST /api/providers/verify': { run: (a) => { verify(s, a.provider, String(a.evidence ?? 'owner confirmed sign-in')); resume(s, a.provider); return { ok: true } } },
    ...(o.toon ? toonRoutes(s, o.toon, { data: o.data ?? 'data', ghl }) : {}),
  }
  const stored = (sum: string) => s.get('select location from asset_versions where checksum=?', sum) ?? o.toon?.get('select location from asset_versions where checksum=?', sum)
  const send = (r: ServerResponse, code: number, v: unknown) => r.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v ?? null))
  // Phones ask for a film in parts.
  const ranged = (q: IncomingMessage, r: ServerResponse, f: string) => { const n = statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(String(q.headers.range ?? '')), a = m ? +m[1] : 0, z = m && m[2] ? Math.min(+m[2], n - 1) : n - 1; if (a > z) { r.writeHead(416, { 'content-range': `bytes */${n}` }).end(); return } r.writeHead(m ? 206 : 200, { 'content-type': f.endsWith('jpg') ? 'image/jpeg' : 'video/mp4', 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${n}` } : {}) }); createReadStream(f, { start: a, end: z }).pipe(r) }
  const file = (r: ServerResponse, f: string) => { r.writeHead(200, { 'content-type': ({ '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.html': 'text/plain' } as Row)[extname(f)] ?? 'application/octet-stream', 'content-length': statSync(f).size }); if (r.req.method === 'HEAD') r.end(); else createReadStream(f).pipe(r) }
  return createServer(async (q, r) => {
    for (const [k, v] of Object.entries({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; frame-ancestors 'self'" })) r.setHeader(k, v)
    try {
      const u = new URL(q.url!, 'http://x'), ip = q.socket.remoteAddress ?? '?'
      if (u.pathname === '/health') return send(r, 200, { ok: true, timezone: TIMEZONE })
      // The opening film of the page. Phones ask for it in parts.
      const lk = u.pathname.match(/^\/looks\/([a-z]+)\.(mp4|jpg)$/), open = /^\/hero\.(mp4|jpg)$/.test(u.pathname) ? join(o.web, u.pathname.slice(1)) : lk ? previewFile(lk[1], lk[2]) : undefined
      if (q.method === 'GET' && open !== undefined) { if (!open || !existsSync(open)) throw new Bad(404, 'not found'); r.setHeader('cache-control', 'private, max-age=86400'); return ranged(q, r, open) }
      if (q.method === 'GET' && (u.pathname === '/' || u.pathname === '/style-studio' || (o.toon && u.pathname === '/animation'))) { const f = join(o.web, u.pathname === '/' ? 'index.html' : u.pathname === '/animation' ? 'animation.html' : 'style-studio.html'); if (!existsSync(f)) throw new Bad(404, 'The existing F1 to F23 studio is added here once the repository is connected'); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(readFileSync(f)); return }
      // The two scripts of the F1 to F23 page. They hold no data and no keys.
      const js = q.method === 'GET' && u.pathname.match(/^\/omni\/(engine|ui)\.js$/)
      if (js) { r.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(readFileSync(join(o.web, '..', js[1] + '.js'))); return }
      // The only media the internet can reach. Any wrong link looks the same as one that never existed.
      const sg = ['GET', 'HEAD'].includes(q.method!) && u.pathname.match(/^\/signed\/([0-9a-f]{64})\/(\d{10})\/([0-9a-f]{64})$/)
      if (sg) { const a = o.mediaSecret && checkSigned(o.mediaSecret, sg[1], sg[2], sg[3]) && (isPublic(s, u.pathname) || (!!o.toon && isPublic(o.toon, u.pathname))) ? stored(sg[1]) : null; if (!a || !existsSync(a.location)) throw new Bad(404, 'not found'); return file(r, a.location) }
      const pv = q.method === 'GET' && u.pathname.match(/^\/preview\/([\w-]{1,80})\/(\d{10})\/([0-9a-f]{64})\/([\w./-]{1,60})$/); if (pv) return await website(r, pv[1], pv[2], pv[3], pv[4])
      const t = (q.headers.authorization ?? '').replace(/^Bearer /, ''), owner = same(t, o.owner)
      // Only wrong tokens are slowed down. Behind a proxy everyone shares one address, so a stranger must not be able to lock the owner out.
      const n8n = same(t, o.service), claude = same(t, o.assistant ?? '')
      if (!owner && !n8n && !claude) { const f = fails.get(ip); if (f && f.n >= 10 && Date.now() - f.t < 60_000) throw new Bad(429, 'too many attempts'); fails.set(ip, { n: f && Date.now() - f.t < 60_000 ? f.n + 1 : 1, t: Date.now() }); throw new Bad(401, 'sign in') }
      if (u.pathname === '/mcp') {
        if (!owner && !claude) throw new Bad(403, 'this key cannot use the Claude tools')
        if (q.method !== 'POST') throw new Bad(405, 'use POST')
        const m = await body(q), reply = (result: unknown) => send(r, 200, { jsonrpc: '2.0', id: m.id, result }), fail = (code: number, message: string) => send(r, 200, { jsonrpc: '2.0', id: m.id ?? null, error: { code, message } })
        if (m.id === undefined) { r.writeHead(202).end(); return }
        if (m.method === 'initialize') return reply({ protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'trinity-omni', version: '0.1.0' }, instructions: 'Search skills before planning. Load level 2 first. Publishing always waits for the owner.' })
        if (m.method === 'ping') return reply({})
        if (m.method === 'tools/list') return reply({ tools: Object.entries(TOOLS).map(([name, x]) => ({ name, description: x.description, inputSchema: x.input })) })
        if (m.method !== 'tools/call') return fail(-32601, 'method not found')
        const x = Object.hasOwn(TOOLS, m.params?.name) ? TOOLS[m.params.name] : null; if (!x) return fail(-32602, 'unknown tool')
        try { check(x.input, m.params.arguments ?? {}); return reply({ content: [{ type: 'text', text: JSON.stringify(x.run(s, m.params.arguments ?? {})) }] }) } catch (e: any) { return reply({ isError: true, content: [{ type: 'text', text: e.message }] }) }
      }
      const key = `${q.method} ${u.pathname}`
      if (!owner && !(n8n && SERVICE_CALLS.has(key))) throw new Bad(403, 'only the owner can do this')
      const media = u.pathname.match(/^\/media\/([0-9a-f]{64})$/)
      if (media) { const a = stored(media[1]); if (!a || !existsSync(a.location)) throw new Bad(404, 'not found'); return file(r, a.location) }
      if (q.method === 'GET' && u.pathname === '/api/piece/slides') { const x = await slidesFile(s, u.searchParams.get('id') ?? '-'); r.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'content-disposition': `attachment; filename="${x.name}"`, 'content-length': x.data.length }).end(x.data); return }
      if (q.method === 'GET' && u.pathname === '/api/piece/package') { const x = await packageFile(s, u.searchParams.get('id') ?? '-'); r.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${x.name}"`, 'content-length': x.data.length }).end(x.data); return }
      const h = routes[key]; if (!h) throw new Bad(404, 'not found')
      return send(r, 200, await h.run(q.method === 'POST' ? await body(q) : {}, u))
    } catch (e: any) { if (!r.headersSent) send(r, e.code && Number.isInteger(e.code) ? e.code : 422, { error: String(e.message).slice(0, 500) }) }
  })
}
if (import.meta.main) {
  const e = process.env, s = new Store(join(e.TRI_DATA ?? 'data', 'trinity.db')); seedProviders(s)
  seedBrain(s); connectInstagram(s, e, e.TRI_DATA ?? 'data'); startPaid(s, e, e.TRI_DATA ?? 'data')
  try { const r = ingestBundled(s, e.TRI_LIBRARY); console.log(`library: ${r.files} files, ${r.newSkills} new, ${r.updated} updated`) } catch (x: any) { console.error('library was not read: ' + x.message) }
  // The saved skills are only the fallback when the original files are not in this copy.
  const saved = join(import.meta.dirname, '../skills'); if (!s.get('select id from skills limit 1') && existsSync(saved)) console.log('skills restored:', restoreSkills(s, saved))
  await seedBrand(s, join(e.TRI_DATA ?? 'data', 'media')).catch((x) => console.error('brand pictures were not read: ' + x.message))
  const toon = openToon(e.TRI_DATA ?? 'data'), ghl: Opt['ghl'] = e.GHL_TOKEN && e.GHL_LOCATION_ID ? [e.GHL_TOKEN, e.GHL_LOCATION_ID] : null
  gateway(s, { service: e.TRI_SERVICE_TOKEN ?? '', owner: e.TRI_OWNER_TOKEN ?? '', assistant: e.TRI_ASSISTANT_TOKEN || undefined, ghl, web: join(import.meta.dirname, '../web'), drop: e.TRI_LIBRARY, mediaSecret: e.TRI_MEDIA_SECRET, data: e.TRI_DATA ?? 'data', toon }).listen(Number(e.PORT ?? 8787), e.HOST ?? '127.0.0.1', () => { console.log('gateway ready'); if (ghl) { startSender(s, new LiveGhl(...ghl)); startSender(toon, new LiveGhl(...ghl)) } console.log(ghl ? 'approved posts are sent automatically' : 'GoHighLevel is not connected, so nothing is sent') })
  // Account results are read twice a day. A refusal is written down and tried again at the next turn.
  if (ghl) { const go = () => readResults(s, new LiveGhl(...ghl)).catch((x) => s.event('results_unread', { reason: String(x.message).slice(0, 200) })); setTimeout(go, 60_000).unref(); setInterval(go, 12 * 3600_000).unref() }
}
