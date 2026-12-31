// The finished reel designs in workers/remotion/Templates.tsx: what each one is for and what it needs. A plan fills one with words and pictures.
import type { Brief } from './director.ts'
import type { Row } from './db.ts'
type T = { name: string; use: string; words: string[]; pics: [number, number, string]; items?: [number, number, string]; seconds: [number, number]; cutout?: boolean; owner?: boolean }
export const TEMPLATES: Record<string, T> = {
  reinvention: { name: 'Reinvention', use: 'an ordinary product becomes something new', words: ['opening line', 'the question', 'line over the hero', 'closing line, first part', 'closing word', 'small line'], pics: [6, 8, 'ordinary product, raw material, familiar ritual, the new product revealed, the new product in use, then if there is room its construction and its packaging, and always the hero last'], items: [0, 6, 'none, unless picture 6 of 7 or 8 shows the loose parts in one vertical line on black: then the height of each gap between parts as a number from 1 to 99, top to bottom'], seconds: [12, 20] },
  'type-stage': { name: 'Type Stage', use: 'one word and one product, for launches', words: ['one word of 3 to 8 letters', 'one short line'], pics: [1, 4, 'the product, then up to three small loose pieces of its material'], seconds: [5, 8], cutout: true },
  'proof-screen': { name: 'Proof Screen', use: 'answers a doubt by showing the work and its result', words: ['small line before the claim', 'the claim as italic word|MAIN WORDS', 'closing line'], pics: [1, 1, 'the result'], items: [3, 6, 'steps of the work, up to 18 letters each'], seconds: [6, 12] },
  menu: { name: 'Showcase Menu', use: 'a numbered list where every item is shown', words: ['the number of items', 'small words', 'TITLE in one or two lines', 'closing question'], pics: [4, 6, 'one for each item, same order'], items: [4, 6, 'item names, up to 20 letters each'], seconds: [8, 16] },
  worlds: { name: 'Worlds', use: 'one idea seen in several places or moods', words: ['small line', 'TITLE'], pics: [4, 6, 'one for each world'], items: [4, 6, 'world names, same order'], seconds: [7, 14] },
  posters: { name: 'Moving Posters', use: 'six short rules or ideas, no photographs needed', words: ['small line', 'TITLE'], pics: [0, 0, 'none'], items: [6, 6, 'IDEA IN|TWO LINES=object, where object is hourglass, key, box, light, stones or door'], seconds: [6, 12] },
  promise: { name: 'Bold Promise', use: 'a brand statement in four beats', words: ['beat 1', 'beat 2', 'beat 3', 'beat 4, the last line is orange', 'signature'], pics: [3, 3, 'one object for beats 2, 3 and 4'], seconds: [7, 14], cutout: true },
  breakout: { name: 'Feed Breakout', use: 'an ad that has to stop the scroll', words: ['one line in two rows'], pics: [1, 4, 'the product, then up to three small loose pieces of its material'], seconds: [5, 7], cutout: true },
  magazine: { name: 'Magazine', use: 'brand statements, lookbooks and launches', words: ['cover title in three lines', 'QUESTION in two lines', 'ANSWER?'], pics: [4, 4, 'cover picture, last right page, first right page, last left page'], seconds: [8, 14] },
  split: { name: 'Before and After', use: 'redesigns, with one line of light between old and new', words: ['before label', 'after label', 'closing line in two rows'], pics: [1, 2, 'before, then after. With one picture the before side is the same picture without its light'], seconds: [5, 9] },
  board: { name: 'Brand Board', use: 'a whole brand world at once', words: ['small line', 'BRAND NAME'], pics: [7, 7, 'hero, wide detail, texture, material, tall detail, use, small detail'], items: [3, 5, 'brand colours as hex values'], seconds: [5, 10] },
  founder: { name: 'Founder', use: 'the owner says one thing and shows the proof', words: ['statement in up to three rows', 'line over the proof', 'small line', 'WORD to send'], pics: [2, 2, 'the owner\'s own supplied photo, then the proof'], seconds: [7, 14], owner: true },
}
const NAMED = Object.entries(TEMPLATES).map(([id, t]) => [id, new RegExp(`\\b${t.name.replace(/ /g, '[ -]')}\\b`, 'i')] as const)
// The owner can ask for one by name: "use the Feed Breakout template".
export const askedTemplate = (t: string) => /\b(template|design|style|layout)\b/i.test(t) ? NAMED.find(([, rx]) => rx.test(t))?.[0] : undefined
const fits = (b: Brief) => Object.entries(TEMPLATES).filter(([id, t]) => b.template === id || (!b.template && (b.seconds ?? 0) >= t.seconds[0] && (b.seconds ?? 0) <= t.seconds[1] && (!t.owner || b.images?.some((x) => x.use === 'show'))))
export function templateRules(b: Brief, pictures: boolean): string {
  const l = fits(b).filter(([, t]) => pictures || !t.pics[0]); if (b.format !== 'reel' || !l.length) return ''
  return `${b.template ? 'The owner asked for this finished design, so fill template with it' : 'You may use one finished design instead of building the reel scene by scene. Choose one only when it suits the idea better than a film. Then fill template'}: id, words, pics (picture keys) and items. In words and items a | starts a new row. Use at most 14 letters in a row. With a template, scenes only give the timing and the words of each beat, shots stays empty, and every picture sits in template.pics. ${l.map(([id, t]) => `${id}: ${t.use}. ${t.seconds.join(' to ')} seconds. words: ${t.words.join('; ')}. pics: ${t.pics[2]}.${t.items ? ` items: ${t.items[2]}.` : ''}${t.cutout ? ' Ask for each picture as one whole object alone on a plain flat light grey background, without a floor or a shadow, because the studio cuts it out.' : ''}`).join(' ')}`
}
export function templateProblems(b: Brief, x: Row, keys: Set<string>): string[] {
  const t = TEMPLATES[x?.id], p: string[] = []; if (!t) return [`template must be one of ${Object.keys(TEMPLATES).join(', ')}`]
  const count = (n: string, l: unknown, [a, z]: readonly number[]) => { const k = Array.isArray(l) ? l.length : 0; if (k < a || k > z) p.push(`template ${x.id}: ${n} needs ${a === z ? a : `${a} to ${z}`}, it has ${k}`) }
  if (b.template && b.template !== x.id) p.push(`the owner asked for the ${b.template} template`)
  count('words', x.words, [t.words.length, t.words.length]); count('pics', x.pics, t.pics as unknown as number[]); if (t.items) count('items', x.items, t.items as unknown as number[])
  if ((x.words ?? []).some((w: unknown) => typeof w !== 'string' || !w.trim())) p.push(`template ${x.id}: every word field needs text`)
  for (const w of [...(x.words ?? []), ...(x.items ?? [])]) if (String(w).split('=')[0].split('|').some((r) => r.length > 34)) p.push(`template ${x.id}: "${String(w).slice(0, 40)}" is too long for one row`)
  if (['menu', 'worlds'].includes(x.id) && x.items?.length !== x.pics?.length) p.push(`template ${x.id}: give one picture for each item`)
  if (x.id === 'posters') for (const i of x.items ?? []) if (!/=(hourglass|key|box|light|stones|door)$/.test(i)) p.push(`template posters: "${String(i).slice(0, 30)}" names no known object`)
  if (x.id === 'reinvention') for (const i of x.items ?? []) if (!/^[1-9]\d?(\.\d)?$/.test(String(i))) p.push('template reinvention: items must be heights from 1 to 99')
  if (x.id === 'board') for (const i of x.items ?? []) if (!/^#[0-9a-f]{6}$/i.test(i)) p.push('template board: colours must be hex values')
  for (const k of x.pics ?? []) if (!keys.has(k)) p.push(`template ${x.id}: unknown picture ${k}`)
  if (t.owner && !/^own-/.test(x.pics?.[0] ?? '')) p.push(`template ${x.id}: the first picture must be the owner's own photo`)
  for (const o of (b.images ?? []).filter((o) => o.use === 'show')) { if (!x.pics?.includes(o.key)) p.push(`${o.key}: the owner's picture must be in template pics`); if (o.seconds) p.push(`${o.key}: a clip cannot sit in a template`) }
  if ((b.seconds ?? 0) < t.seconds[0] || (b.seconds ?? 0) > t.seconds[1]) p.push(`template ${x.id} runs ${t.seconds.join(' to ')} seconds, the brief asks ${b.seconds}`)
  return p
}
