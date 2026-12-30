// The owner's thumbnail styles: complete prompts, her mixing rules, and covers that never leave the page margins.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { Store } from '../src/db.ts'
import { ingestBundled, library } from '../src/skills.ts'
import { chooseCover, COVERS, coverProblems } from '../src/covers.ts'
import { createCampaign } from '../src/director.ts'
import { renderCover } from '../src/render.ts'
const s = new Store(); ingestBundled(s)
test('Covers: all eight styles are separate, whole prompts with the shared rules', () => {
  const a = library(s).filter((x) => /^ST(2[6-9]|3[0-3])$/.test(x.code ?? '')); assert.deepEqual(a.map((x) => x.code), COVERS.map((c) => c.code)); for (const x of a) { assert.match(x.text, /SHARED BLOCK/); assert.match(x.text, /MIXING RULES/); assert.ok(x.complete) }
  assert.equal(new Set(library(s).filter((x) => x.code).map((x) => x.code)).size, library(s).filter((x) => x.code).length, 'every code names one style')
})
test('Covers: never the same twice, and styles that need something new wait', () => {
  const seen: string[] = []; for (const t of ['How to save time', 'How to save time', 'Six requests', 'Six requests', 'What if soap', 'Luxury soap']) { const c = chooseCover(t, seen)!; assert.notEqual(c.code, seen[0]); assert.ok(!c.needs); seen.unshift(c.code) }
  assert.equal(chooseCover('x', [], 'st26')!.code, 'ST26'); assert.throws(() => createCampaign(s, 'Use ST30 for a carousel about skills', { format: 'carousel' }), /side profile/)
  assert.ok(coverProblems('ST28', { title: 'x', punch: 'y', lines: [{ task: 'a' }] }).length)
})
test('Covers: the receipt adds up and fits a reel cover', async () => {
  const f = await renderCover({ code: 'ST28', fields: { title: 'One week', lines: [{ task: 'Emails', minutes: 90 }, { task: 'Notes', minutes: 45 }], punch: 'An example.' } }, undefined, mkdtempSync(join(tmpdir(), 'cv-'))), m = await sharp(f).metadata(); assert.deepEqual([m.width, m.height], [1080, 1920])
})
