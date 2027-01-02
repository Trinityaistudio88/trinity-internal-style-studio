// The steps of one animated video. Each step starts the next one, does nothing when the video was stopped, and never pays twice for the same shot.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { askClaude, generateImage, type Exec } from '../adapters.ts'
import { register } from '../assets.ts'
import { ask, payId, takeFile } from '../budget.ts'
import { Store, id, now, type Row } from '../db.ts'
import { AllowanceExhausted } from '../governance.ts'
import { NeedsHuman, enqueue, type Handler } from '../queue.ts'
import { cachedReview, certify, checkVideo, contactSheets, detUnit, saveReview } from '../sentinel.ts'
import { agent } from '../policy.ts'
import { tokens } from '../skills.ts'
import { CRITIC, FINAL, IDEAS, JUDGE, LABEL, MOTION, PICTURE, SHEET, STORY, captions, failedChecks, storyProblems } from './story.ts'
import { SECONDS, SHOT, SHOTS, cast, finish, hold, moneyReason, newEpisode, nextSlots, planOf, results, sameWords, savePlan, settings, shotUsd, status, toonDir, write, type Character } from './studio.ts'
import { CANON } from './canon.ts'
export const W = 1080, H = 1920, FPS = 24, TRIES = 2, STORY_GATE = 85
const ff = (args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1e8 })
// One still from a shot, used for the identity check of the start, middle and end.
const keyFrame = (video: string, at: number, out: string) => { ff(['-ss', at.toFixed(2), '-i', video, '-frames:v', '1', out]); return out }
const words = (f: string[], r: Row) => [...f.map((k) => LABEL[k] ?? k), ...((r.findings ?? []) as string[]).slice(0, 3)].join('; ')
// Sound from numbers: music exactly as long as the video plus effects on the visible moments. Nothing to license.
export function edit(shots: string[], sound: Row, out: string, dir: string) {
  const wav = join(dir, 'sound.wav'), raw = join(dir, 'silent.mp4')
  execFileSync('python3', [join(import.meta.dirname, '../../workers/toon_sound.py'), wav], { input: JSON.stringify(sound) })
  const each = shots.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},tpad=stop_mode=clone:stop_duration=1,trim=duration=${SHOT},setpts=PTS-STARTPTS,setsar=1[v${i}]`)
  ff([...shots.flatMap((f) => ['-i', f]), '-filter_complex', `${each.join(';')};${shots.map((_, i) => `[v${i}]`).join('')}concat=n=${shots.length}:v=1:a=0[v]`, '-map', '[v]', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-pix_fmt', 'yuv420p', raw])
  // Effects are short and loud, so the level is measured and corrected until it is right for the platforms.
  let gain = 0; const chain = () => `volume=${gain.toFixed(2)}dB,alimiter=limit=0.6:level=0:attack=2:release=60,aresample=48000`
  for (let i = 0; i < 5; i++) {
    const m = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', `${chain()},ebur128=peak=true`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 }).stderr, I = +(m.slice(m.lastIndexOf('Summary:')).match(/I:\s+(-?[\d.]+) LUFS/)?.[1] ?? NaN)
    if (!Number.isFinite(I)) throw new Error('The sound could not be measured'); if (Math.abs(I + 14) < 0.3) break; gain += -14 - I
  }
  ff(['-i', raw, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', chain(), '-c:a', 'aac', '-b:a', '256k', '-t', String(SECONDS), '-movflags', '+faststart', out]); rmSync(raw, { force: true })
  return out
}
export function toonHandlers(main: Store, data: string, o: { run?: Exec; every?: number } = {}): Record<string, Handler> {
  const base = toonDir(data), media = join(base, 'media'), dir = (c: string) => { const d = join(base, 'work', c); mkdirSync(d, { recursive: true }); return d }
  const claude = (c: string | null, a: { system: string; schema: Row }, input: Row, task: string, model = 'sonnet') => askClaude(main, c ?? 'toon_studio', a.system, JSON.stringify(input), a.schema, o.run, { model, dirs: [base], task })
  const file = (t: Store, x: string) => t.get('select location from asset_versions where id=?', x)?.location as string
  const who = (t: Store, names: string[]): Character[] => cast(t).filter((c) => names.includes(c.name))
  const originals = (t: Store, l: Character[], each = 4) => l.map((c) => ({ name: c.name, sheet: c.sheet ?? c.notes, lock: CANON[c.name] ?? 'none, judge against the pictures', files: c.images.slice(0, each).map((x) => file(t, x)) }))
  const brief = (t: Store) => cast(t).map((c) => ({ name: c.name, notes: c.notes, sheet: c.sheet }))
  const next = (t: Store, type: string, c: string, more: Row = {}) => enqueue(t, type, { campaign: c, ...more }, { campaign: c })
  const live = (t: Store, c: string) => status(t, c) === 'MAKING', STOPPED = { skipped: 'This video was stopped' }
  const latest = (t: Store, key: string) => t.get('select * from asset_versions where asset_key=? order by version desc', key)
  const good = (t: Store, key: string) => t.get("select * from asset_versions where asset_key=? and quality_status='passed' and invalidated=0 order by version desc", key)
  const judged = (t: Store, a: Row, by: string, unit: string, r: Row, checks: string[]) => {
    const bad = failedChecks(r, checks), kept = JSON.parse(t.get('select params from asset_versions where id=?', a.id)!.params ?? '{}'); saveReview(t, a.checksum, 'creative', by, [{ unit, score: Math.round(100 * (1 - bad.length / checks.length)), findings: r.findings ?? [] }], true)
    t.run('update asset_versions set quality_status=?,invalidated=?,params=? where id=?', bad.length ? 'failed' : 'passed', bad.length ? 1 : 0, { ...kept, fix: String(r.fix ?? '').slice(0, 600), why: words(bad, r) }, a.id)
    if (bad.length) t.event('toon_rejected', { key: a.asset_key, why: words(bad, r) }); return bad
  }
  return {
    // Studies the owner's pictures once, so every later drawing is compared with the same description.
    async toon_sheet(i, { store: t }) {
      const c = cast(t).find((x) => x.id === i.character); if (!c || c.images.join() !== (i.images as string[]).join() || c.name !== i.name || c.notes !== i.notes) return { skipped: 'The character changed' }
      const r = await claude(null, SHEET, { name: c.name, notes: c.notes, pictures: c.images.map((x) => file(t, x)) }, 'character study'); if (r.allowed !== true || !String(r.sheet ?? '').trim()) throw new NeedsHuman(`${c.name}: ${r.why || 'this picture cannot be used'}`)
      const l = cast(t); write(t, 'cast', l.map((x) => (x.id === c.id && x.images.join() === c.images.join() && x.name === c.name && x.notes === c.notes ? { ...x, sheet: String(r.sheet).slice(0, 4000) } : x))); return { ok: true }
    },
    // Twenty ideas from one Claude, scored by another one that did not write them.
    async toon_ideas(i, { store: t, job }) {
      const best = results(t).slice(0, 5).map((x) => ({ title: x.title, views: x.views })), used = [...new Set([...t.all('select topic x from content_calendar order by rowid desc limit 80'), ...t.all('select name x from campaigns order by rowid desc limit 80')].map((r) => r.x as string))], gags = t.all('select plan from production_plans order by rowid desc limit 40').map((r) => JSON.parse(r.plan).idea?.gag).filter(Boolean) as string[]
      const w = await claude(null, IDEAS, { characters: brief(t), best, used, usedJokes: [...new Set(gags)], today: now().slice(0, 10) }, 'animation ideas'), names = new Set(cast(t).map((c) => c.name))
      const ideas = ((w.ideas ?? []) as Row[]).filter((x) => x.title && x.gag && !used.some((u) => u.toLowerCase() === String(x.title).toLowerCase()) && !gags.some((g) => sameWords(g, x.gag, tokens) >= 0.7)).map((x) => ({ ...x, characters: (x.characters ?? []).filter((n: string) => names.has(n)) }))
      if (!ideas.length) throw new Error('No new idea came back')
      const v = await claude(null, JUDGE, { characters: brief(t), used, ideas: ideas.map((x, index) => ({ index, ...x })) }, 'idea check'), sc = new Map(((v.scores ?? []) as Row[]).map((x) => [x.index, x.score]))
      const ranked = ideas.map((x, n) => ({ ...x, score: Number(sc.get(n)) || 0 })).sort((a, b) => b.score - a.score)
      if (i.test) { const c = newEpisode(t, ranked[0], { test: true, model: 'ltx-2-3-fast' }); next(t, 'toon_direct', c); return { campaign: c } }
      const at = nextSlots(t, i.n); at.slice(0, ranked.length).forEach((publish_at, n) => t.insert('content_calendar', { id: id('cal'), source: 'toon:' + job.id, publish_at, topic: String((ranked[n] as Row).title).slice(0, 120), hook: (ranked[n] as Row).opening, platforms: ['instagram', 'youtube'], format: 'reel', priority: Math.round(ranked[n].score), status: 'PLANNED', raw: ranked[n] })); return { planned: Math.min(at.length, ranked.length) }
    },
    async toon_direct(i, { store: t }) {
      if (!live(t, i.campaign)) return STOPPED
      const p = planOf(t, i.campaign), l = cast(t); let findings: string[] = [], story: Row = {}, score = 0
      for (let k = 0; k < 2; k++) {
        story = await claude(i.campaign, STORY, { idea: p.idea, characters: brief(t), ...(findings.length ? { previous: story, findings } : {}) }, 'animation story'); findings = storyProblems(story, l); score = 0
        if (!findings.length) { const r = await claude(i.campaign, CRITIC, { idea: p.idea, characters: brief(t), plan: story }, 'story check'); score = Number(r.score) || 0; findings = (r.findings ?? []).slice(0, 6); if (score >= STORY_GATE) break }
      }
      if (score < STORY_GATE - 10) return hold(t, i.campaign, `The story was not good enough: ${findings.slice(0, 3).join('; ')}`)
      savePlan(t, i.campaign, { ...p, story, creative: { captions: captions(story) }, makers: [agent('sonnet')] }); next(t, 'toon_picture', i.campaign, { n: 1 }); return { score }
    },
    // ChatGPT draws from the owner's pictures. Claude compares the drawing with them.
    async toon_picture(i, { store: t }) {
      if (!live(t, i.campaign)) return STOPPED
      const p = planOf(t, i.campaign), key = `${i.campaign}/picture/${i.n}`, shot = p.story.shots[i.n - 1] as Row, l = who(t, shot.characters), first = i.n > 1 ? good(t, `${i.campaign}/picture/1`) : undefined, set = settings(t).together
      // Every picture the owner sent is a reference: up to eight in all, shared out between the characters in the shot.
      const per = Math.max(1, Math.floor(8 / Math.max(1, l.length))), refs = [...l.flatMap((c) => c.images.slice(0, per)), ...(set && l.length > 1 ? [set] : [])].map((x) => file(t, x)), all = [...refs, ...(first ? [first.location] : [])]
      let a = good(t, key)
      while (!a) {
        const old = latest(t, key), waiting = old?.quality_status === 'unreviewed' ? old : undefined, k = waiting ? waiting.version - 1 : old?.version ?? 0
        if (!waiting && k >= TRIES) return hold(t, i.campaign, `Picture ${i.n} could not be drawn well: ${JSON.parse(old!.params).why}`)
        let pic = waiting
        if (!pic) {
          const prompt = [`One vertical 9:16 animation frame. ${shot.picture}`, `Finish: ${p.story.look}`, ...l.map((c) => `${c.name} must look exactly like the attached pictures of ${c.name}. Model sheet: ${c.sheet}`), first ? 'The last attached picture is the previous shot: keep the same place, light and sizes.' : '', 'Only the named characters. Keep faces and important action away from the top and bottom sixth of the frame.', k ? `Correct this from the last attempt: ${JSON.parse(old!.params).fix || JSON.parse(old!.params).why}` : ''].filter(Boolean).join('\n\n')
          const g = await generateImage(main, i.campaign, { prompt, width: W, height: H, references: all }, dir(i.campaign), o.run)
          pic = register(t, { key, campaign: i.campaign, kind: 'image', provider: g.provider, file: g.file, width: W, height: H, prompt, promptVersion: k + 1, references: l.flatMap((c) => c.images), rights: 'Drawn from the owner\'s characters' }, media); rmSync(g.file, { force: true })
          // The very same file again was already refused once.
          if (pic.quality_status !== 'unreviewed') return hold(t, i.campaign, `Picture ${i.n} came back unchanged`)
        }
        const r = await claude(i.campaign, PICTURE, { picture: pic.location, originals: originals(t, l), previous: first?.location, asked: shot.picture }, 'picture check'); judged(t, pic, 'toon-picture-inspector', 'picture', r, PICTURE.checks); a = good(t, key)
      }
      if (i.n < SHOTS) { next(t, 'toon_picture', i.campaign, { n: i.n + 1 }); return { picture: a.id } }
      // The test video is made twice from the same pictures, once with each quality.
      if (p.test && !p.twinOf && !t.all("select campaign_id c from production_plans where json_extract(plan,'$.twinOf')=?", i.campaign).length) {
        const c = newEpisode(t, p.idea, { test: true, model: 'ltx-2-5-fast', twinOf: i.campaign, plan: p })
        for (let n = 1; n <= SHOTS; n++) { const from = good(t, `${i.campaign}/picture/${n}`)!, copy = register(t, { key: `${c}/picture/${n}`, campaign: c, kind: 'image', provider: from.provider, file: from.location, width: W, height: H, prompt: from.prompt, rights: from.usage_rights }, media); t.run("update asset_versions set quality_status='passed' where id=?", copy.id) }
        next(t, 'toon_clip', c, { n: 1 })
      }
      next(t, 'toon_clip', i.campaign, { n: 1 }); return { picture: a.id }
    },
    // LTX moves the drawing. The last shot ends on the first drawing, so the video starts again without a jump.
    async toon_clip(i, { store: t }) {
      if (!live(t, i.campaign)) return STOPPED
      const p = planOf(t, i.campaign), key = `${i.campaign}/shot/${i.n}`, shot = p.story.shots[i.n - 1] as Row, from = good(t, `${i.campaign}/picture/${i.n}`)!, first = good(t, `${i.campaign}/picture/1`)!, l = who(t, shot.characters)
      const done = (k: number) => t.all('select * from asset_versions where asset_key=? order by version', key).find((a) => JSON.parse(a.params).try === k)
      let why = ''
      for (let k = 0; k < TRIES; k++) {
        let a = done(k)
        if (!a) {
          const before = k ? done(k - 1) : undefined, prompt = [shot.motion, `Animated cartoon, ${p.story.look}`, 'The characters keep their exact design, colours and number of limbs. One continuous shot, no text.', k ? before ? JSON.parse(before.params).fix || JSON.parse(before.params).why : 'Slow, simple, clear movement.' : ''].filter(Boolean).join(' ')
          const input = { image: from.location, prompt, camera: shot.camera, model: p.model, seconds: SHOT, ...(i.n === SHOTS ? { last: first.location } : {}) }
          // A shot that is already paid for is only collected. A new one must fit in the animation share.
          const bought = main.get("select id from paid_calls where id=? and status in ('running','done')", payId('ltx-video', input)), full = bought ? null : moneyReason(main, t, shotUsd(p.model)); if (full) throw new AllowanceExhausted('Money: ' + full)
          const r = await ask(main, 'ltx-video', i.campaign, input, { every: o.every })
          if (!r?.file) {
            const no = moneyReason(main, t, shotUsd(p.model)); if (no) throw new AllowanceExhausted('Money: ' + no)
            const x = main.get("select status,error from paid_calls where campaign_id=? and provider='ltx-video' order by updated_at desc, rowid desc", i.campaign)
            if (x?.status !== 'failed') throw new Error(x?.error ?? 'LTX did not answer')
            why = x.error; continue // it may have been charged, so it counts as one of the two tries
          }
          a = register(t, { key, campaign: i.campaign, kind: 'shot', provider: 'ltx-video', file: takeFile(r, dir(i.campaign)), width: W, height: H, prompt, params: { try: k }, rights: 'Animated from the owner\'s characters with LTX' }, media); a = done(k)
          if (!a) { why = 'the same shot came back'; continue }
        }
        if (a.quality_status === 'unreviewed') { const clip = a.location as string, r = await claude(i.campaign, MOTION, { picture: from.location, originals: originals(t, l, 4), sheets: contactSheets(a.location, join(dir(i.campaign), `sheets-${i.n}-${k}`), 3), frames: [0.2, SHOT / 2, SHOT - 0.3].map((s, j) => keyFrame(clip, s, join(dir(i.campaign), `key-${i.n}-${k}-${j}.png`))), asked: shot.motion }, 'motion check'); judged(t, a, 'toon-motion-inspector', 'motion', r, MOTION.checks); a = done(k)! }
        if (a.quality_status === 'passed') { if (i.n < SHOTS) next(t, 'toon_clip', i.campaign, { n: i.n + 1 }); else next(t, 'toon_edit', i.campaign); return { shot: a.id } }
        why = JSON.parse(a.params).why
      }
      return hold(t, i.campaign, `Shot ${i.n} did not come out well after ${TRIES} tries: ${why}`)
    },
    async toon_edit(i, { store: t }) {
      if (!live(t, i.campaign)) return STOPPED
      const p = planOf(t, i.campaign), d = dir(i.campaign), shots = Array.from({ length: SHOTS }, (_, n) => good(t, `${i.campaign}/shot/${n + 1}`)!.location as string), seed = parseInt((p.twinOf ?? i.campaign).replace(/\W|_/g, '').slice(-6), 36) % 1e6
      const out = edit(shots, { seconds: SECONDS, mood: p.story.mood, seed, sounds: p.story.shots.flatMap((x: Row) => x.sounds ?? []) }, join(d, 'video.mp4'), d)
      const v = register(t, { key: `${i.campaign}/video/1`, campaign: i.campaign, kind: 'video', provider: 'renderer', file: out, width: W, height: H, rights: 'Made by the owner\'s animation studio' }, media), cover = join(d, 'cover.png')
      ff(['-ss', String(Math.min(p.story.coverAt, SECONDS - 0.2)), '-i', out, '-frames:v', '1', cover]); register(t, { key: `${i.campaign}/cover/1`, campaign: i.campaign, kind: 'cover', provider: 'renderer', file: cover, width: W, height: H, rights: 'Made by the owner\'s animation studio' }, media)
      next(t, 'toon_review', i.campaign, { video: v.id }); return { video: v.id }
    },
    async toon_review(i, { store: t }) {
      if (!live(t, i.campaign)) return STOPPED
      const v = t.get('select * from asset_versions where id=?', i.video)!, p = planOf(t, i.campaign), l = who(t, [...new Set((p.story.shots as Row[]).flatMap((x) => x.characters))])
      if (!cachedReview(t, v.checksum, 'deterministic').length) saveReview(t, v.checksum, 'deterministic', 'measured', [detUnit('whole', await checkVideo(v.location, { w: W, h: H, fps: FPS, seconds: SECONDS, samples: 3 }))])
      if (!cachedReview(t, v.checksum, 'creative').length) judged(t, v, agent('opus'), 'whole', await claude(i.campaign, FINAL, { originals: originals(t, l), sheets: contactSheets(v.location, join(dir(i.campaign), 'final')), idea: p.idea }, 'last check', 'opus'), FINAL.checks) // a different model from the one that wrote the story
      // The video stays visible even when a check failed, so the owner can look at it.
      t.run('update asset_versions set invalidated=0 where id=?', v.id)
      const g = certify(t, [v.checksum]), why = g.publish ? null : JSON.parse(t.get('select params from asset_versions where id=?', v.id)!.params).why || g.problems.map((x) => x.replace(/^\w{8} /, '')).join('; ')
      return finish(t, i.campaign, why)
    },
  }
}
