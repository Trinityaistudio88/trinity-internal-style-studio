import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { install } from '../n8n/install.ts'
const from = join(import.meta.dirname, '../n8n/workflows'), token = 'service-token-for-tests-0123456789'
const make = (mine?: any) => { const to = join(mkdtempSync(join(tmpdir(), 'n8n-')), 'ready'), r = install(from, to, token, undefined, mine); return { r, all: JSON.parse(readFileSync(join(to, 'workflows.json'), 'utf8')) as any[], text: readFileSync(join(to, 'workflows.json'), 'utf8'), keys: JSON.parse(readFileSync(join(to, 'credentials.json'), 'utf8')) } }
test('every workflow is installed switched off, points at the studio on this server and holds no key', () => {
  const { r, all, text, keys } = make()
  assert.equal(r.workflows, 25); assert.ok(all.every((w) => w.active === false && w.id)); assert.ok(!text.includes(token)); assert.ok(!text.includes('REPLACE-WITH-STUDIO-ADDRESS'))
  const shared = all.find((w) => w.name.startsWith('TRI Shared'))
  assert.equal(shared.nodes.find((n: any) => n.name === 'Studio address').parameters.assignments.assignments[0].value, 'http://omni-gateway:8787')
  const used = shared.nodes.filter((n: any) => n.credentials); assert.equal(used.length, 2)
  for (const n of used) { assert.equal(n.parameters.genericAuthType, 'httpHeaderAuth'); assert.equal(n.credentials.httpHeaderAuth.id, keys[0].id) }
  assert.deepEqual(keys[0].data, { name: 'Authorization', value: 'Bearer ' + token }); assert.deepEqual(make().all.map((w) => w.id), all.map((w) => w.id))
})
test('the owner\'s Google file ids are filled in when they are given, and named as missing when not', () => {
  assert.equal(make().r.placeholders.length, 3)
  const { r, text } = make({ driveFolders: ['folderA', 'folderB'], styleLibrarySheet: 'sheetA', calendarSheet: 'sheetB' })
  assert.deepEqual(r.placeholders, []); assert.ok(text.includes("('folderA' in parents or 'folderB' in parents)"))
})
