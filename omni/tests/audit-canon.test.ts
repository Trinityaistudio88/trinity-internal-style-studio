// The audit's P1s about canon and rights: orange is always measured, and every file has a licence and an origin.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { Store } from '../src/db.ts'
import { COVERS, chooseCover } from '../src/covers.ts'
import { createCampaign } from '../src/director.ts'
import { CANON } from '../src/policy.ts'
import { checkSite, renderCover } from '../src/render.ts'
import { checkImage, checkVideo, orangeShare } from '../src/sentinel.ts'
const ROOT = join(import.meta.dirname, '..'), REPO = join(ROOT, '..'), dir = () => mkdtempSync(join(tmpdir(), 'canon-')), text = (f: string) => readFileSync(join(REPO, f), 'utf8')
const orange = (x: { check: string; ok: boolean; value: unknown }[]) => x.find((f) => f.check.startsWith('orange share'))!

test('P1 orange: the canon is #FF6A00 on at most 10%, and it is the only canon in the repository', () => {
  assert.equal(CANON.colors.orange, '#FF6A00'); assert.equal(CANON.orangeMaxShare, 0.1)
  for (const f of ['README.md', 'index.html', 'omni/web/style-studio.html', 'omni/projects/carousel.ts', 'omni/workers/remotion/kit.tsx']) { assert.doesNotMatch(text(f), /E86A17/i, f); assert.doesNotMatch(text(f), /orange (?:`?#FF6A00`? )?(?:histogram )?≤ ?5%/, f) }
})
test('P1 orange: an owner photo, a cover and a film are measured like everything else', async () => {
  const d = dir(), hero = join(ROOT, 'library/brand/01-founder-hero.webp'), m = await sharp(hero).metadata(), r = orange(await checkImage(hero, m.width!, m.height!))
  assert.equal(r.ok, false); assert.match(String(r.value), /^2\d(\.\d+)?%$/)
  assert.equal(orange(await checkImage(join(ROOT, 'library/brand/founder-portrait-bw.jpeg'), 1, 1)).ok, true)
  const clip = join(d, 'c.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=0xFF6A00:s=270x480:r=30:d=1', '-f', 'lavfi', '-i', 'anullsrc', '-shortest', '-pix_fmt', 'yuv420p', clip], { timeout: 60_000 })
  const v = orange(await checkVideo(clip, { w: 270, h: 480, fps: 30, seconds: 1, samples: 2 })); assert.equal(v.ok, false); assert.match(String(v.value), /%$/)
  for (const f of ['src/sentinel.ts', 'src/handlers.ts', 'src/policy.ts']) assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /not measured/, f)
})
test('P1 orange: a website is measured on every screen width', { timeout: 120_000 }, async () => {
  const d = dir(), page = (c: string) => writeFileSync(join(d, 'index.html'), `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>x</title><style>body{margin:0;background:${c};color:#000}section{height:3000px}</style><main><section><h1>Title</h1></section></main></html>`)
  const shares = async () => (await checkSite(d, join(d, 'shots'))).filter((x) => x.check.includes('orange share'))
  page('#FF6A00'); let r = await shares(); assert.equal(r.length, 3); assert.ok(r.every((x) => !x.ok)); page('#000'); r = await shares(); assert.ok(r.every((x) => x.ok))
})
const F: Record<string, any> = { ST26: { line1: 'How to', line2: 'make', power: 'MONEY', line3: 'move' }, ST29: { line1: 'How to', line2: 'SYSTEM', branches: [1, 2, 3].map((i) => ({ name: 'Step ' + i, points: ['One small thing', 'Two small things', 'Three'] })) }, ST32: { number: '12', word1: 'REQUESTS', word2: 'FOR', word3: 'CLAUDE' }, ST33: { lead: 'One idea', topic: 'SOAP', payoff: 'Same thing, three prices', labels: ['PLAIN', 'Velvet', 'NORD'] } }
test('P1 orange: every cover the studio can choose stays within the canon, the others wait', { timeout: 120_000 }, async () => {
  const ready = COVERS.filter((c) => !c.needs).map((c) => c.code); assert.deepEqual(ready, Object.keys(F))
  for (const [code, h] of ready.flatMap((c) => [[c, 1350], [c, 1920]] as [string, number][])) { const o = await orangeShare(await renderCover({ code, fields: F[code] }, undefined, dir(), h)); assert.ok(o <= 0.1, `${code} at ${h} is ${(o * 100).toFixed(1)}% orange`) }
  for (const code of ['ST27', 'ST28']) { assert.equal(chooseCover('x', [], code), null); assert.throws(() => createCampaign(new Store(), `Use ${code} for a carousel about time`, { format: 'carousel' }), /10% orange/) }
})

test('P1 licence: the repository says who owns it and that it is not for others', () => {
  const l = text('LICENSE'); assert.match(l, /All rights reserved/i); assert.match(l, /No licen[cs]e/i); assert.equal(l, readFileSync(join(ROOT, 'LICENSE'), 'utf8'), 'the copy that goes into the Docker image')
  const p = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); assert.equal(p.license, 'UNLICENSED'); assert.equal(p.private, true)
})
test('P1 provenance: every picture, film, sound and font has a recorded origin, and the owner originals are unchanged', () => {
  const doc = readFileSync(join(ROOT, 'PROVENANCE.md'), 'utf8'), media = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', timeout: 20_000 }).split('\0').filter((f) => /\.(webp|jpe?g|png|mp4|wav|woff2|pdf|xlsx|skill)$/i.test(f))
  assert.ok(media.length > 25); for (const f of media) assert.ok(doc.includes('`' + f + '`'), f + ' has no recorded origin')
  for (const x of JSON.parse(readFileSync(join(ROOT, 'library/brand/reference-manifest.json'), 'utf8'))) assert.equal(createHash('sha256').update(readFileSync(join(ROOT, 'library/brand', x.path.split('/').at(-1)))).digest('hex'), x.sha256, x.path)
})
test('P1 provenance: each font travels with its own licence, and every package licence is known', () => {
  for (const f of ['archivo', 'inter', 'instrument-serif']) assert.match(readFileSync(join(ROOT, 'workers/remotion/fonts', `OFL-${f}.txt`), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/i)
  const doc = readFileSync(join(ROOT, 'PROVENANCE.md'), 'utf8'), kinds = new Set(Object.entries(JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')).packages as Record<string, any>).filter(([k]) => k).map(([, v]) => v.license ?? 'missing'))
  for (const k of kinds) assert.ok(doc.includes('`' + k + '`'), k + ' is not in PROVENANCE.md'); assert.ok(existsSync(join(ROOT, 'node_modules')))
})
