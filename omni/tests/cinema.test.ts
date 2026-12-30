// The studio's 3D camera: only listed choices reach it, bad plans are refused, and finished shots are used again.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const home = mkdtempSync(join(tmpdir(), 'cine-')), fake = join(home, 'python'), log = join(home, 'calls')
// A stand-in camera that writes plain frames, so the test takes seconds.
writeFileSync(fake, `#!/bin/sh\necho x >> ${log}\nn=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['frames'])" "$2")\nffmpeg -v error -y -f lavfi -i "testsrc2=s=576x1024:r=20" -frames:v $n "$3/%04d.png"\n`, { mode: 0o755 }); process.env.FILM_PYTHON = fake
const { filmProblems, filmShot, shotSpec, FILM_SCHEMA } = await import('../src/cinema.ts')
const film = { form: 'bracelet', material: 'soap', set: 'halo', move: 'push', frame: 'wide', color: '#FF6A00', wet: true }, scene = (x = {}, o = {}) => ({ start: 0, end: 3, layout: 'hook', text: 'Hi', film: { ...film, ...x }, ...o })
test('Cinema: a plan can only ask for shots the camera knows', () => {
  assert.deepEqual(filmProblems([scene()]), []); assert.match(filmProblems([scene({ form: 'woman' })])[0], /form must be one of/); assert.match(filmProblems([scene({ color: 'red; import os' })])[0], /hex/); assert.match(filmProblems([scene({}, { images: ['own-1'] })])[0], /pictures/); assert.match(filmProblems([scene({}, { end: 9 })])[0], /six seconds/); assert.match(filmProblems(Array.from({ length: 6 }, () => scene())).at(-1)!, /limit is five/)
  assert.ok(!('evil' in shotSpec({ ...film, evil: 1 }, 3))); assert.equal(FILM_SCHEMA.required.length, 5)
})
test('Cinema: the filming script knows every choice the planner may make', () => { const py = readFileSync(join(import.meta.dirname, '../workers/cinema/film.py'), 'utf8'); for (const k of ['form', 'material', 'set', 'move', 'frame']) for (const v of (FILM_SCHEMA.properties as any)[k].enum) assert.ok(py.includes(`'${v}'`), `${k} ${v}`) })
test('Cinema: a shot is developed to full size and the right length, then reused', async () => {
  const a = await filmShot(film, 2, join(home, 'film')), p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', a.location], { encoding: 'utf8' })).streams[0]
  assert.deepEqual([p.width, p.height, p.r_frame_rate], [1080, 1920, '30/1']); assert.ok(Math.abs(+p.duration - 2) < 0.05, p.duration); const t = statSync(a.location).mtimeMs
  const b = await filmShot(film, 2, join(home, 'film')); assert.equal(b.location, a.location); assert.equal(statSync(b.location).mtimeMs, t); assert.equal(readFileSync(log, 'utf8').trim().split('\n').length, 1); assert.ok(!existsSync(a.location.replace('.mp4', '')))
})
