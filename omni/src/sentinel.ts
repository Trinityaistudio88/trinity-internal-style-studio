// SENTINEL: measured checks first, then an independent creative review of every unit. The lowest unit decides.
import { capture } from './run.ts'
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { Store, id, now, sha, type Row } from './db.ts'
import { CANON, GATES } from './policy.ts'
// r2: the reviewer is never a model that made the piece. r3: every unit has its own score. r4: the owner's fourteen points. Older scores are not reused.
export const RUBRIC_VERSION = 'r4'
export type Finding = { check: string; ok: boolean; value: unknown; want?: string }
// Share of pixels that read as the accent orange, by hue and saturation, so gold and skin tones do not count.
export async function orangeShare(img: string | Buffer): Promise<number> {
  const { data, info } = await sharp(img).resize(270).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let n = 0
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]], mx = Math.max(r, g, b), d = mx - Math.min(r, g, b)
    if (mx < 110 || d / mx < 0.62 || mx !== r) continue
    const h = 60 * ((g - b) / d)
    if (h >= 12 && h <= 32) n++
  }
  return n / (info.width * info.height)
}
export async function checkImage(file: string, w: number, h: number): Promise<Finding[]> {
  const m = await sharp(file).metadata(), st = await sharp(file).stats(), o = await orangeShare(file)
  return [
    { check: 'dimensions', ok: m.width === w && m.height === h, value: `${m.width}x${m.height}`, want: `${w}x${h}` },
    { check: 'not blank', ok: Math.max(...st.channels.map((c) => c.stdev)) > 4, value: +Math.max(...st.channels.map((c) => c.stdev)).toFixed(1), want: '> 4' },
    { check: 'orange share', ok: o <= CANON.orangeMaxShare, value: +(o * 100).toFixed(2) + '%', want: '<= 10%' },
    { check: 'file size', ok: readFileSync(file).length < 8e6, value: readFileSync(file).length, want: '< 8 MB' },
  ]
}
export async function checkVideo(file: string, x: { w: number; h: number; fps: number; seconds: number; samples?: number }): Promise<Finding[]> {
  const p = JSON.parse(capture('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]))
  const v = p.streams.find((s: Row) => s.codec_type === 'video'), a = p.streams.find((s: Row) => s.codec_type === 'audio'), dur = +p.format.duration
  const ln = capture('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-vf', 'blackdetect=d=0.4:pix_th=0.04,freezedetect=n=0.0004:d=1.5', '-f', 'null', '-'], { timeout: 600_000, errors: true })
  const tail = ln.slice(ln.lastIndexOf('Summary:')), I = +(tail.match(/I:\s+(-?[\d.]+) LUFS/)?.[1] ?? NaN), TP = +(tail.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1] ?? NaN)
  const [n, d] = v.r_frame_rate.split('/').map(Number), shares: number[] = []
  for (let i = 0; i < (x.samples ?? 15); i++) {
    const buf = capture('ffmpeg', ['-v', 'error', '-ss', String((dur * (i + 0.5)) / (x.samples ?? 15)), '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], { raw: true })
    shares.push(await orangeShare(buf))
  }
  const worst = Math.max(...shares)
  return [
    { check: 'dimensions', ok: v.width === x.w && v.height === x.h, value: `${v.width}x${v.height}`, want: `${x.w}x${x.h}` },
    { check: 'codec', ok: v.codec_name === 'h264' && v.pix_fmt === 'yuv420p', value: `${v.codec_name} ${v.pix_fmt}`, want: 'h264 yuv420p' },
    { check: 'frame rate', ok: Math.abs(n / d - x.fps) < 0.01, value: n / d, want: String(x.fps) },
    { check: 'duration', ok: Math.abs(dur - x.seconds) <= 0.25, value: +dur.toFixed(2), want: `${x.seconds}s` },
    { check: 'audio present', ok: !!a, value: a?.codec_name ?? 'none' },
    { check: 'loudness', ok: Math.abs(I + 14) <= 1, value: `${I} LUFS`, want: '-14 +/- 1' },
    { check: 'true peak', ok: TP <= -1, value: `${TP} dBFS`, want: '<= -1' },
    { check: 'no black gaps', ok: !/black_start/.test(ln), value: (ln.match(/black_start/g) ?? []).length },
    { check: 'no frozen section over 1.5s', ok: !/freeze_start/.test(ln), value: (ln.match(/freeze_start: [\d.]+/g) ?? []).join(', ') || 0 },
    { check: 'orange share, worst sampled frame', ok: worst <= CANON.orangeMaxShare, value: (worst * 100).toFixed(2) + '%', want: '<= 10%' },
  ]
}
export type UnitReview = { unit: string; score: number; findings: string[] }
// What has to be scored in one file: every second of a video, every screen width of a website, a slide or cover as a whole.
export const SITE_UNITS = ['390px', '820px', '1440px']
export function unitsFor(s: Store, checksum: string): string[] {
  const a = s.get('select kind,campaign_id from asset_versions where checksum=? and campaign_id is not null order by rowid desc', checksum)
  if (a?.kind === 'site') return SITE_UNITS
  if (a?.kind !== 'video') return ['whole']
  const p = JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', a.campaign_id)!.plan), secs = p.creative?.scenes?.at(-1)?.end ?? p.brief.seconds
  return Array.from({ length: Math.ceil(secs) }, (_, i) => `second ${i + 1}`)
}
// Reviews are cached by file checksum: unchanged media is never reviewed twice, changed media always is.
export function saveReview(s: Store, checksum: string, stage: 'deterministic' | 'creative', reviewer: string, units: UnitReview[], verdict = false) {
  // A verdict is one score for the whole thing, such as a picture or motion inspector's. The final review scores every unit.
  if (stage === 'creative' && !verdict) {
    const want = unitsFor(s, checksum), got = units.map((u) => u.unit), twice = got.filter((u, i) => got.indexOf(u) !== i), missing = want.filter((u) => !got.includes(u)), extra = got.filter((u) => !want.includes(u))
    if (twice.length) throw new Error('The reviewer scored a unit more than once: ' + twice.join(', '))
    if (missing.length) throw new Error('The review is incomplete, not scored: ' + missing.join(', '))
    if (extra.length) throw new Error('The reviewer scored an unknown unit: ' + extra.join(', '))
  }
  for (const u of units) if (!Number.isFinite(u.score) || u.score < 0 || u.score > 100) throw new Error('score out of range')
  for (const u of units) {
    const old = s.get('select id from quality_reviews where asset_checksum=? and unit=? and stage=? and rubric_version=?', checksum, u.unit, stage, RUBRIC_VERSION) // keep the id so copies elsewhere update instead of clashing
    if (old) s.run('delete from quality_reviews where id=?', old.id)
    s.insert('quality_reviews', { id: old?.id ?? id('rev'), asset_checksum: checksum, unit: u.unit, stage, score: u.score, findings: u.findings, reviewer, rubric_version: RUBRIC_VERSION, created_at: now() })
  }
}
export const cachedReview = (s: Store, checksum: string, stage: string) => s.all('select unit,score,findings,reviewer from quality_reviews where asset_checksum=? and stage=? and rubric_version=?', checksum, stage, RUBRIC_VERSION)
// Every model that planned or corrected a piece. Read from the records, so no caller can leave it out.
export const makersOf = (s: Store, campaign: string): string[] => [...new Set(s.all('select plan from production_plans where campaign_id=?', campaign).flatMap((r) => (JSON.parse(r.plan).makers ?? []) as string[]))]
export function certify(s: Store, checksums: string[]) {
  const problems: string[] = [], scores: number[] = []
  for (const c of checksums) {
    const det = cachedReview(s, c, 'deterministic'), cre = cachedReview(s, c, 'creative')
    if (!det.length) problems.push(`${c.slice(0, 8)}: no measured checks`)
    for (const r of det) if (r.score < 100) problems.push(`${c.slice(0, 8)} ${r.unit}: ${JSON.parse(r.findings).join('; ')}`)
    if (!cre.length) problems.push(`${c.slice(0, 8)}: no independent review`)
    else { const gap = unitsFor(s, c).filter((u) => !cre.some((r) => r.unit === u)); if (gap.length) problems.push(`${c.slice(0, 8)}: not scored: ${gap.join(', ')}`) }
    const by = s.all('select distinct campaign_id c from asset_versions where checksum=? and campaign_id is not null', c).map((r) => makersOf(s, r.c)), makers = by.flat()
    if (!by.length || by.some((m) => !m.length)) problems.push(`${c.slice(0, 8)}: who made this is not recorded`)
    for (const r of cre) { scores.push(r.score); if (r.reviewer === 'owner') continue; if (!r.reviewer.includes('/')) problems.push(`${c.slice(0, 8)} ${r.unit}: the reviewer is not a named model`); else if (makers.includes(r.reviewer)) problems.push(`${c.slice(0, 8)} ${r.unit}: the maker cannot review their own work`) }
  }
  const lowest = scores.length ? Math.min(...scores) : 0
  return { lowest, advance: !problems.length && lowest >= GATES.advance, publish: !problems.length && lowest >= GATES.publish, problems }
}
// Difference hash: two slides within 4 bits of each other look the same to a viewer.
export async function dhash(img: string | Buffer): Promise<bigint> { const d = await sharp(img).grayscale().resize(17, 16, { fit: 'fill' }).raw().toBuffer(); let h = 0n; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) h = (h << 1n) | BigInt(d[y * 17 + x] > d[y * 17 + x + 1] ? 1 : 0); return h }
export async function nearDuplicates(files: string[], within = 4): Promise<[number, number][]> { const h = await Promise.all(files.map(dhash)), out: [number, number][] = []; for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) if ([...(h[i] ^ h[j]).toString(2)].filter((b) => b === '1').length <= within) out.push([i, j]); return out }
// A reviewer cannot open a video, so it gets contact sheets: 2 frames a second, 6 frames to a sheet, time printed by order.
export function contactSheets(video: string, out: string, fps = 2): string[] { mkdirSync(out, { recursive: true }); for (const f of readdirSync(out)) rmSync(join(out, f)); capture('ffmpeg', ['-v', 'error', '-i', video, '-vf', `fps=${fps},scale=480:-2,tile=3x2:padding=8`, join(out, 'sheet-%02d.png')], { timeout: 300_000 }); return readdirSync(out).sort().map((f) => join(out, f)) }
export const detUnit = (unit: string, f: Finding[]): UnitReview => ({ unit, score: f.every((x) => x.ok) ? 100 : 0, findings: f.filter((x) => !x.ok).map((x) => `${x.check}: ${x.value} (want ${x.want ?? 'ok'})`) })
export const fileSum = (f: string) => sha(readFileSync(f))
