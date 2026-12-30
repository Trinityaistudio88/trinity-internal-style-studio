// Ready-to-post packages for the finished pieces: words, subtitles, alt text and a manifest per platform.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sha, type Row } from './db.ts'
import { validate, type Pub } from './publishing.ts'
const stamp = (f: number, fps: number) => { const ms = Math.round((f / fps) * 1000), p = (n: number, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}` }
export const srt = (captions: [number, number, string][], fps: number) => captions.map(([a, b, t], i) => `${i + 1}\n${stamp(a, fps)} --> ${stamp(b, fps)}\n${t}\n`).join('\n')
export function writePackages(copy: Row, src: string, out: string, timeline: Row) {
  const all: Row[] = []
  for (const piece of copy.pieces as Row[]) {
    const d = join(out, piece.id); mkdirSync(d, { recursive: true })
    const media = (piece.files as string[]).map((f, i) => { const to = join(d, f.split('/').at(-1)!); copyFileSync(join(src, f), to); return { file: f.split('/').at(-1)!, checksum: sha(readFileSync(to)), altText: piece.alt[i] } })
    if (piece.cover) copyFileSync(join(src, piece.cover), join(d, 'cover.png'))
    if (piece.contentType === 'reel') writeFileSync(join(d, 'subtitles.srt'), srt(timeline.captions, timeline.fps))
    for (const [platform, words] of Object.entries(piece.platforms as Row)) {
      const [w, h] = piece.contentType === 'reel' ? [1080, 1920] : [1080, 1350]
      // Limits are checked with a sample account and date. The real ones come with the owner's approval.
      const pub: Pub = { platform: platform as Pub['platform'], accountId: 'sample', contentType: piece.contentType, ...words, publishAt: new Date(Date.now() + 864e5).toISOString(), media: media.map((m) => ({ url: 'https://sample.invalid/' + m.file, type: piece.contentType === 'reel' ? 'video/mp4' : 'image/png', checksum: m.checksum, width: w, height: h, altText: m.altText, ...(piece.contentType === 'reel' ? { seconds: 30 } : {}) })) }
      const problems = validate(pub); writeFileSync(join(d, `${platform}.txt`), [words.title && `TITLE\n${words.title}`, `CAPTION\n${words.caption}`, `HASHTAGS\n${words.hashtags.map((x: string) => '#' + x).join(' ')}`].filter(Boolean).join('\n\n') + '\n'); all.push({ piece: piece.id, platform, ok: !problems.length, problems })
    }
    writeFileSync(join(d, 'package.json'), JSON.stringify({ id: piece.id, contentType: piece.contentType, media, platforms: piece.platforms, status: 'Not approved, not scheduled', needs: ['Independent review at 99 on every unit', 'Owner approval of the exact batch', 'Connected account in GoHighLevel'] }, null, 2))
  }
  return all
}
if (import.meta.main) { const R = join(import.meta.dirname, '..'), j = (f: string) => JSON.parse(readFileSync(join(R, f), 'utf8')); console.log(writePackages(j('projects/copy.json'), process.argv[2], process.argv[3], j('workers/remotion/timeline.json'))) }
