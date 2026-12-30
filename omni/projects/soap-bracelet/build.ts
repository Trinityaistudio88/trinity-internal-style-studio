// Soap you wear on your wrist: the product reinvention model with shots from the 3D camera.
// node projects/soap-bracelet/build.ts <folder with a..e frame folders> <out folder>
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { develop } from '../../src/cinema.ts'
import { renderReel } from '../../src/render.ts'
const [src, out] = process.argv.slice(2).map((x) => resolve(x)), clips = join(out, 'clips'); mkdirSync(clips, { recursive: true })
const SHOTS: [string, number, string, string][] = [['a', 3, 'What if soap was never a bar?', 'never'], ['b', 3, 'Same shape. Every single day.', 'Same shape.'], ['c', 4, 'So we took it apart', 'apart'], ['d', 3.2, 'One link for each wash', 'each wash'], ['e', 4.8, 'Soap you wear on your wrist', 'wear']]
let t = 0; const scenes: any[] = [], own: any[] = []
for (const [k, secs, text, accent] of SHOTS) {
  const seq = join(out, 'frames-' + k), files = readdirSync(join(src, k)).filter((f) => /^\d{4}\.png$/.test(f)).sort(); mkdirSync(seq, { recursive: true }); files.forEach((f, i) => copyFileSync(join(src, k, f), join(seq, String(i + 1).padStart(4, '0') + '.png')))
  const location = join(clips, k + '.mp4'); if (!existsSync(location)) await develop(seq, files.length / secs, secs, location); own.push({ key: 'own-' + k, use: 'show', location, seconds: secs, width: 1080, height: 1920, note: '', name: k })
  scenes.push({ start: +t.toFixed(2), end: +(t += secs).toFixed(2), layout: k === 'a' ? 'hook' : 'statement', text, accent, images: ['own-' + k], show: 'full' })
}
scenes.push({ start: +t.toFixed(2), end: +(t + 3).toFixed(2), layout: 'cta', text: 'Make it impossible to ignore', accent: 'impossible', items: ['A product concept by Trinity Ad'] })
console.log(await renderReel({ scenes, images: [], own }, join(out, 'soap-bracelet.mp4')))
