// Makes the moving preview of every reel design. The same small story in each one, so they can be compared. node web/looks.ts [id ...]
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LOOKS } from '../src/looks.ts'
import { renderComposition } from '../src/render.ts'
const dir = join(import.meta.dirname, '../library/looks'), src = 'data:image/jpeg;base64,' + readFileSync(join(dir, 'sample.jpg')).toString('base64'), ask = process.argv.slice(2), tmp = mkdtempSync(join(tmpdir(), 'look-'))
const scenes = [
  { start: 0, end: 2, layout: 'hook', text: 'What if soap came in a capsule?', accent: 'capsule?' },
  { start: 2, end: 4.4, layout: 'steps', text: 'One capsule. One wash.', accent: 'One wash.', items: ['Press one out', 'Add water', 'Wash your hands'] },
  { start: 4.4, end: 6.6, layout: 'statement', text: 'Ten in every pack', accent: 'Ten', pictures: [{ src, w: 1080, h: 1920 }], fill: true },
  { start: 6.6, end: 8.6, layout: 'cta', text: 'Make it impossible to ignore', accent: 'impossible' }]
for (const l of LOOKS.filter((l) => !ask.length || ask.includes(l.id))) {
  const raw = await renderComposition('Generic', { scenes, images: [], look: l.id }, join(tmp, l.id + '.mp4'), () => {}, 0.5)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-vf', 'scale=432:768', '-an', '-c:v', 'libx264', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', join(dir, l.id + '.mp4')])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1.2', '-i', raw, '-frames:v', '1', '-vf', 'scale=432:768', '-q:v', '4', join(dir, l.id + '.jpg')])
  console.log(l.id)
}
rmSync(tmp, { recursive: true, force: true })
