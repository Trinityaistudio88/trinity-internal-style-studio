// Builds the importable copies of the n8n workflows. They match the drafts in the n8n folder "Trinity Omni Creative Studio".
// Only "TRI Shared: Studio connection" holds the studio address and key. Every other workflow calls it. None holds a secret.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
type Row = Record<string, any>
const LIVE = { shared: '1MvFhtdge8tXd1h6', recovery: 'NpT5OFVD8dOJrCDC', follow: 'GGkBP4gMVwse1s7P', produce: 'AA8ywKu9gQovvsxn' }
const uid = (x: string) => createHash('sha1').update(x).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, '$1-$2-$3-$4-$5')
const every = (field: string, v: Row) => ({ rule: { interval: [{ field, ...v }] } })
const daily = (h: number, m = 0) => every('days', { triggerAtHour: h, ...(m ? { triggerAtMinute: m } : {}) }), hours = (n: number, m: number) => every('hours', { hoursInterval: n, triggerAtMinute: m }), weekly = (h: number, m = 0) => every('weeks', { triggerAtDay: [1], triggerAtHour: h, ...(m ? { triggerAtMinute: m } : {}) })
const DRIVE = { googleDriveOAuth2Api: { id: 'TRINITY_DRIVE', name: 'Trinity Google Drive' } }, TRY = { retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 }
// Drive ids live in private.json, which is not committed. Without it the exports carry placeholders.
const PRIVATE = JSON.parse(readFileSync(join(import.meta.dirname, existsSync(join(import.meta.dirname, 'private.json')) ? 'private.json' : 'private.example.json'), 'utf8')), FOLDERS: string[] = PRIVATE.driveFolders
class Flow {
  nodes: Row[] = []; con: Row = {}; id: string; name: string; purpose: string; schedule: Row | null = null; starts: string[] = []; timeout = 900; calls: string[] = []; handler = true
  constructor(id: string, name: string, purpose: string) { this.id = id; this.name = name; this.purpose = purpose }
  node(name: string, type: string, v: number, parameters: Row, extra: Row = {}) { this.nodes.push({ id: uid(this.id + name), name, type: 'n8n-nodes-base.' + type, typeVersion: v, position: [this.nodes.length * 224, 300], parameters, ...extra }); return name }
  link(a: string | null, b: string, out = 0) { for (const x of a === null ? this.starts : [a]) { const m = (this.con[x] ??= { main: [] }).main; while (m.length <= out) m.push([]); m[out].push({ node: b, type: 'main', index: 0 }) } return b }
  start(schedule?: Row) {
    this.starts = [this.node('Start by hand', 'manualTrigger', 1, {}), this.node('Called by another workflow', 'executeWorkflowTrigger', 1.1, { inputSource: 'passthrough' })]
    if (schedule) { this.starts.push(this.node('On schedule', 'scheduleTrigger', 1.3, schedule)); this.schedule = schedule }
    return null
  }
  set(name: string, values: Row, extra: Row = {}) { return this.node(name, 'set', 3.4, { mode: 'manual', assignments: { assignments: Object.entries(values).map(([k, value]) => ({ id: uid(this.id + name + k), name: k, value, type: 'string' })) }, ...extra }) }
  run(name: string, workflow: string, mode = 'once') { return this.node(name, 'executeWorkflow', 1.4, { source: 'database', workflowId: { __rl: true, mode: 'id', value: workflow }, mode, options: {} }) }
  studio(after: string | null, name: string, method: string, path: string, payload = '', mode = 'once') { this.calls.push(`${method} ${path.replace(/^=/, '').replace(/{{.*$/, '...')}`); return this.link(this.link(after, this.set(name + ' request', { method, path, ...(payload ? { payload } : {}) })), this.run(name, LIVE.shared, mode)) }
  test(name: string, left: string, op: Row = { type: 'boolean', operation: 'true', singleValue: true }, right?: string) { return this.node(name, 'if', 2.2, { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, conditions: [{ id: uid(this.id + name), leftValue: left, ...(right ? { rightValue: right } : {}), operator: op }], combinator: 'and' }, options: {} }) }
  guard(after: string, name: string, left: string, message: string) {
    const g = this.link(after, this.test(name, left)), ok = this.link(g, this.node(name + ': yes', 'noOp', 1, {}))
    this.link(g, this.node(name + ': stop', 'stopAndError', 1, { errorType: 'errorMessage', errorMessage: message }), 1); return ok
  }
  json() { return { name: this.id.startsWith('TRI-') ? `${this.id} ${this.name}` : `${this.id}: ${this.name}`, description: this.purpose, active: false, nodes: this.nodes, connections: this.con, settings: { executionOrder: 'v1', timezone: 'America/Bogota', executionTimeout: this.timeout, ...(this.handler ? { errorWorkflow: LIVE.recovery } : {}) } } }
}
const flows: Flow[] = [], add = (id: string, name: string, purpose: string, f: (x: Flow) => void) => { const x = new Flow(id.startsWith('TRI') ? id : `TRI-${id}`, name, purpose); f(x); flows.push(x) }
const call = (x: Flow, name: string, m: string, p: string, payload = '', schedule?: Row) => x.studio(x.start(schedule), name, m, p, payload)
const order = (format: string, sample: string) => (x: Flow) => { x.timeout = 7800; x.link(x.link(x.start(), x.set('Order', { instruction: `={{ $json.instruction || '${sample}' }}`, format }, { includeOtherFields: true, include: 'all' })), x.run('Produce with TRI-10', LIVE.produce)) }
const step = (type: string) => (x: Flow) => { x.timeout = 7800; x.link(x.link(x.start(), x.set('Step', { campaign: "={{ $json.campaign || '' }}", type })), x.run('Follow with TRI-06', LIVE.follow)) }
const image = (provider: string, why: string) => (x: Flow) => { x.handler = false; x.guard(call(x, 'Read manifest', 'GET', '/api/manifest'), 'Allowed and free', `={{ $json.providers.some(p => p.id === '${provider}' && p.entitlementVerified && !p.suspended && !p.billable) }}`, why) }
add('TRI Shared', 'Studio connection', 'The only place that holds the studio address and key. Every TRI workflow calls the studio through this one.', (x) => {
  x.handler = false
  const auth = { authentication: 'genericCredentialType', genericAuthType: 'httpTemplatedCustomAuth' }, extra = { credentials: { httpTemplatedCustomAuth: { id: 'TRINITY_STUDIO', name: 'Trinity studio' } }, ...TRY }, url = '={{ $json.gateway }}{{ $json.path }}'
  const a = x.link(x.node('Called by a TRI workflow', 'executeWorkflowTrigger', 1.1, { inputSource: 'passthrough' }), x.set('Studio address', { gateway: 'https://REPLACE-WITH-STUDIO-ADDRESS' }, { includeOtherFields: true }))
  const g = x.link(a, x.test('Sends data', '={{ $json.method }}', { type: 'string', operation: 'equals' }, 'POST'))
  x.link(g, x.node('Send to studio', 'httpRequest', 4.4, { method: 'POST', url, ...auth, sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: "={{ $json.payload || '{}' }}", options: { timeout: 120000 } }, extra))
  x.link(g, x.node('Read from studio', 'httpRequest', 4.4, { method: 'GET', url, ...auth, options: { timeout: 60000 } }, extra), 1)
})
add('01', 'Integration Discovery', 'Reads what is connected, verified and blocked. No secrets are returned.', (x) => { call(x, 'Read manifest', 'GET', '/api/manifest', '', daily(6)) })
add('02', 'Google Drive Synchronization', 'Sends every prompt file in the Trinity Advertising folders to the skills vault. Unchanged files are recognised and skipped.', (x) => {
  x.timeout = 1800
  const l = x.link(x.start(daily(5)), x.node('List prompt files', 'googleDrive', 3, { resource: 'fileFolder', operation: 'search', searchMethod: 'query', queryString: `(${FOLDERS.map((f) => `'${f}' in parents`).join(' or ')}) and mimeType contains 'text/' and trashed = false`, returnAll: true, options: { fields: ['id', 'name', 'mimeType'] } }, { credentials: DRIVE, ...TRY }))
  const d = x.link(l, x.node('Download file', 'googleDrive', 3, { resource: 'file', operation: 'download', fileId: { __rl: true, mode: 'id', value: '={{ $json.id }}' }, options: {} }, { credentials: DRIVE, ...TRY }))
  const b = x.link(d, x.node('Prepare file', 'extractFromFile', 1.2, { operation: 'binaryToPropery', binaryPropertyName: 'data', destinationKey: 'base64', options: {} }))
  x.studio(b, 'Index in the vault', 'POST', '/api/library/upload', "={{ JSON.stringify({ name: $('List prompt files').item.json.name, base64: $json.base64 }) }}", 'each')
})
add('03', 'Google Sheets Skills Registry', 'Reads the live Trinity Style Library sheet into the skills vault. Only changed skills get a new version.', (x) => {
  const d = x.link(x.start(daily(5, 20)), x.node('Export style library', 'googleDrive', 3, { resource: 'file', operation: 'download', fileId: { __rl: true, mode: 'id', value: PRIVATE.styleLibrarySheet }, options: { googleFileConversion: { conversion: { sheetsToFormat: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } } } }, { credentials: DRIVE, ...TRY }))
  const b = x.link(d, x.node('Prepare file', 'extractFromFile', 1.2, { operation: 'binaryToPropery', binaryPropertyName: 'data', destinationKey: 'base64', options: {} }))
  x.studio(b, 'Update the vault', 'POST', '/api/library/upload', "={{ JSON.stringify({ name: 'Trinity Style Library.xlsx', base64: $json.base64 }) }}")
})
add('04', 'Creative Document Ingestion', 'Reads the library folder on the server and indexes anything new or changed.', (x) => { call(x, 'Index library', 'POST', '/api/ingest', '{}') })
add('05', 'Intelligent Skill Selection', 'Finds the few skills that fit one instruction.', (x) => { call(x, 'Find skills', 'GET', "=/api/skills?q={{ encodeURIComponent($json.instruction || 'educational reel') }}") })
add('06', 'Claude Creative Director', 'Starts or follows one step of a campaign. Planning runs on the Claude Pro sign-in held by the worker.', (x) => {
  x.timeout = 7500; x.calls.push('POST /api/steps')
  const r = x.link(x.start(), x.set('Request', { method: 'POST', path: '/api/steps', campaign: "={{ $json.campaign || '' }}", payload: "={{ JSON.stringify({ type: $json.type || 'direct', campaign: $json.campaign }) }}" }))
  const w = x.link(x.link(r, x.run('Run step', LIVE.shared)), x.node('Wait three minutes', 'wait', 1.1, { resume: 'timeInterval', amount: 3, unit: 'minutes' }, { webhookId: uid(x.id + 'wait') }))
  const i = x.link(x.studio(w, 'Read campaign', 'GET', "=/api/campaign?id={{ encodeURIComponent($('Request').first().json.campaign) }}"), x.test('Finished or out of time', '={{ $json.settled || $runIndex >= 39 }}'))
  x.link(i, x.node('Result', 'noOp', 1, {})); x.link(i, w, 1)
})
add('07', 'OpenAI Image Adapter', 'Checks that ChatGPT Plus image work is signed in on the worker. The paid OpenAI API stays off.', image('codex-image', 'ChatGPT image work is not signed in on the worker. Images wait for you in the production queue.'))
add('08', 'Gemini Image Adapter', 'Checks that the Gemini app route is confirmed. Gemini has no free automatic route, so the owner makes the image and hands it in.', image('human-gemini', 'The Gemini app route is not confirmed yet. The paid Gemini API stays off.'))
add('09', 'Intelligent Provider Router', 'Names the one provider that should do a task, with the reason. It never asks several at once.', (x) => { call(x, 'Choose provider', 'GET', "=/api/route?task={{ encodeURIComponent($json.task || 'image') }}") })
add('10', 'Reel Production', 'Turns one instruction into a finished, reviewed piece that waits for approval. The other formats call this one.', (x) => {
  x.timeout = 7800
  const a = call(x, 'Start production', 'POST', '/api/jobs', "={{ JSON.stringify({ instruction: $json.instruction || '30-second educational reel on how to use Claude Skills', format: $json.format || 'reel', mode: $json.mode || 'SMART', platforms: $json.platforms?.length ? $json.platforms : undefined, publishAt: $json.publishAt || undefined }) }}")
  const w = x.link(a, x.node('Wait for the worker', 'wait', 1.1, { resume: 'timeInterval', amount: 30, unit: 'seconds' }, { webhookId: uid(x.id + 'wait') }))
  const ok = x.guard(x.studio(w, 'Read job', 'GET', "=/api/job?id={{ $('Start production').first().json.id }}"), 'Campaign created', "={{ $json.status === 'done' }}", 'The worker has not picked up this job yet. It is saved in the production queue.')
  x.link(x.link(ok, x.set('Campaign', { campaign: '={{ JSON.parse($json.output).campaign }}', type: 'direct' })), x.run('Follow with TRI-06', LIVE.follow))
})
add('11', 'Remotion Rendering', 'Follows the render of a campaign. Rendering starts by itself once planning is done.', step('render'))
add('12', 'Carousel Rendering', 'Turns one instruction into a reviewed carousel, through TRI-10.', order('carousel', 'Seven-slide carousel: five ways to use AI agents'))
add('13', 'Static Post Rendering', 'Turns one instruction into a reviewed single post or ad, through TRI-10.', order('static', 'Static ad: a perfume reimagined as wearable jewelry'))
add('14', 'Website Production', 'Turns one instruction into a reviewed website preview, through TRI-10. It never puts a site on a live domain.', order('website', 'Cinematic landing page for a futuristic beauty brand'))
add('15', 'SENTINEL Quality Review', 'Follows the measured checks and the independent review of a campaign. The lowest score decides.', step('review'))
add('16', 'Creative Corrections', 'Follows targeted corrections. Two at most, and only on the parts below the gate.', step('correct'))
add('17', 'Media Storage', 'Recomputes the checksum of every stored file each week and stops if one is missing or changed.', (x) => { x.handler = false; x.guard(call(x, 'Check storage', 'POST', '/api/storage/verify', '{}', weekly(4)), 'All files intact', '={{ $json.bad.length === 0 }}', 'Stored media is missing or changed. Restore it from the backup.') })
add('18', 'Content Calendar', 'Reads the content calendar sheet each morning and starts one production job per new row. A row it has seen before is not made twice.', (x) => {
  const r = x.link(x.start(daily(6, 30)), x.node('Read calendar', 'googleSheets', 4.7, { resource: 'sheet', operation: 'read', documentId: { __rl: true, mode: 'id', value: 'REPLACE-WITH-CALENDAR-SHEET-ID' }, sheetName: { __rl: true, mode: 'name', value: 'Calendar' }, options: {} }, { credentials: { googleSheetsOAuth2Api: { id: 'TRINITY_SHEETS', name: 'Trinity Google Sheets' } }, executeOnce: true, ...TRY }))
  x.studio(x.link(r, x.node('Collect rows', 'aggregate', 1, { aggregate: 'aggregateAllItemData', destinationFieldName: 'rows', options: {} })), 'Plan new rows', 'POST', '/api/calendar/import', "={{ JSON.stringify({ source: 'google-sheet', rows: $json.rows }) }}")
})
add('19', 'GHL Scheduling', 'Sends batches the owner has already approved to GoHighLevel. It cannot approve anything itself.', (x) => { call(x, 'Send approved batches', 'POST', '/api/publications/run', '{}', hours(4, 10)) })
add('20', 'Publication Verification', 'Asks GoHighLevel what really went live. Only that answer marks a post as published.', (x) => { call(x, 'Check live posts', 'POST', '/api/publications/verify', '{}', hours(4, 40)) })
add('21', 'Performance Intelligence', 'Stores results that are passed in and reads what they teach. Averages stay empty until there are five samples.', (x) => { x.studio(call(x, 'Store results', 'POST', '/api/metrics', '={{ JSON.stringify({ rows: $json.rows || [] }) }}', weekly(8)), 'Read insights', 'GET', '/api/insights') })
add('22', 'Subscription Governance', 'Fails loudly if any billable provider is on or any money was spent.', (x) => { x.handler = false; x.guard(call(x, 'Read limits', 'GET', '/api/manifest', '', daily(7)), 'Spending is zero', '={{ $json.finance.spentUsd === 0 && !$json.finance.paidFallback && $json.providers.every(p => !p.billable || p.suspended) }}', 'A billable provider is on or money was spent.') })
add('23', 'Error Recovery', 'Runs when another TRI workflow fails and every six hours. Returns jobs from lost workers to the queue and lists what needs the owner.', (x) => { x.handler = false; x.starts = [x.node('When a workflow fails', 'errorTrigger', 1, {}), x.node('On schedule', 'scheduleTrigger', 1.3, x.schedule = hours(6, 0))]; x.studio(null, 'Recover jobs', 'POST', '/api/recover', '{}') })
add('24', 'System Certification', 'Checks whether the whole line is ready. It fails, and names what is missing, until every check has evidence.', (x) => { x.handler = false; x.guard(call(x, 'Run certification', 'GET', '/api/certification', '', weekly(7, 30)), 'Every check passed', '={{ $json.operational }}', "={{ 'Not ready yet: ' + $json.checks.filter(c => !c.ok).map(c => c.name).join(', ') }}") })
const out = process.argv[2] ?? join(import.meta.dirname, 'workflows'); mkdirSync(out, { recursive: true }); for (const f of readdirSync(out)) if (/^TRI.*\.json$/.test(f)) rmSync(join(out, f))
for (const f of flows) writeFileSync(join(out, `${f.id.replace(' ', '-')}-${f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`), JSON.stringify(f.json(), null, 2))
writeFileSync(join(import.meta.dirname, 'contracts.json'), JSON.stringify(flows.map((f) => ({ id: f.id, name: f.name, purpose: f.purpose, schedule: f.schedule, timeoutSeconds: f.timeout, calls: f.calls })), null, 2))
console.log(flows.length, 'workflows')
