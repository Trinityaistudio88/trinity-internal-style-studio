// One capsule, one wash: soap in a blister pack, filmed by workers/cinema/pills.py.
// node projects/soap-pills/build.ts <folder with shot folders> <out folder>
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { develop } from '../../src/cinema.ts'
import { renderReel } from '../../src/render.ts'
const [src, out] = process.argv.slice(2).map((x) => resolve(x)), clips = join(out, 'clips'); mkdirSync(clips, { recursive: true })
const SHOTS: [string, number, string, string][] = [['old', 3, 'One bar. Everybody’s hands.', 'Everybody’s'], ['sweep', 3, 'What if soap came like this?', 'like this?'], ['pop', 3.6, 'Press one out', 'Press'], ['wash', 4, 'Add water', 'water'], ['hero', 4.4, 'One capsule. One wash.', 'One wash.']]
let t = 0; const scenes: any[] = [], own: any[] = []
for (const [k, secs, text, accent] of SHOTS) {
  const seq = join(out, 'frames-' + k), files = readdirSync(join(src, k)).filter((f) => /^\d{4}\.png$/.test(f)).sort(); mkdirSync(seq, { recursive: true }); files.forEach((f, i) => copyFileSync(join(src, k, f), join(seq, String(i + 1).padStart(4, '0') + '.png')))
  const location = join(clips, k + '.mp4'); if (!existsSync(location)) await develop(seq, files.length / secs, secs, location); own.push({ key: 'own-' + k, use: 'show', location, seconds: secs, width: 1080, height: 1920, note: '', name: k })
  scenes.push({ start: +t.toFixed(2), end: +(t += secs).toFixed(2), layout: k === 'old' ? 'hook' : 'statement', text, accent, images: ['own-' + k], show: 'full' })
}
scenes.push({ start: +t.toFixed(2), end: +(t + 3).toFixed(2), layout: 'cta', text: 'Make it impossible to ignore', accent: 'impossible', items: ['A product concept by Trinity Ad'] })
console.log(await renderReel({ scenes, images: [], own }, join(out, 'soap-pills.mp4')))
