// Prepares the workflows for an n8n on the same server as the studio: node n8n/install.ts <folder>
// Reads TRI_SERVICE_TOKEN from the environment. The folder it writes holds that key, so delete it after the import.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
type Row = Record<string, any>
export const LIVE: Record<string, string> = { 'TRI Shared': '1MvFhtdge8tXd1h6', 'TRI-23': 'NpT5OFVD8dOJrCDC', 'TRI-06': 'GGkBP4gMVwse1s7P', 'TRI-10': 'AA8ywKu9gQovvsxn' }
// The same id every time, so a second import updates the workflow instead of adding a copy.
export const workflowId = (name: string) => { const key = /^TRI(-\d+| Shared)/.exec(name)![0]; return LIVE[key] ?? createHash('sha256').update('trinity ' + key).digest('hex').slice(0, 16) }
const KEY = { httpHeaderAuth: { id: 'TRINITYSTUDIO001', name: 'Trinity studio' } }
export type Private = { driveFolders: string[]; styleLibrarySheet: string; calendarSheet?: string }
// The owner's Drive ids come from private.json, which is never committed. Without it the placeholders stay.
const fill = (t: string, p: Private) => t.replaceAll("'DRIVE_FOLDER_ID' in parents", p.driveFolders.map((f) => `'${f}' in parents`).join(' or ')).replaceAll('STYLE_LIBRARY_SHEET_ID', p.styleLibrarySheet).replaceAll('REPLACE-WITH-CALENDAR-SHEET-ID', p.calendarSheet ?? 'REPLACE-WITH-CALENDAR-SHEET-ID')
export function prepare(w: Row, address: string, mine?: Private): Row {
  const x: Row = mine ? JSON.parse(fill(JSON.stringify(w), mine)) : structuredClone(w)
  x.id = workflowId(x.name); x.active = false
  for (const n of x.nodes) {
    if (n.credentials?.httpTemplatedCustomAuth) { n.credentials = KEY; n.parameters.genericAuthType = 'httpHeaderAuth' }
    // Google is connected by the owner in n8n. A made-up credential id would only hide that it is missing.
    else delete n.credentials
    for (const a of n.parameters.assignments?.assignments ?? []) if (a.name === 'gateway') a.value = address
  }
  return x
}
export const credential = (token: string) => [{ ...KEY.httpHeaderAuth, type: 'httpHeaderAuth', data: { name: 'Authorization', value: `Bearer ${token}` } }]
export function install(from: string, to: string, token: string, address = 'http://omni-gateway:8787', mine?: Private) {
  if (token.length < 24) throw new Error('TRI_SERVICE_TOKEN is missing')
  const all = readdirSync(from).filter((f) => /^TRI.*\.json$/.test(f)).map((f) => prepare(JSON.parse(readFileSync(join(from, f), 'utf8')), address, mine))
  const ids = new Set(all.map((w) => w.id)); if (ids.size !== all.length) throw new Error('Two workflows share an id')
  for (const w of all) for (const id of [w.settings.errorWorkflow, ...w.nodes.map((n: Row) => n.parameters.workflowId?.value)]) if (id && !ids.has(id)) throw new Error(`${w.name} calls a workflow that is not in this set: ${id}`)
  mkdirSync(to, { recursive: true, mode: 0o700 })
  writeFileSync(join(to, 'workflows.json'), JSON.stringify(all)); writeFileSync(join(to, 'credentials.json'), JSON.stringify(credential(token)), { mode: 0o600 })
  return { workflows: all.length, placeholders: all.filter((w) => /REPLACE-WITH|DRIVE_FOLDER_ID|STYLE_LIBRARY_SHEET_ID/.test(JSON.stringify(w))).map((w) => w.name as string) }
}
if (import.meta.main) {
  const to = process.argv[2]; if (!to || existsSync(join(to, 'workflows.json'))) throw new Error('Give a new, empty folder')
  const own = join(import.meta.dirname, 'private.json'), mine = existsSync(own) ? JSON.parse(readFileSync(own, 'utf8')) as Private : undefined
  const r = install(join(import.meta.dirname, 'workflows'), to, process.env.TRI_SERVICE_TOKEN ?? '', undefined, mine); console.log(r.workflows, 'workflows ready'); if (r.placeholders.length) console.log('Still need your Google file ids:', r.placeholders.join(', '))
}
