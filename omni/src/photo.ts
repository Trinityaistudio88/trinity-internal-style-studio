// ChatGPT only makes the picture. Claude writes the brief, inspects what came back and writes the correction.
import { rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { askClaude, generateImage, type Exec } from './adapters.ts'
import { register } from './assets.ts'
import type { Store, Row } from './db.ts'
import { optimizePrompt } from './director.ts'
import { GATES, modelFor, type Mode } from './policy.ts'
import { NeedsHuman } from './queue.ts'
import { cachedReview, saveReview } from './sentinel.ts'
export const PHOTO_TRIES = 2 // one picture and at most one remake, so a hard brief cannot drain the ChatGPT allowance
export const PHOTO_RULES = 'When the idea is about a product, an object, food or a place, lead with a picture that looks like a real cinematic photograph; use typography, diagrams and motion to explain steps and systems. You write every image prompt in full: the image tool only follows it. In each image brief, name one real subject with its exact shape, size and parts; a camera and lens with its distance and focus; one motivated light source with its direction and falloff; and real materials with small honest flaws such as dust, fingerprints, seams, uneven edges or condensation. Put these in negative: 3D render, CGI, plastic look, glowing rings, extra objects, warped shapes, text. When one product appears in several pictures, make a master picture first and derive the others from it.'
const S = { type: 'string' }, FIELDS = ['subject', 'composition', 'camera', 'lighting', 'materials', 'palette', 'aspect', 'negative']
const INSPECT = { type: 'object', properties: { score: { type: 'number' }, findings: { type: 'array', items: S }, brief: { type: 'object', properties: Object.fromEntries(FIELDS.map((k) => [k, S])), required: FIELDS } }, required: ['score', 'findings', 'brief'] }
const INSPECTOR = 'You are the PICTURE INSPECTOR, an independent critic. You did not make this picture. Open the picture and every master with Read and look closely at the whole frame, the edges and the smallest details. Score 0 to 100, and let the weakest point decide: does it pass for a real photograph and not a 3D render; is the light from one believable source with matching shadows and reflections; do glass, liquid, metal, food and fabric behave as they do in life; are shapes whole, straight and possible to build; does it show exactly what the brief asks and nothing extra; is it cinematic, with depth and one clear subject; when masters are given, is it the same product in shape, parts, proportions and material. A person, a logo or readable text scores 0. If the brief asks for an illustration, judge it as a finished illustration and not as a photograph. Below 95 it is made again; do not round up. List concrete defects and where they are. Then return the full brief rewritten so the next picture fixes them: keep what worked, describe what must be seen, and never mention a logo, a headline, a caption or a person.'
export async function makePicture(s: Store, i: Row, o: { attempts: number; outDir: string; mediaDir: string; run?: Exec }): Promise<Row> {
  const key = `${i.campaign}/${i.key}`, mode = s.get('select mode from campaigns where id=?', i.campaign)!.mode as Mode
  const masters = ((i.from ?? []) as string[]).map((k) => s.get('select id,location from asset_versions where asset_key=? and invalidated=0 order by version desc', `${i.campaign}/${k}`)).filter((m): m is Row => !!m)
  // The owner's own photos come first: the picture must show that same object.
  for (const k of ((i.own ?? []) as string[]).toReversed()) { const m = s.get("select id,location from asset_versions where id=? and kind='upload' and invalidated=0", k); if (m) masters.unshift(m) }
  const film = i.stage ? { film: i.stage === 1 ? 'This is the first picture of a film. Masters, if any, are real photos of the object: shape, colour and parts must match them; printed words must be missing.' : `This is stage ${i.stage} of one film. Masters are earlier stages. Camera, lens, light, place and object must match them exactly; the change that the brief asks for is right and not a defect.` , bar: 'This is the hero of a premium website. Flat or even light, a dull background, a small or centred-catalogue object, no depth, no texture or a stock-photo feeling each score below 95, even when nothing is broken.' } : {}
  const last = () => s.get('select * from asset_versions where asset_key=? order by version desc', key)
  // A retry after an interruption continues where it stopped: it keeps an unchecked picture and a correction already written.
  const old = o.attempts > 1 ? last() : undefined, reviewed = !!old && cachedReview(s, old.checksum, 'creative').length > 0
  if (reviewed && !old!.invalidated) return old!
  let waiting = old && !reviewed && !old.invalidated ? old : undefined, brief = i.brief as Row, tried = 0, findings: string[] = []
  if (o.attempts > 1) {
    const kept = old ? JSON.parse(old.params ?? '{}') : {}, before = old && waiting ? s.get('select params from asset_versions where asset_key=? and version=?', key, old.version - 1) : null
    tried = kept.tried ?? 0; brief = kept.next ?? (before && kept.tried ? JSON.parse(before.params ?? '{}').next : null) ?? brief; findings = kept.findings ?? []
  }
  while (waiting || tried < PHOTO_TRIES) {
    if (!waiting) {
      const { prompt } = optimizePrompt(brief), g = await generateImage(s, i.campaign, { prompt, width: i.width, height: i.height, references: masters.map((m) => m.location) }, o.outDir, o.run)
      waiting = register(s, { key, campaign: i.campaign, kind: 'image', provider: g.provider, file: g.file, width: i.width, height: i.height, prompt, promptVersion: tried + 1, references: masters.map((m) => m.id), params: { tried }, rights: g.provider === 'gemini-api' ? 'Generated for TRINITY with Gemini' : 'Generated for TRINITY on its own subscription' }, o.mediaDir)
      rmSync(g.file, { force: true }) // the stored copy is kept; a remake may reuse this file name
    }
    const pic = waiting, r = await askClaude(s, i.campaign, INSPECTOR, JSON.stringify({ picture: pic.location, masters: masters.map((m) => m.location), brief, ...film }), INSPECT, o.run, { model: modelFor('review', mode), dirs: [dirname(dirname(pic.location))], task: 'picture check' })
    if (!Number.isFinite(r.score)) throw new Error('The picture inspector returned no score')
    saveReview(s, pic.checksum, 'creative', 'picture-inspector', [{ unit: 'picture', score: r.score, findings: r.findings ?? [] }], true)
    waiting = undefined; tried++
    if (r.score >= GATES.advance) { s.run("update asset_versions set quality_status='passed' where id=?", pic.id); return pic }
    findings = r.findings ?? []
    const next = optimizePrompt(r.brief ?? {}).problems.length || !r.brief?.subject ? { ...brief, negative: [brief.negative, ...findings].filter(Boolean).join(', ') } : { ...r.brief as Row, ...(brief.look ? { look: brief.look } : {}) }
    s.run("update asset_versions set quality_status='failed',invalidated=1,params=? where id=?", JSON.stringify({ tried, next, findings }), pic.id)
    s.event('picture_rejected', { campaign: i.campaign, key: i.key, score: r.score, findings: findings.slice(0, 5) }); brief = next
  }
  throw new NeedsHuman(`Claude rejected ${PHOTO_TRIES} pictures: ${findings.slice(0, 4).join('; ') || 'below the gate'}.\nUpload a better one, or make it with this corrected prompt:\n${optimizePrompt(brief).prompt}`)
}
