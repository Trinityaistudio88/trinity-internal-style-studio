// The studio's trained eye: it remembers what every check found, challenges a plan before anything is made, and inspects each moving shot.
import { join } from 'node:path'
import { askClaude, type Exec } from './adapters.ts'
import type { Row, Store } from './db.ts'
import { modelFor, type Mode } from './policy.ts'
import { contactSheets, saveReview } from './sentinel.ts'
export const PLAN_GATE = 90, MOTION_GATE = 90
// Defects are counted by kind with fixed words, so remembering costs no tokens.
const KINDS: [string, RegExp, string][] = [
  ['Light and shadow', /light|shadow|reflection|highlight|glow/i, 'name one real source, its side and height, and where its shadow and reflection fall'],
  ['Looks like plastic or 3D', /plastic|cgi|render|synthetic|waxy|too (clean|perfect|smooth)/i, 'name the exact material, its grain and one small honest flaw seen close up'],
  ['Shapes that cannot exist', /warp|bent|crooked|impossible|melt|distort|asymmet|misalign|float/i, 'describe the shape part by part, with sizes, and say what it rests on'],
  ['Things nobody asked for', /extra|duplicate|unwanted|stray|additional/i, 'say how many objects there are and that the rest of the frame is empty'],
  ['Text or marks', /\btext|letter|logo|label|writing/i, 'ask for blank, unmarked surfaces'],
  ['Hands or people', /hand|finger|person|face|people/i, 'show the object alone, resting or moving by itself'],
  ['Product changes between pictures', /master|does not match|not the same|inconsisten|different (shape|product|lid|cap)/i, 'derive the picture from the master and repeat its shape, parts and material in the same words'],
  ['Flat or empty frame', /flat|no depth|lacks depth|dull|composition|cropp/i, 'give a foreground, a subject and a background at different distances, with a shallow focus'],
  ['Movement that is not natural', /flicker|morph|jitter|physics|unnatural|slides|jump|boil/i, 'ask for one slow action with a clear cause, and say what stays still'],
]
const checked = (s: Store, reviewer: string, days: number) => s.all("select r.score,r.findings,a.quality_status,a.version,a.prompt,a.approval_status,a.campaign_id from quality_reviews r join asset_versions a on a.checksum=r.asset_checksum where r.reviewer=? and r.created_at>? order by r.created_at desc limit 60", reviewer, new Date(Date.now() - days * 864e5).toISOString())
export function lessons(s: Store) {
  const pics = checked(s, 'picture-inspector', 90), clips = checked(s, 'motion-inspector', 90), bad = [...pics, ...clips].filter((x) => x.quality_status === 'failed').map((x) => (JSON.parse(x.findings) as string[]).join('. '))
  const count = (l: Row[]) => ({ checked: l.length, passed: l.filter((x) => x.quality_status === 'passed').length })
  return {
    pictures: { ...count(pics), firstTry: pics.filter((x) => x.quality_status === 'passed' && x.version === 1).length }, clips: count(clips),
    avoid: KINDS.map(([kind, rx, fix]) => { const l = bad.filter((x) => rx.test(x)); return { kind, times: l.length, fix, last: l[0]?.slice(0, 200) } }).filter((x) => x.times >= 2).sort((a, b) => b.times - a.times).slice(0, 5),
    // The owner's own yes counts more than any score.
    worked: pics.filter((x) => x.quality_status === 'passed' && x.approval_status !== 'rejected' && x.prompt).sort((a, b) => Number(b.approval_status === 'approved') - Number(a.approval_status === 'approved') || b.score - a.score).slice(0, 3).map((x) => ({ score: x.score, ownerApproved: x.approval_status === 'approved', prompt: String(x.prompt).slice(0, 700) })),
  }
}
export const EYE_RULE = 'eye holds what this studio learned from its own checked work. avoid lists defects that came back, with the wording that prevents them: apply it in every image and motion brief. worked holds prompts whose pictures passed: borrow how they describe light, lens and material, never their subject. '
export const eyeFor = (s: Store): Row => { const { avoid, worked } = lessons(s); return avoid.length || worked.length ? { eye: { avoid: avoid.map(({ kind, times, fix }) => ({ kind, times, fix })), worked } } : {} }
// Most shots of the last two weeks were refused: no more money goes there until that is behind us.
export function clipsRest(s: Store) { const l = checked(s, 'motion-inspector', 14).slice(0, 5); return l.length >= 3 && l.filter((x) => x.quality_status === 'passed').length * 2 < l.length }
export const CRAFT = 'First think of three clearly different concepts and write them in options, each with its first picture; then build the strongest, and make sure it is not the first idea anybody would have. In look, fix one world for the whole set: light (one source, side and height), lens (one family), grade (contrast and colour) and place. Every generated picture receives that look, so do not contradict it. '
export const makers = (film: boolean, live: boolean) => 'Choose the maker of each scene by what it must show. A generated picture: real texture, food, fabric, glass, a place. ' + (film ? 'The 3D camera: a simple product form that must keep its exact shape while the camera moves. ' : '') + (live ? 'A live shot: something that has to pour, melt, steam, fold or catch passing light. ' : '') + 'Type and diagrams: steps, numbers and comparisons. Never use a dearer maker when a simpler one shows it as well. '
// The look is part of each brief, so a remake keeps it too.
export function shareLook(c: Row) {
  const l = c.look && typeof c.look === 'object' ? ['light', 'lens', 'grade', 'place'].map((k) => c.look[k]).filter(Boolean).join('; ') : ''
  if (l && c.images) for (const k of Object.keys(c.images)) if (c.images[k] && typeof c.images[k] === 'object') c.images[k].look = l
}
const S = { type: 'string' }, VERDICT = { type: 'object', properties: { score: { type: 'number' }, findings: { type: 'array', items: S } }, required: ['score', 'findings'] }
const CRITIC = 'You are the TREATMENT CRITIC, an independent critic of films and advertising. You did not write this plan and nothing has been made yet, so a change is still free. Read it like a stranger who scrolls on a phone with the sound off. Judge only what the format has. Score 0 to 100, and let the weakest point decide: the first second stops the thumb with something seen, not only a sentence; it is one idea, understood without explanation; each image brief is one photograph that could really be taken, with its light, lens and true materials; all pictures belong to one world; each movement is possible and has a reason; the ending pays off what the opening promised; nothing is invented, no figure, client or result; it answers this brief and could not belong to any other studio. The lead style, the colours, the format and the length were decided by the owner: do not argue with them. Below 90 it is rewritten; do not round up. List at most six concrete problems, each with its place and a better choice.'
export async function criticise(s: Store, campaign: string, brief: Row, c: Row, mode: Mode, run?: Exec): Promise<{ score: number; findings: string[] }> {
  const plan = Object.fromEntries(['concept', 'options', 'direction', 'look', 'script', 'scenes', 'copy', 'images', 'cover'].filter((k) => c[k]).map((k) => [k, c[k]]))
  const r = await askClaude(s, campaign, CRITIC, JSON.stringify({ brief: { instruction: brief.instruction, format: brief.format, seconds: brief.seconds, slides: brief.slides, audience: brief.audience, objective: brief.objective }, plan }), VERDICT, run, { model: modelFor('review', mode), task: 'plan check' })
  if (!Number.isFinite(r.score)) throw new Error('The plan critic returned no score')
  const v = { score: r.score, findings: (r.findings ?? []).slice(0, 6) }; s.event('plan_checked', { campaign, ...v }); return v
}
const MOTION_INSPECTOR = 'You are the MOTION INSPECTOR, an independent critic. You did not make this shot. Open the still picture it started from, then every contact sheet, with Read. The sheets show the shot in time order, three frames a second, left to right and top to bottom. Compare neighbouring frames closely. Score 0 to 100, and let the weakest moment decide: the object keeps its shape, parts, count and material from the first frame to the last; nothing melts, doubles, appears or vanishes; liquid, steam, fabric and light move as they do in life; the camera moves smoothly in one direction; it still passes for real footage; it shows the action that was asked. A person, a logo or readable text that was not in the still picture scores 0. Below 90 the still picture is used instead; do not round up. List concrete defects with their second.'
// Checks a paid shot before it can enter a film. A refused one is kept for the record and never used.
export async function inspectClip(s: Store, clip: Row, picture: Row, i: Row, dir: string, mode: Mode, run?: Exec): Promise<boolean> {
  const r = await askClaude(s, i.campaign, MOTION_INSPECTOR, JSON.stringify({ picture: picture.location, sheets: contactSheets(clip.location, join(dir, 'motion-' + clip.id), 3), asked: i.prompt, camera: i.camera }), VERDICT, run, { model: modelFor('review', mode), dirs: [dir, join(picture.location, '..', '..')], task: 'motion check' })
  return judge(s, clip, r, { campaign: i.campaign, image: i.image })
}
const TRANSITION = 'You are the MOTION INSPECTOR, an independent critic. You did not make this shot. It must turn the first still picture into the last one while a visitor scrolls. Open both pictures, then every contact sheet, with Read. The sheets show the shot in time order, three frames a second, left to right and top to bottom. Score 0 to 100, and let the weakest moment decide: it begins on the first picture and ends on the last; the change has a visible physical cause and never melts, morphs or jumps; the parts that should not change keep their shape, place and number; liquid, steam, foam and light move as they do in life; the camera stays still; it passes for real footage forwards and backwards. A person, a logo or readable text scores 0. Below 90 a plain dissolve is used instead; do not round up. List concrete defects with their second.'
export async function inspectTransition(s: Store, clip: Row, first: Row, last: Row, i: Row, dir: string, mode: Mode, run?: Exec): Promise<boolean> {
  const r = await askClaude(s, i.campaign, TRANSITION, JSON.stringify({ first: first.location, last: last.location, sheets: contactSheets(clip.location, join(dir, 'motion-' + clip.id), 3), asked: i.prompt }), VERDICT, run, { model: modelFor('review', mode), dirs: [dir, join(first.location, '..', '..')], task: 'motion check' })
  return judge(s, clip, r, { campaign: i.campaign, image: 'shot ' + i.n })
}
function judge(s: Store, clip: Row, r: Row, where: Row): boolean {
  if (!Number.isFinite(r.score)) throw new Error('The motion inspector returned no score')
  const ok = r.score >= MOTION_GATE; saveReview(s, clip.checksum, 'creative', 'motion-inspector', [{ unit: 'motion', score: r.score, findings: r.findings ?? [] }], true)
  s.run('update asset_versions set quality_status=?,invalidated=? where id=?', ok ? 'passed' : 'failed', ok ? 0 : 1, clip.id)
  if (!ok) s.event('clip_rejected', { ...where, score: r.score, findings: (r.findings ?? []).slice(0, 5) })
  return ok
}
