// What the owner may order and what a website plan must respect. Fixed rules, no model calls.
import type { Row } from './db.ts'
export type SiteInfo = { business?: string; whatsapp?: string; booking?: string; email?: string; address?: string; hours?: string; colors?: string[] }
const TEXT = { business: 80, address: 200, hours: 300 } as const, FIELDS = ['business', 'whatsapp', 'booking', 'email', 'address', 'hours', 'colors']
export function readSite(x: unknown): SiteInfo {
  if (x === undefined || x === null) return {}
  if (typeof x !== 'object' || Array.isArray(x)) throw new Error('The website details could not be read')
  const i = x as Row, out: SiteInfo = {}, odd = Object.keys(i).find((k) => !FIELDS.includes(k)); if (odd) throw new Error(`${odd} is not a website detail`)
  const said = (k: string) => { if (i[k] !== undefined && i[k] !== null && k !== 'colors' && typeof i[k] !== 'string') throw new Error(`${k} must be text`); return String(i[k] ?? '').trim() }
  for (const [k, max] of Object.entries(TEXT) as [keyof typeof TEXT, number][]) { const t = said(k); if (t.length > max) throw new Error(`${k} is too long`); if (t) out[k] = t }
  const wa = said('whatsapp'); if (wa) { if (!/^\+?[\d\s().-]+$/.test(wa) || !/^\d{8,15}$/.test(wa.replace(/\D/g, ''))) throw new Error('Write the WhatsApp number with its country code, for example +57 300 123 4567'); out.whatsapp = wa }
  const url = said('booking'); if (url) { let u: URL | null = null; try { u = new URL(url) } catch { /* refused below */ } if (u?.protocol !== 'https:' || u.username) throw new Error('The booking link must start with https://'); out.booking = u.href }
  const mail = said('email'); if (mail) { if (!/^[^\s@<>"'?&]+@[^\s@<>"'?&]+\.[a-z]{2,}$/i.test(mail)) throw new Error('The email address is not complete'); out.email = mail }
  if (i.colors !== undefined && i.colors !== null) { const l = Array.isArray(i.colors) ? i.colors : null; if (!l || l.length > 4 || l.some((c) => typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c))) throw new Error('Write up to four colours like #1A2B3C'); if (l.length) out.colors = l.map((c) => c.toUpperCase()) }
  return out
}
const lum = (c: string) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, k) => a + v * [0.2126, 0.7152, 0.0722][k], 0)
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
// A brand counts as real only when the owner wrote its name.
export const isConcept = (p: Row, info: SiteInfo, order: string) => !info.business && !(String(p.brand ?? '').trim().length > 1 && order.toLowerCase().includes(String(p.brand).trim().toLowerCase()))
// Claims a visitor would take for fact. English and Spanish, the languages the owner sells in.
const CLAIM = /\b(awards?|award-winning|testimonials?|\d[- ]star|top[- ]rated|trusted by|guaranteed?|certified|years of experience|clients? love|premiad\w*|testimonios?|garantizad\w*|garantía|certificad\w*|años de experiencia)\b/gi
export const wordsOf = (p: Row): string[] => [p.title, p.description, p.action?.label, ...(p.stages ?? []).flatMap((x: Row) => [x.title, x.body, x.alt]), p.offer?.title, ...(p.offer?.items ?? []).flatMap((x: Row) => [x.name, x.text]), p.steps?.title, ...(p.steps?.items ?? []).flatMap((x: Row) => [x.name, x.text]), p.gallery?.title, p.closing?.title, p.closing?.body, ...Object.values(p.words ?? {})].filter((x) => x !== undefined && x !== null).map(String)
export function siteProblems(p: Row, info: SiteInfo, order: string): string[] {
  const out: string[] = [], hex = /^#[0-9a-f]{6}$/i, known = `${order} ${Object.values(info).flat().join(' ')}`.toLowerCase()
  const need = (ok: unknown, m: string) => { if (!ok) out.push(m) }
  need(p.stages?.length === 4, `the film needs exactly 4 stages, not ${p.stages?.length ?? 0}`); need(p.moves?.length === 3 && p.moves.every((x: unknown) => String(x).trim()), 'the film needs exactly 3 moves')
  need(p.offer?.items?.length >= 2 && p.offer.items.length <= 8, 'the offer needs 2 to 8 items'); need(p.steps?.items?.length === 3, 'how it works needs 3 steps')
  for (const [n, x] of (p.stages ?? []).entries()) { need(x.title?.trim() && x.body?.trim() && x.alt?.trim(), `stage ${n + 1} misses a title, a sentence or a picture description`); need(String(x.title ?? '').trim().split(/\s+/).length <= 7, `the title of stage ${n + 1} is longer than 7 words`); need(String(x.body ?? '').length <= 160, `the sentence of stage ${n + 1} is longer than 160 characters`) }
  for (const k of ['brand', 'title', 'description']) need(String(p[k] ?? '').trim(), `${k} is missing`)
  need(p.action?.label?.trim() && p.action.label.length <= 28, 'the button needs a label of at most 28 characters'); need(p.closing?.title?.trim(), 'the closing title is missing')
  for (const k of ['skip', 'address', 'hours', 'email', 'concept', 'film']) need(String(p.words?.[k] ?? '').trim(), `words.${k} is missing`)
  need(/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(p.language ?? ''), 'language must be a code such as en or es'); need(['editorial', 'bold'].includes(p.type), 'type must be editorial or bold')
  const c = p.palette ?? {}
  if (![c.bg, c.ink, c.accent].every((x) => hex.test(x ?? ''))) out.push('palette needs bg, ink and accent as #RRGGBB')
  else { const r = contrast(c.bg, c.ink); need(r >= 4.5, `ink on bg has contrast ${r.toFixed(1)}, at least 4.5 is needed`); need(!info.colors || info.colors.includes(c.accent.toUpperCase()), `accent must be one of the owner's colours: ${info.colors?.join(', ')}`) }
  for (const t of wordsOf(p)) {
    for (const m of t.match(/[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?(?:%|€|usd|cop)|\d[\d.,:]*\d/gi) ?? []) if (!known.includes(m.toLowerCase())) out.push(`"${m}" is a figure the owner did not give`)
    for (const m of t.match(CLAIM) ?? []) if (!known.includes(m.toLowerCase())) out.push(`"${m}" is a claim the owner did not give`)
    if (/https?:|www\.|\S@\S/i.test(t)) out.push('links and addresses are placed by the studio, not written in the text')
  }
  return [...new Set(out)]
}
