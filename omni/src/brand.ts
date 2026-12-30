// The owner's brand, from TRINITY-AD-MASTER-BRAND-BIBLE.md version 1.0. The bible outranks the earlier canon.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { Store } from './db.ts'
import { register } from './assets.ts'
export const BRAND_RULES = [
  'Brand: Trinity Ad. Making ordinary products impossible to ignore. Voice: short, confident, sharp, useful. English unless the brief says otherwise.',
  'Headlines are Archivo ExtraBold, short, with ONE orange idea: name those exact words in accent. Orange may cover at most 10% of any finished picture, also when it comes from a photo, a clip or a filmed product, so never fill the frame with an orange picture. Body is Inter.',
  'Founder lock: if a person is needed, it is only the owner, Daniela Wild, from a supplied photo or footage used exactly as it is. Never generate, redraw or replace a person, and never invent speech, quotes or stories for the founder. Product-only is always a good alternative.',
  'Logo lock: never draw, describe or generate the logo or the wordmark. The renderer places supplied artwork, or nothing.',
  'Use one or two motifs per piece: halo, arrow, before and after line, underline, covered product, lit pedestal. Do not put them all on every post.',
  'No robots, glowing brains, circuits, stock business scenes, purple or blue gradients. No invented figures, clients, testimonials, likes or views. Say concept when a product does not exist.',
  'For product redesign, reinvention or rebranding reels, follow ST40, the coffee paste model: ordinary world, raw material, sense, the turn, two proofs, hero, end line. Fill shots with one entry per filmed scene.',
].join('\n')
// Words that would make an image tool invent a person.
export const PERSON = /\b(woman|women|man|men|girl|boy|founder|presenter|spokesperson|influencer|entrepreneur|fashion model|crowd|people|person|selfie)\b/i
const PHOTOS: [string, string][] = [['01-founder-hero.webp', 'Daniela, orange halo portrait'], ['03-manifesto.webp', 'Post: Nothing extraordinary deserves to be invisible'], ['04-product-editorial.webp', 'Post: How amazing products become iconic'], ['05-ordinary-is-expensive.webp', 'Post: Ordinary is expensive'], ['founder-portrait-bw.jpeg', 'Daniela, black and white portrait'], ['founder-street-sign.jpeg', 'Daniela, sign in the street'], ['founder-dog-street-bw.jpeg', 'Daniela, dog and street'], ['02-original-logo.webp', 'Original logo on white']]
// Puts the owner's approved pictures on the image shelf, byte for byte.
export async function seedBrand(s: Store, media: string) {
  const d = join(import.meta.dirname, '../library/brand'); let n = 0
  for (const [f, name] of PHOTOS) {
    const p = join(d, f); if (!existsSync(p) || s.get('select id from asset_versions where asset_key=?', 'brand/' + f)) continue
    const m = await sharp(p).metadata(); register(s, { key: 'brand/' + f, kind: 'upload', provider: 'owner', file: p, width: m.width, height: m.height, rights: 'Supplied by the owner', tags: name }, media); n++
  }
  return n
}
