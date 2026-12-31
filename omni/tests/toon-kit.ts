// A small animation studio for tests. Claude, ChatGPT, LTX and GoHighLevel are simulated; the video and sound are really made.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import type { Exec } from '../src/adapters.ts'
import { keysFrom, serveOne } from '../src/budget.ts'
import { Store, now, type Row } from '../src/db.ts'
import { seedProviders, verify } from '../src/governance.ts'
import { runOne } from '../src/queue.ts'
import { setControl } from '../src/brain.ts'
import { toonHandlers } from '../src/toon/make.ts'
import * as T from '../src/toon/studio.ts'
process.env.TRI_PUBLIC_URL = 'https://studio.test'; process.env.TRI_MEDIA_SECRET = 'media-secret-for-tests-only'
const tmp = mkdtempSync(join(tmpdir(), 'toon-')), clip = join(tmp, 'clip.mp4')
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=108x192:r=24:d=10.04,scale=1080:1920:flags=neighbor', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', clip])
export const shot = (n: number) => ({ picture: 'Bean stands on a table ' + n, characters: ['Bean'], motion: 'Bean grows ' + n, camera: 'static', sounds: [{ at: n * 5, kind: 'pop' }] })
export const STORY = { title: 'Hot pepper', look: 'soft 3D', mood: 'playful', coverAt: 3, youtubeTitle: 'She ate the pepper', caption: 'Never leave the pepper out.', hashtags: ['#cartoon', 'funny animals'], shots: [shot(1), shot(2), shot(3)] }
const YES = new Proxy({ findings: [], fix: '', score: 95 } as Row, { get: (o, k) => (k in o ? o[k as string] : true) })
export type Script = { picture?: (n: number) => Row; motion?: (n: number) => Row; final?: (n: number) => Row; draw?: () => void }
export async function studio(o: Script = {}) {
  const data = mkdtempSync(join(tmpdir(), 'toon-d-')), main = new Store(), t = new Store(); seedProviders(main); verify(main, 'claude-code', 't'); verify(main, 'codex-image', 't')
  const retries: string[] = [], n = { file: 0, ideas: 0, picture: 0, motion: 0, final: 0, draw: 0, post: 0 }, log: Row[] = [], sent: Row[] = [], keys = keysFrom({ LTX_API_KEY: 'k' } as any)
  main.run("insert into studio_settings (id,value,updated_at) values ('ai_connected',?,?)", { 'ltx-video': true }, now())
  const flat = (r: Row, keys: string[]) => Object.fromEntries(keys.map((k) => [k, r[k]]))
  const run: Exec = async (cmd: string, args: string[], x: any) => {
    if (cmd === 'codex') { n.draw++; o.draw?.(); log.push({ draw: x.input, refs: args.filter((a) => a.startsWith('/')) }); await sharp({ create: { width: 1080, height: 1920, channels: 3, background: { r: n.draw * 9 % 255, g: 120, b: 200 } } }).png().toFile(join(x.cwd, `p${n.draw}.png`)); return { code: 0, stdout: '', stderr: '' } }
    const sys = args[args.indexOf('--append-system-prompt') + 1], schema = JSON.parse(args[args.indexOf('--json-schema') + 1]), i = JSON.parse(x.input!), need = schema.required as string[]
    const a: Row = /character designer/.test(sys) ? { allowed: true, why: '', sheet: 'Round, green, 2 arms' } : /You write ideas/.test(sys) ? { ideas: Array.from({ length: 20 }, (_, k) => ({ title: `Idea ${++n.ideas}`, gag: `joke number${n.ideas} thing${n.ideas} place${n.ideas}`, opening: 'o', twist: 't', loop: 'l', characters: ['Bean'] })) } : /hard judge/.test(sys) ? { scores: i.ideas.map((_: Row, index: number) => ({ index, score: index, reason: '' })) } : /You direct/.test(sys) ? STORY
      : flat(/story critic/.test(sys) ? YES : /picture inspector/.test(sys) ? { ...flat(YES, need), ...o.picture?.(++n.picture) } : /motion inspector/.test(sys) ? { ...flat(YES, need), ...o.motion?.(++n.motion) } : { ...flat(YES, need), ...o.final?.(++n.final) }, need)
    return { code: 0, stdout: JSON.stringify({ is_error: false, structured_output: a }), stderr: '' }
  }
  const http = (async (u: any, r: any = {}) => { const J = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s }); if (r.method === 'POST') { n.post++; sent.push(JSON.parse(r.body)); return J({ id: 'j' + n.post }) } return /files/.test(String(u)) ? new Response(Buffer.concat([readFileSync(clip), Buffer.from([0, 0, 0, 12, 0x66, 0x72, 0x65, 0x65, 0, 0, (++n.file) >> 8, n.file & 255])])) : J({ status: 'completed', result: { video_url: 'https://files.test/a.mp4' } }) }) as unknown as typeof fetch
  const h = toonHandlers(main, data, { run, every: 5 })
  const work = async (max = 80) => { let last: Row | null = null; for (let k = 0; k < max; k++) { let on = true; const pay = (async () => { while (on) { await serveOne(main, keys, data, { http, pause: 1, only: 'ltx-video' }); await new Promise((r) => setTimeout(r, 5)) } })(); const j = await runOne(t, h); on = false; await pay; if (!j) break; last = j; if (j.status === 'queued') { retries.push(`${j.type}: ${j.error}`); t.run('update production_jobs set run_after=0 where id=?', j.id) } } return last }
  const { uploadImage } = await import('../src/images.ts'), png = (await sharp({ create: { width: 600, height: 800, channels: 3, background: '#3a7' } }).png().toBuffer()).toString('base64')
  const up = await uploadImage(t, T.toonDir(data), 'bean.png', png); T.saveCharacter(t, { name: 'Bean', notes: 'curious', images: [up.id] }); await work()
  const G = { posts: [] as Row[], accounts: async () => [{ id: 'ig-toon', platform: 'instagram', name: 'Bean IG' }, { id: 'yt-toon', platform: 'youtube', name: 'Bean YT' }, { id: 'ig-tri', platform: 'instagram', name: 'Trinity IG' }], create: async (b: Row) => { G.posts.push(b); return { id: 'post' + G.posts.length } }, get: async (): Promise<Row> => ({ status: 'scheduled' }) }
  return { retries, main, t, data, n, log, sent, work, G, h, keys, http, img: up.id }
}
export const model = (t: Store, m = 'ltx-2-3-fast') => { T.write(t, 'toon', { ...T.settings(t), model: m }); setControl(t, { autopilot: true }) }
export const make = async (x: Awaited<ReturnType<typeof studio>>, k = 1) => { const { enqueue } = await import('../src/queue.ts'), out: string[] = []; for (let i = 0; i < k; i++) { const c = T.newEpisode(x.t, { title: 'E' + i, gag: 'g' + i }, { publishAt: T.nextSlots(x.t, 1)[0], model: 'ltx-2-3-fast' }); enqueue(x.t, 'toon_direct', { campaign: c }, { campaign: c }); out.push(c) } await x.work(); return out }
// Pretends an owner already said yes to some videos.
export const yes = (t: Store, n: number) => { for (let i = 0; i < n; i++) T.status(t, T.newEpisode(t, { title: 'old' }, { publishAt: '2026-01-01T00:00:00.000Z', model: 'ltx-2-3-fast' }), 'OWNER_OK') }
