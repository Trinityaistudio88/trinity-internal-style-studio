// How a piece is planned before anything is made: the idea, the product that must stay the same, and one full specification per scene.
// The rules come from the owner's product reinvention brief of 30 December 2026. Their full text stays in the private library as ST44.
import type { Brief, Need } from './director.ts'
import type { Row } from './db.ts'
import { templateProblems } from './templates.ts'
import { SETS } from './looks.ts'
export const LENSES = ['24mm', '35mm', '50mm', '85mm', '100mm macro'] as const
export const ACTS = ['familiar', 'sensory', 'question', 'reinvention', 'proof', 'desire', 'signature'] as const
export const MOVES = ['push', 'pull', 'left', 'right', 'rise', 'sink', 'still'] as const
export const IMAGE_FIELDS = ['subject', 'setting', 'elements', 'composition', 'lighting', 'materials', 'details', 'camera', 'palette', 'feeling', 'aspect', 'space', 'negative'] as const
export const PRODUCT_FIELDS = ['silhouette', 'proportions', 'materials', 'finish', 'construction', 'marks', 'opening', 'interaction', 'palette', 'views'] as const
export const INNOVATION_FIELDS = ['question', 'before', 'after', 'purpose', 'demonstration'] as const
export const SHOT_FIELDS = ['purpose', 'emotion', 'startFrame', 'endFrame', 'camera', 'light', 'subjectMove', 'environment', 'physics', 'transition', 'sound', 'negative', 'keep'] as const
const S = { type: 'string' }, texts = (k: readonly string[]) => Object.fromEntries(k.map((x) => [x, S]))
export const SHOT_SCHEMA = { type: 'object', properties: { index: { type: 'integer' }, scene: S, act: { enum: ACTS }, start: S, end: S, lens: { enum: LENSES }, move: { enum: MOVES }, accept: { type: 'array', items: S }, ...texts(SHOT_FIELDS) }, required: ['index', 'scene', 'lens', 'move', 'accept', ...SHOT_FIELDS] }
export const PRODUCT_SCHEMA = { type: 'object', properties: { master: S, ...texts(PRODUCT_FIELDS) }, required: ['master', ...PRODUCT_FIELDS] }
export const INNOVATION_SCHEMA = { type: 'object', properties: texts(INNOVATION_FIELDS), required: [...INNOVATION_FIELDS] }
export const IMAGE_SCHEMA = { type: 'object', additionalProperties: { type: 'object', properties: { ...texts(IMAGE_FIELDS), look: { enum: Object.keys(SETS) } }, required: [...IMAGE_FIELDS] } }
// The main photo/eye lane brief: eight fields and a written-out shared look. Extra fields are allowed, so a
// plan that arrives with the full thirteen-field brief is recognised and held to the stricter lane below.
export const PHOTO_FIELDS = ['subject', 'composition', 'camera', 'lighting', 'materials', 'palette', 'aspect', 'negative'] as const
export const PHOTO_IMAGE_SCHEMA = { type: 'object', additionalProperties: { type: 'object', properties: { ...texts(IMAGE_FIELDS), look: S }, required: [...PHOTO_FIELDS] } }
export const isFullBrief = (x: Row | undefined) => !!x && IMAGE_FIELDS.every((f) => typeof x[f] === 'string' && x[f].trim())
// Full PR7 strictness (thirteen fields, set look, whyDifferent, shots, product lock, plan critic loop) applies
// to reinvention and template lanes, and to any plan that presents a full PR7 image brief. Everything else is
// an ordinary piece on the main photo/eye lane: eight fields, a shared look object, no whyDifferent.
export const isStrictPlan = (b: Brief, c?: Row) => needsProduct(b) || !!b.template || !!c?.template || Object.values(c?.images ?? {}).some((x: any) => isFullBrief(x))
export const isReinvention = (t: string) => /\b(reinvent\w*|redesign\w*|rebrand\w*|re-?imagin\w*)\b/i.test(t)
// A new product is planned in full wherever pictures can be made. Websites have their own structure.
export const needsProduct = (b: Brief) => !b.format.startsWith('website') && isReinvention(b.instruction)
const named = (k: readonly string[]) => k.join(', ')
export function planRules(b: Brief, pictures: boolean, strict = needsProduct(b) || !!b.template): string {
  const film = b.format === 'reel', made = needsProduct(b)
  if (!strict) return [
    pictures ? `Photographs come first. Ask for generated pictures in assets (synthetic true) and put a brief for each one in images under the same key, with ${named(PHOTO_FIELDS)}. Name one real subject with its exact shape, size and parts; how it is arranged in the frame; a camera and lens with its distance and focus; one motivated light source with its direction and falloff; real materials with small honest flaws such as dust, fingerprints, seams, uneven edges or condensation; three to five colours; the exact shape; and in negative what must not appear, always including 3D render, CGI, plastic look, extra objects, warped shapes and text. Never ask for people, words, logos or a mostly orange picture. When one product appears in several pictures, make a master picture first and derive the others from it in from, and so does a picture that shows a supplied product (use its own- key). Plan the fewest pictures that carry the piece.` : 'No picture provider is connected, so use type, diagrams, motion and the supplied images. Do not ask for generated pictures.',
    'Every generated or supplied picture you use must be placed: in the images list of a slide, or in the images list of a scene.',
    ...(film ? ['The story must be understood with the sound off.'] : ['Every slide has a visual: what the viewer sees and why it earns its place.']),
  ].join(' ')
  return [
    pictures ? `Photographs come first. Ask for generated pictures in assets (synthetic true) and put a full brief for each one in images under the same key, with ${named(IMAGE_FIELDS)}. Write it as a commercial photographer would brief a studio: subject says how the object is built, its finish and its proportions; setting says what it stands on; elements lists the few things around it and how each behaves physically; composition says how it is arranged and why it is never crowded; lighting names the key light, its size and side, the rim light and what glows behind; materials and details name the textures, small natural flaws, reflections, creases and thickness of liquids the lens must catch; camera names the lens, focus and depth; palette names three to five colours; feeling says what a viewer should want; aspect is the exact shape; space is the calm area kept free for words and marks added later; negative lists what must not appear, always including random lettering, malformed packaging, plastic-looking liquid, too many particles, false reflections and lens flares. Be exact, never decorative. Each picture must stand alone as a premium advertising photograph, like a professionally made prototype and not a generated object, with one subject, believable materials, a motivated light source and contact shadows. Amber glow stays small, so orange never fills the picture. Never ask for people, words, logos or a mostly orange picture. A picture that shows something from another one lists it in from, and so does one that shows a supplied product (use its own- key). Plan the fewest pictures that carry the piece and reuse a frame where the next scene continues from it.` : 'No picture provider is connected, so use type, diagrams, motion and the supplied images. Do not ask for generated pictures.',
    'whyDifferent says in one sentence what nobody else would publish. If another account could post it with its logo swapped, choose another idea.',
    'Every generated or supplied picture you use must be placed: in the images list of a slide, or as the start and end of a shot.',
    ...(film ? [`Fill shots with one entry for every scene that shows a picture or film; index is the zero-based scene. Each has ${named(SHOT_FIELDS)}, a lens (24mm places, 35mm environment, 50mm hands and use, 85mm product portrait, 100mm macro texture), one move with a reason, and accept: what must be true for the frame to pass. start and end are the keys of the two pictures. They are two moments of one physical movement that could really happen, with the same product, light and background. Leave end out only when one frame is enough. Do not give start or end to a filmed scene.`, 'The story must be understood with the sound off.'] : ['Every slide has a visual: what the viewer sees and why it earns its place.']),
    ...(made ? [`This is a product reinvention. Change its form or its use, never only the label. innovation has ${named(INNOVATION_FIELDS)}: the question nobody asked, the ordinary form, the new form, why it is better to use, and how a viewer sees it working. It is a concept: say so in the caption and claim no sales, tests or patents. product is the identity lock: ${named(PRODUCT_FIELDS)}, and master is the key of the one picture that shows the new product complete. Every later picture of the new product has the master in from.`,
      ...(film ? [`The scenes follow these acts in order, each at least once: ${named(ACTS)}. The pace of 29 seconds is: familiar 3, sensory 3, question 5, reinvention 3, proof 8 in two scenes, desire 4, signature 3; keep these proportions for other lengths. The familiar product is recognised in one second. The question act hides the answer inside the most sensory moment, and its last movement matches the first one of the proof. The new product appears in the reinvention act and not before, out of darkness, with one sweep of light. Proof has two scenes with two different real uses. Desire is one composition nobody else has. Signature is black with type only: the first line is Don\'t just rebrand, the accent is Reinvent, unless the brief gives another line. Use at least one of these where it serves the idea: a view from inside the material, one movement that turns the old product into the new one, a view of how it is built, or a moment that lets the viewer imagine owning it.`] : [])] : []),
  ].join(' ')
}
const blank = (x: unknown) => typeof x !== 'string' || !x.trim()
// Everything a plan must hold before a picture is made. Each problem goes back to the director in these words.
export function planProblems(b: Brief, c: Row, assets: Need[], pictures: boolean, strict = isStrictPlan(b, c)): string[] {
  if (!strict) return [] // ordinary pieces keep the main lane's rules; nothing here is owed by them
  const p: string[] = [], site = b.format.startsWith('website'), film = b.format === 'reel', made = assets.filter((a) => a.how !== 'deterministic'), scenes = (c.scenes ?? []) as Row[], shots = (c.shots ?? []) as Row[], keys = new Set(made.map((a) => a.key))
  if (blank(c.whyDifferent)) p.push('missing whyDifferent')
  for (const a of made) if (!/^[a-z0-9][\w-]{0,40}$/i.test(a.key) || /^own-/i.test(a.key)) p.push(`${a.key.slice(0, 40)}: use a short picture key of letters, numbers and dashes that does not start with own-`)
  if (!pictures && !c.template) return p
  if (c.template) return [...p, ...(!site ? templateProblems(b, c.template, new Set([...keys, ...(b.images ?? []).filter((x) => x.use === 'show').map((x) => x.key)])) : ['a website cannot use a template']), ...[...keys].filter((k) => !c.template.pics?.includes(k) && !made.some((a) => a.from?.includes(k))).map((k) => `${k} is made but never used`)]
  if (!site && b.template) return [...p, `the owner asked for the ${b.template} template, so fill template`]
  if (site) { if (!made.length && !b.images?.some((x) => x.use === 'show')) p.push('the page has no picture'); return p }
  if (film) {
    for (const [n, x] of shots.entries()) {
      const at = `shot ${n + 1}`, on = scenes[x.index]
      if (!on) { p.push(`${at}: there is no scene ${x.index}`); continue }
      for (const f of SHOT_FIELDS) if (blank(x[f])) p.push(`${at}: missing ${f}`)
      if (!LENSES.includes(x.lens)) p.push(`${at}: lens must be one of ${LENSES.join(', ')}`)
      if (!MOVES.includes(x.move)) p.push(`${at}: move must be one of ${MOVES.join(', ')}`)
      if (!x.accept?.length) p.push(`${at}: missing accept`)
      for (const f of ['start', 'end']) if (x[f] && !keys.has(x[f])) p.push(`${at}: ${f} names the unknown picture ${x[f]}`)
      if (x.end && !x.start) p.push(`${at}: an end frame needs a start frame`)
      if (x.start && on.film) p.push(`${at}: a filmed scene cannot also use generated frames`)
    }
    if (new Set(shots.map((x) => x.index)).size !== shots.length) p.push('two shots describe the same scene')
    const seen = (x: Row, i: number) => !!(x.film || x.images?.length || shots.some((q) => q.index === i && q.start)), shown = scenes.filter(seen).length
    scenes.forEach((x, i) => { if (seen(x, i) && !shots.some((q) => q.index === i)) p.push(`scene ${i} shows a picture but has no shot`) })
    if (shown * 2 < scenes.length) p.push(`only ${shown} of ${scenes.length} scenes show a picture, at least half must`)
  } else if (!made.length && !b.images?.some((x) => x.use === 'show')) p.push('the piece has no picture')
  // Pictures that start from each other could never be made.
  const loops = (k: string, path: string[] = []): boolean => path.includes(k) || (made.find((a) => a.key === k)?.from ?? []).some((f) => loops(f, [...path, k]))
  if (made.some((a) => loops(a.key))) return [...p, 'pictures depend on each other in a circle']
  const placed = new Set([...((film ? c.scenes : c.copy) ?? []).flatMap((x: Row) => x.images ?? []), ...shots.flatMap((x) => [x.start, x.end])])
  for (const k of keys) if (!placed.has(k) && !made.some((a) => a.from?.includes(k))) p.push(`${k} is made but never used`)
  if (needsProduct(b)) {
    for (const f of INNOVATION_FIELDS) if (blank(c.innovation?.[f])) p.push(`innovation: missing ${f}`)
    for (const f of PRODUCT_FIELDS) if (blank(c.product?.[f])) p.push(`product: missing ${f}`)
    // A thin brief gives a generic picture. The master carries the whole campaign, so it needs the most.
    const words = (k: string) => Object.values(c.images?.[k] ?? {}).join(' ').split(/\s+/).filter(Boolean).length
    for (const a of made.filter((a) => a.how === 'generate')) { const need = a.key === c.product?.master ? 120 : 60, n = words(a.key); if (n < need) p.push(`${a.key}: the picture brief has ${n} words, it needs at least ${need} exact ones`) }
    const master = c.product?.master; if (!master || !keys.has(master)) p.push('product: master must name the picture that shows the new product')
    if (film) {
      const order = [...shots].sort((x, y) => x.index - y.index).map((x) => ACTS.indexOf(x.act)).filter((x) => x >= 0)
      if (order.some((x, i) => i && x < order[i - 1])) p.push('the acts are out of order')
      if (shots.filter((x) => x.act === 'proof').length < 2) p.push('proof needs two scenes with two different uses')
      for (const a of ACTS.slice(0, -1)) if (!shots.some((x) => x.act === a)) p.push(`no shot tells the ${a} act`)
      const uses = (k: string, seen = new Set<string>()): boolean => k === master || (!seen.has(k) && !!seen.add(k) && (made.find((a) => a.key === k)?.from ?? []).some((f) => uses(f, seen)))
      for (const x of shots.filter((x) => ['reinvention', 'proof', 'desire'].includes(x.act))) for (const f of [x.start, x.end]) if (f && keys.has(f) && !uses(f)) p.push(`${f} shows the new product but does not start from its master picture`)
      if (shots.some((x) => ['familiar', 'sensory', 'question'].includes(x.act) && [x.start, x.end].includes(master))) p.push('the new product is shown before its reveal')
    }
  }
  return p
}
// The shots decide which frames a scene shows and how the camera moves, so the plan and the film cannot disagree.
export function applyShots(c: Row) {
  for (const x of (c.shots ?? []) as Row[]) { const s = c.scenes?.[x.index]; if (!s || s.film || !x.start) continue; s.images = [...new Set([x.start, x.end].filter(Boolean))]; s.show = 'full'; s.move = x.move }
  return c
}
// One paste for a video app, made from the approved shot. Used when the owner wants real motion from a paid tool.
export const motionPrompt = (x: Row, seconds: number) => [`${seconds} seconds, one continuous shot, ${x.lens}, camera move: ${x.move}.`, `Starts on: ${x.startFrame}`, `Ends on: ${x.endFrame}`, `Movement: ${x.subjectMove}. Around it: ${x.environment}. Physics: ${x.physics}.`, `Light: ${x.light}.`, `Must not change: ${x.keep}.`, `Avoid: ${x.negative}, cuts, morphing, new objects, words, logos.`].join('\n')
