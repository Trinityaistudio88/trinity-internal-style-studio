// The studio's own camera. Product shots are modelled, lit and filmed on this computer with Blender, so they cost nothing.
// It films objects only: never people, never a logo, never words.
import { program } from './run.ts'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sha, stable } from './db.ts'
type Row = Record<string, any>
const SCRIPT = join(import.meta.dirname, '../workers/cinema/film.py'), PYTHON = process.env.FILM_PYTHON ?? '/opt/film/bin/python'
const SOURCES = ['film.py', 'pills.py', 'soap-mark.png']
const FORMS = ['bar', 'beads', 'bracelet', 'morph', 'bottle', 'jar', 'tube', 'box', 'drop', 'candle', 'sphere', 'cup', 'blister', 'capsules', 'pop', 'lather', 'usedbar']
export const FILM = { form: FORMS, material: ['soap', 'glass', 'matte', 'metal', 'wax', 'ceramic', 'liquid', 'paper'], set: ['stone', 'halo', 'void'], move: ['push', 'orbit', 'slide', 'rise', 'pull', 'still'], frame: ['wide', 'close', 'macro'] } as const
export const FILM_SCHEMA = { type: 'object', properties: { ...Object.fromEntries(Object.entries(FILM).map(([k, v]) => [k, { enum: v }])), color: { type: 'string' }, wet: { type: 'boolean' }, bubbles: { type: 'boolean' }, turn: { type: 'boolean' } }, required: ['form', 'material', 'set', 'move', 'frame'] }
export const cinemaReady = () => existsSync(PYTHON)
export const FILM_RULES = `You also have a real 3D camera that films a product concept with true light, reflections, water and depth of field. Give a scene a film object to use it: form (${FILM.form.join(', ')}; morph breaks a bar into blocks that fly into a bracelet; five are complete scenes with their own set and camera: blister is a pack of ten capsules with one out, capsules is light passing over the pack, pop is one capsule breaking through the foil, lather is water turning a capsule into foam, usedbar is a tired bar of soap that everybody shares), material (${FILM.material.join(', ')}), set (stone is a black wet floor, halo adds an orange ring of light, void is plain black), move (${FILM.move.join(', ')}), frame (wide, close, macro), color as a hex value, and wet, bubbles or turn when they help. The product must be understood in one second with the sound off and the words covered: choose a familiar object used in a new way, show the old problem first, then the gesture, then the result, and never a shape people have to decode. Use film for product reels when the owner supplied no pictures or clips of that product. A filmed scene has no images, lasts 2 to 6 seconds, and carries at most eight words. Use up to five filmed scenes, change the frame size on every cut, open on a filmed scene, put the turn near two thirds, and finish on the hero in the halo. It is a concept, so say concept on screen once and never claim the product can be bought. Film cannot show people, logos, labels or words.`
// What the camera cannot do is refused before anything is rendered.
export function filmProblems(scenes: Row[]): string[] {
  const p: string[] = [], shots = scenes.filter((x) => x.film)
  for (const x of shots) {
    const at = `scene at ${x.start}s`
    for (const [k, v] of Object.entries(FILM)) if (!(v as readonly string[]).includes(x.film[k])) p.push(`${at}: film ${k} must be one of ${v.join(', ')}`)
    if (x.film.color && !/^#[0-9a-f]{6}$/i.test(x.film.color)) p.push(`${at}: film color must be a hex value`)
    if (x.images?.length) p.push(`${at}: a filmed scene cannot also hold pictures`)
    if (x.end - x.start > 6.01) p.push(`${at}: a filmed scene lasts six seconds at most`)
  }
  if (shots.length > 5) p.push(`${shots.length} filmed scenes, the limit is five`)
  if (shots.length && !cinemaReady()) p.push('the 3D camera is not installed on this computer')
  return p
}
const linear = (h: string) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4) })
// The camera's own settings for a shot. Slow moves need ten pictures a second, the lab fills in the rest. Only listed choices reach the renderer.
export function shotSpec(f: Row, seconds: number) {
  const pick = Object.fromEntries(Object.keys(FILM).map((k) => [k, f[k]])), macro = f.frame === 'macro'
  return { ...pick, ...(f.color ? { color: linear(f.color) } : {}), frames: Math.min(240, Math.ceil(seconds * (f.form === 'morph' ? 15 : 10))), step: 1, w: 504, h: 896, samples: 12, exposure: 0.6, height: macro ? 2 : f.form === 'bracelet' || f.form === 'morph' ? 0.6 : 1.5, angle: f.move === 'orbit' ? -45 : macro ? -28 : -14, ...(macro ? { lens: 85, fstop: 2 } : {}), wet: f.wet ? (macro ? 240 : 140) : 0, bubbles: f.bubbles ? 16 : 0, turn: f.turn ? 38 : 0, lift: f.form === 'bracelet' && f.set === 'halo' ? 0.75 : 0, sweep: f.move === 'still' || f.move === 'push' ? 1 : 0 }
}
// The camera reports every frame, so twenty silent minutes mean it hangs. The lab is silent, so it only has a total.
const run = (cmd: string, args: string[], beat: () => void, limit: { timeoutMs: number; quietMs?: number }) => program(cmd, args, { ...limit, env: { PATH: process.env.PATH, HOME: process.env.HOME ?? '/tmp', LANG: 'C.UTF-8' }, onOutput: beat }).catch((e) => { throw new Error('Filming failed: ' + e.message) })
// The lab: smooth motion, bloom around bright edges, a warm grade, then full size.
export const LAB = "split[a][b];[b]curves=all='0/0 0.6/0 1/1',gblur=sigma=14[g];[a][g]blend=all_mode=screen:all_opacity=0.4,eq=contrast=1.07:saturation=1.1:gamma=1.05,scale=1080:1920:flags=lanczos,unsharp=5:5:0.6,format=yuv420p"
export async function develop(frames: string, fps: number, seconds: number, out: string, beat: () => void = () => {}) {
  await run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-start_number', '1', '-i', join(frames, '%04d.png'), '-filter_complex', `[0:v]tpad=stop_mode=clone:stop_duration=1,minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,format=gbrp,${LAB}[v]`, '-map', '[v]', '-t', String(seconds), '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-g', '15', out], beat, { timeoutMs: 45 * 60_000 })
  return out
}
// A shot already filmed is reused, and a stopped one carries on from its last frame.
export async function filmShot(film: Row, seconds: number, dir: string, beat: () => void = () => {}) {
  const spec = shotSpec(film, seconds), key = sha(stable({ spec, seconds, code: sha(SOURCES.map((x) => readFileSync(join(SCRIPT, '..', x)).toString('base64')).join()), LAB })).slice(0, 20), out = join(dir, key + '.mp4'), work = join(dir, key)
  if (!existsSync(out)) {
    mkdirSync(work, { recursive: true }); writeFileSync(join(work, 'spec.json'), JSON.stringify(spec))
    await run(PYTHON, [SCRIPT, join(work, 'spec.json'), work], beat, { timeoutMs: 4 * 3600_000, quietMs: 20 * 60_000 })
    await develop(work, spec.frames / seconds, seconds, out + '.part.mp4', beat); renameSync(out + '.part.mp4', out); rmSync(work, { recursive: true, force: true })
  }
  return { location: out, seconds }
}
