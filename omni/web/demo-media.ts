// Makes the sample pieces of the preview with the real renderer, the real editor data and the real inspection: node web/demo-media.ts <demo folder>/media <folder with the five soap stills>
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { renderSlides } from '../src/render.ts'
import { inspectFile } from '../src/inspect.ts'
import { LOOKS, looks } from '../src/looks.ts'
const out = process.argv[2], src = process.argv[3], sp = { w: 1080, h: 1350 }, J = (n: string, x: unknown) => writeFileSync(join(out, n + '.json'), JSON.stringify(x)); mkdirSync(join(out, 'looks'), { recursive: true })
for (const l of LOOKS) for (const e of ['mp4', 'jpg']) copyFileSync(join(import.meta.dirname, `../library/looks/${l.id}.${e}`), join(out, 'looks', `${l.id}.${e}`))
J('looks', looks())
const pics = [1, 2, 3, 4, 5].map((n) => ({ key: 'photo' + n, id: 'p' + n, name: `soap-still-${n}.jpg`, checksum: `still-${n}.jpg`, w: 1080, h: 1350 })); for (const n of [1, 2, 3, 4, 5]) await sharp(join(src, n + '.png')).jpeg({ quality: 88 }).toFile(join(out, `still-${n}.jpg`))
const soap = [['Soap, one wash at a time', 'one wash', 'Ten little capsules in a foil pack.'], ['A bar gets passed around', 'passed around', 'Everyone uses it. It never really dries.'], ['So we sealed every wash', 'sealed', 'Each capsule holds one fresh portion.'], ['Press one out', '', 'The foil opens. The other nine stay closed.'], ['Add water. Wash. Done.', 'Done.', 'A concept by Trinity AI. Would you use it?']].map(([title, accent, body], i) => ({ title, accent, body, images: ['photo' + (i + 1)], show: 'full' }))
const jobs = [['Five jobs to hand to an AI agent', '', 'Start with one.'], ['Sort the inbox', 'inbox', 'It reads, labels and drafts. You press send.'], ['Prepare every call', 'every call', 'One page before you dial: who they are, what they asked, what is open.'], ['Turn notes into tasks', 'tasks', 'Talk for two minutes. Get a list with names and days.'], ['Watch the numbers', 'numbers', 'It checks each morning and speaks up only when something moves.'], ['Answer the same question once', 'once', 'Write it well one time. The agent reuses your words.'], ['Which one would you hand over first?', 'first', 'Save this and start with the job you like least.']].map(([title, accent, body], i) => ({ title, accent, body, images: [], ...(i === 3 ? { ground: 'white' } : i === 5 ? { align: 'center', place: 'middle' } : {}) }))
const cover = { code: 'ST26', fields: { line1: 'Five jobs', line2: 'to hand', power: 'AGENT', line3: 'this week' } }, seen: Record<string, unknown> = {}
for (const [id, name, copy, own, cv] of [['s6', 'soap', soap, pics.map((p) => ({ ...p, use: 'show', location: join(src, p.checksum.replace(/\D/g, '') + '.png'), width: 1080, height: 1350 })), null], ['s2', 'slide', jobs, [], cover]] as const) {
  const f = await renderSlides(copy as any, [], sp, join('/tmp', 'demo-' + name), own as any, cv as any), list = []
  for (const [i, x] of f.entries()) { await sharp(x).jpeg({ quality: 88 }).toFile(join(out, `${name}-0${i + 1}.jpg`)); list.push({ file: 'carousel ' + (i + 1), kind: 'slide', at: new Date().toISOString(), seen: await inspectFile({ kind: 'slide', location: x }, { copy: copy[i], unit: 'slide ' + (i + 1), ...(cv && !i ? { styled: true, words: Object.values(cv.fields).join(' ') } : {}) }) }) }
  seen[id] = list
}
J('evidence', seen); J('edit', { s6: { locked: null, version: 1, format: 'carousel', ...sp, copy: soap, scenes: null, look: null, cover: null, images: pics, logo: null }, s2: { locked: null, version: 1, format: 'carousel', ...sp, copy: jobs, scenes: null, look: null, cover: { ...cover, face: false }, images: [], logo: null } })
