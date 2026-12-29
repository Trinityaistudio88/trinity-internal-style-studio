// Writes the real library, series and written plan as files for the preview: node web/demo-data.ts <demo folder>/media
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { Store } from '../src/db.ts'
import { ingestBundled, library, references } from '../src/skills.ts'
import { COVERS } from '../src/covers.ts'
import { loadProgram, seedBrain, series } from '../src/brain.ts'
const out = process.argv[2], s = new Store(), start = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }); mkdirSync(out, { recursive: true })
ingestBundled(s); seedBrain(s); loadProgram(s, start); const w = (n: string, x: unknown) => writeFileSync(join(out, n + '.json'), JSON.stringify(x))
w('library', library(s)); w('references', references(s)); w('series', series(s)); w('products', s.all('select * from commercial_products order by name')); w('calendar', { start, rows: s.all('select id,publish_at,topic,hook,format,status,raw from content_calendar order by publish_at') })
w('covers', ['ST26', 'ST27', 'ST28', 'ST29', 'ST32', 'ST33', 'ST30', 'ST31'].map((c) => ({ code: c, name: COVERS.find((x) => x.code === c)!.name, needs: /30|31/.test(c) ? 'a real side profile photo of the owner' : null, image: /30|31/.test(c) ? null : 'data:image/webp;base64,' + readFileSync(join(import.meta.dirname, `../library/brand/covers/${c}.webp`)).toString('base64') })))
for (const [f, n] of [['01-founder-hero.webp', 'founder'], ['founder-portrait-bw.jpeg', 'portrait']]) await sharp(join(import.meta.dirname, '../library/brand', f)).resize(700).jpeg({ quality: 82 }).toFile(join(out, n + '.jpg'))
