import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { Store, id, type Row } from './db.ts'
import { chooseStyle, interpret } from './director.ts'
import { bogota } from './publishing.ts'
import { enqueue } from './queue.ts'
import { tokens } from './skills.ts'
import { lookById } from './looks.ts'
import { resolveImages } from './images.ts'
export function csv(t: string): Row[] {
  const rows: string[][] = [[]]; let q = false, c = ''
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++ } else q = false } else c += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { rows.at(-1)!.push(c); c = '' }
    else if (ch === '\n') { rows.at(-1)!.push(c.replace(/\r$/, '')); c = ''; rows.push([]) }
    else c += ch
  }
  rows.at(-1)!.push(c)
  const [h, ...b] = rows.filter((r) => r.some((x) => x.trim()))
  return b.map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), (r[i] ?? '').trim()])))
}
const F: Record<string, RegExp> = { date: /^(date|day|fecha|publish)/i, time: /^(time|hora)/i, topic: /^(topic|tema|title|idea)/i, hook: /hook|gancho/i, objective: /objective|goal|objetivo/i, product: /product/i, audience: /audience|público/i, platforms: /platform|channel|plataforma/i, format: /^(format|type|formato)/i, refs: /ref/i, cta: /cta|call/i, prompt: /^(prompt|brief|instruc)/i, priority: /prior/i, style: /^(style|recipe|estilo)/i, images: /^images?$/i, look: /^(look|design|diseño)$/i }
// A pasted prompt is used as written. The other columns are added to it, never dropped.
const instruction = (format: string, g: (k: string) => string) => [g('topic'), g('prompt') || `Make a ${format} about this.`, ...([['Hook', 'hook'], ['Objective', 'objective'], ['Product', 'product'], ['Audience', 'audience'], ['Call to action', 'cta'], ['References', 'refs']] as const).filter(([, k]) => g(k)).map(([n, k]) => `${n}: ${g(k)}`)].join('\n')
export function importCalendar(s: Store, source: string, rows: Row[]) {
  const made: Row[] = [], problems: string[] = []; let existing = 0
  rows.forEach((r, i) => {
    const g = (k: string) => String(r[Object.keys(r).find((x) => F[k].test(x)) ?? ''] ?? '').trim()
    try {
      if (!g('date') || !g('topic')) throw new Error('needs a date and a topic')
      const when = bogota(/\d:\d/.test(g('date')) ? g('date') : `${g('date')} ${(g('time') || '09:00').padStart(5, '0')}`)
      if (s.get('select id from content_calendar where source=? and publish_at=? and topic=?', source, when, g('topic'))) { existing++; return }
      const auto = !g('format') || /auto/i.test(g('format')), b = interpret(`${g('topic')} ${g('hook')}`, auto ? {} : { format: interpret(g('format')).format })
      const plats = g('platforms') ? g('platforms').toLowerCase().split(/[,/;+]\s*/).filter(Boolean) : b.platforms
      const pics = r[Object.keys(r).find((x) => F.images.test(x)) ?? ''], own = resolveImages(s, pics, b.format).map((x) => ({ id: x.asset, use: x.use, note: x.note })), style = g('style') ? chooseStyle(s, '', b.format, g('style'))!.id : ''
      const row = s.insert('content_calendar', { id: id('cal'), source, publish_at: when, topic: g('topic'), hook: g('hook'), objective: g('objective') || b.objective, product: g('product'), audience: g('audience') || b.audience, platforms: plats, format: b.format, refs: g('refs'), cta: g('cta'), priority: /high|alta|1/i.test(g('priority')) ? 1 : 2, status: 'IDEA', raw: r })
      const j = enqueue(s, 'produce', { calendar: row.id, instruction: instruction(b.format, g), format: b.format, platforms: plats, publishAt: when, ...(style ? { style } : {}), ...(b.format === 'reel' && lookById(g('look')) ? { look: lookById(g('look'))!.id } : {}), ...(own.length ? { images: own } : {}) }, { key: 'calendar:' + row.id })
      made.push({ ...row, job: j.id })
    } catch (e: any) { problems.push(`row ${i + 2}: ${e.message}`) }
  })
  return { created: made.length, existing, problems, entries: made, shared: sharedGroups(made) }
}
export function sharedGroups(e: Row[]) {
  const by = new Map<string, Row[]>()
  for (const x of e) for (const t of new Set(tokens(x.topic))) if (t.length > 3) by.set(t, [...(by.get(t) ?? []), x])
  return [...by].filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 8).map(([theme, v]) => ({ theme, entries: v.map((x) => x.id), formats: [...new Set(v.map((x) => x.format))], advice: 'Make one master reference and derive the rest. Vary layout and hook on each piece.' }))
}
export function loadCalendar(path: string): Row[] {
  if (path.endsWith('.csv')) return csv(readFileSync(path, 'utf8'))
  if (path.endsWith('.xlsx')) return execFileSync('python3', ['-I', join(import.meta.dirname, 'extract.py'), path], { encoding: 'utf8' }).split('\n').filter((l) => l.startsWith('{')).map((l) => { const c = JSON.parse(l).cells; for (const k in c) if (F.date.test(k) && /^\d{5}(\.\d+)?$/.test(c[k])) c[k] = new Date((+c[k] - 25569) * 864e5).toISOString().slice(0, 10); return c })
  throw new Error('Use CSV or XLSX. Export a Google Sheet as either.')
}
