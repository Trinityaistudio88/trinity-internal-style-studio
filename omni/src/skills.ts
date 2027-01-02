// Skills Vault: ingest documents, keep versions, search, and hand out only the level of detail a task needs.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, basename, extname } from 'node:path'
import { capture } from './run.ts'
import { Store, id, now, sha, stable, type Row } from './db.ts'
import type { Format } from './policy.ts'

export const CATEGORIES: Record<string, string> = {
  A: 'Cinematic video production', B: 'Reels and short-form', C: 'Social carousel design', D: 'Static social posts', E: 'Advertising', F: 'Branding and rebranding',
  G: 'Product design and reinvention', H: 'UI/UX and websites', I: '3D digital experiences', J: 'Graphic design and typography', K: 'Photography and art direction', L: 'Motion graphics',
  M: 'Audio and sound design', N: 'Educational storytelling', O: 'Copywriting', P: 'Social strategy', Q: 'Distribution and scheduling', R: 'Quality control', S: 'Automation and engineering', T: 'Custom',
}
export const LIFECYCLE = ['DISCOVERED', 'INDEXED', 'CLASSIFIED', 'SPECIFIED', 'IMPLEMENTED', 'TESTED', 'APPROVED', 'ACTIVE', 'DEPRECATED', 'BLOCKED'] as const
const STOP = new Set('a an the and or of to in on for with my your our is are be this that it as at by from into about make create how what use using i me we you every one no not'.split(' '))
const KEYWORDS: [string, RegExp][] = [
  ['I', /\b(three\.?js|webgl|react three fiber|r3f|3d website|3d-site|spline|glb)\b/gi], ['H', /\b(website|landing page|gsap|scroll|responsive|navbar|hero section|next\.js)\b/gi],
  ['C', /\b(carousel|slides?|swipe)\b/gi], ['B', /\b(reel|shorts?|tiktok|hook|captions?|talking head)\b/gi], ['A', /\b(cinematic|storyboard|camera|dolly|veo|kling)\b/gi],
  ['F', /\b(rebrand|brand identity|logo|brand kit|moodboard)\b/gi], ['G', /\b(product reinvention|packshot|product hero|packaging)\b/gi], ['E', /\b(advert|campaign|promo|ad reel)\b/gi],
  ['L', /\b(motion|animation|kinetic|easing|parallax)\b/gi], ['M', /\b(audio|sound|voice|lufs|whoosh|music)\b/gi], ['N', /\b(tutorial|lesson|explain|how-to|teach)\b/gi], ['D', /\b(poster|static|single image|cover)\b/gi],
]
const FORMAT_RX: [Format, RegExp][] = [
  ['reel', /\b(reel|short|tiktok|video|9:16)\b/i], ['carousel', /\b(carousel|slides?|swipe)\b/i], ['website3d', /\b(3d (web)?site|three\.?js|webgl|react three)\b/i],
  ['website', /\b(web ?site|landing page|web page)\b/i], ['static', /\b(poster|static|post|cover|single image|4:5)\b/i], ['ad', /\b(ad|ads|advert\w*|promo\w*|campaign)\b/i],
  ['branding', /\b(brand identity|rebrand\w*|branding|moodboard)\b/i], ['product', /\b(product (hero|reinvention|creation|design)|packshot|packaging)\b/i],
]
// A long document mentions many formats in passing. Keep only those it is really about.
function formatsOf(text: string): Format[] {
  const n = FORMAT_RX.map(([f, rx]) => [f, (text.match(new RegExp(rx.source, 'gi')) ?? []).length] as const), top = Math.max(...n.map((x) => x[1]))
  return n.filter((x) => x[1] > 0 && x[1] >= top * 0.3).map((x) => x[0])
}
// Words that describe how to make something. They matter more than the topic, which often collides with library text.
const CRAFT = new Set(tokens0('cinematic luxury premium editorial collage kinetic gallery presenter tutorial lesson education story explainer steps diagram list product reinvention creation rebranding packshot launch poster motion typography cheat sheet workflow advertising campaign brand identity landing page scroll design system 3d webgl showcase before after proof system map agent team'))
const INTENT: [RegExp, string][] = [
  [/\b(explain\w*|how (to|\w+ \w+ works?)|teach|learn|guide|tips?|ways)\b/i, 'tutorial lesson education explainer steps workflow storytelling'],
  [/\b(reinvent\w*|redesign|transform)\b/i, 'product reinvention creation rebranding luxury'],
  [/\b(perfume|fragrance|jewel\w*|watch|cosmetic|serum|beauty)\b/i, 'product hero luxury packshot'],
  [/\b(advert\w*|campaign|promo\w*|launch)\b/i, 'advertising campaign launch product'],
  [/\b(site|website|landing page)\b/i, 'landing page scroll design system page structure signature'],
  [/\b(agents?|automation|workforce)\b/i, 'system map agent team'],
]
function tokens0(x: string) { return tokens(x) }
export const expand = (q: string) => INTENT.filter(([rx]) => rx.test(q)).map(([, t]) => t).join(' ')
export function classify(text: string) {
  const scored = KEYWORDS.map(([k, rx]) => [k, (text.match(rx) ?? []).length] as const).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])
  return { category: scored[0]?.[0] ?? 'T', formats: formatsOf(text) }
}
export function tokens(s: string): string[] { return (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1')) }

export type Draft = { slug: string; name: string; description: string; text: string; locator: string; kind: 'executable' | 'reference'; formats: Format[]; category: string; procedure: string[]; requires: string[]; constraints: string[]; never?: string }

function extract(path: string): string {
  const e = extname(path).toLowerCase()
  if (['.md', '.txt', '.json', '.csv', '.html'].includes(e)) return readFileSync(path, 'utf8')
  if (e === '.pdf') return capture('pdftotext', ['-layout', path, '-'])
  // Archives and spreadsheets are read as data by an isolated Python process. Nothing inside them is executed.
  if (e === '.xlsx' || e === '.skill' || e === '.docx') return capture('python3', ['-I', join(import.meta.dirname, 'extract.py'), path])
  if (e === '.py') return readFileSync(path, 'utf8') // indexed as text only
  return ''
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

// Drive prompt files that do not name their own style code.
const DRIVE_CODES: [RegExp, string][] = [[/^the reel by aslaniedits/i, 'ST1'], [/^arrow prompt/i, 'ST9'], [/^trinity carousel prompts/i, 'ST10'], [/^singleimage prompt/i, 'ST11'], [/^slideinpopreel/i, 'ST12'], [/^brand reel/i, 'ST13'], [/^moodboard reel/i, 'ST14'], [/^carrousel reel video/i, 'ST15'], [/^slide ?2\./i, 'ST16'], [/^slide ?3\./i, 'ST17'], [/^final slide/i, 'ST18']]
export const styleCode = (file: string, text: string) => text.match(/^\s*(ST\d+)\s*-\s/)?.[1] ?? DRIVE_CODES.find(([rx]) => rx.test(file))?.[1]
export function drafts(path: string, text: string): Draft[] {
  const file = basename(path), out: Draft[] = []
  const add = (name: string, body: string, locator: string, more: Partial<Draft> = {}) => {
    const c = classify(name + '\n' + body)
    out.push({ slug: slug(name), name: clean(name), description: clean(body).slice(0, 220), text: body.trim(), locator, kind: 'reference', formats: more.formats?.length ? more.formats : c.formats, category: c.category, procedure: [], requires: [], constraints: [], ...more, ...(more.formats?.length ? {} : { formats: c.formats }) })
  }
  if (file.endsWith('.xlsx')) {
    for (const line of text.split('\n')) {
      if (!line.startsWith('{')) continue
      const { sheet, row, cells } = JSON.parse(line) as { sheet: string; row: number; cells: Record<string, string> }
      if (sheet === 'Recipes' && /^P\d+/.test(cells.Recipe ?? '')) {
        const c = cells, k = Object.keys(c)
        const g = (rx: RegExp) => c[k.find((x) => rx.test(x)) ?? ''] ?? ''
        add(`${c.Recipe} ${c.Name}`, `Use for: ${g(/^Use it/)}\nIMAGE: ${g(/^Master/)}\nMOTION: ${g(/^Reel/)}\nCAROUSEL: ${g(/^Carousel/)}`, `Recipes!row ${row}`, {
          description: g(/^Use it/), formats: ['reel', 'carousel', 'static'], procedure: [g(/^Master/), g(/^Reel/), g(/^Carousel/)].filter(Boolean), requires: g(/^Assets/).split(/,\s*/).filter(Boolean), never: g(/^Never/),
        })
      }
      if (sheet === 'Styles' && /^ST\d+/.test(cells.Code ?? '')) add(`${cells.Code} ${cells.Name}`, `${cells.Goal ?? ''}\n${cells.Format ?? ''}\n${cells['Look and hook'] ?? ''}\n${cells['How to use'] ?? ''}`, `Styles!row ${row}`, { description: `${cells.Goal ?? ''}. ${cells['Look and hook'] ?? ''}`, requires: ['Full prompt file in Google Drive'] })
    }
    return out
  }
  if (file.endsWith('.skill')) {
    for (const part of text.split(/^=== FILE /m).slice(1)) {
      const nl = part.indexOf('\n'), p = part.slice(0, nl).trim(), body = part.slice(nl + 1)
      const fm = body.match(/^---\n([\s\S]*?)\n---/)
      const nm = fm?.[1].match(/^name:\s*(.+)$/m)?.[1] ?? body.match(/^#\s+(.+)$/m)?.[1] ?? p
      const ds = fm?.[1].match(/^description:\s*"?(.+?)"?$/m)?.[1]
      add(nm, body.replace(/^---[\s\S]*?---\n/, ''), p, ds ? { description: ds } : {})
    }
    return out
  }
  if (file.endsWith('.py')) return []
  // One file can hold several numbered styles, each under its own bar. Every style keeps the shared rules it depends on.
  const many = [...text.matchAll(/^={8,}\n(ST\d+)\s{2,}(.+)\n={8,}\n/gm)]
  if (many.length > 1) {
    const shared = text.slice(0, many[0].index).trim(), rules = text.match(/^={8,}\nMIXING RULES[\s\S]*$/m)?.[0].trim() ?? ''
    many.forEach((m, i) => { const end = many[i + 1]?.index ?? (rules ? text.indexOf(rules) : text.length); add(`${m[1]} ${m[2]}`, `${m[0].trim()}\n${text.slice(m.index + m[0].length, end).trim()}\n\n${shared}\n\n${rules}`, `style ${m[1]}`, { description: `Thumbnail or cover. ${clean(text.slice(m.index + m[0].length, end))}`.slice(0, 220), formats: ['carousel', 'static'], category: 'C' }) })
    return out
  }
  // A Drive style file is one skill. It fills in the short row the style library sheet holds for the same code.
  const code = styleCode(file, text)
  if (code) {
    const head = text.split('\n')[0].match(/^\s*ST\d+\s*-\s*(.+?)\s*$/)?.[1] ?? file.replace(/\.\w+$/, '')
    add(`${code} ${head}`, text, 'Drive style file', { description: clean(text.match(/Use for:\s*(.+)/)?.[1] ?? text.match(/WHAT IT IS\s+([\s\S]{20,220}?)\n\s*\n/)?.[1] ?? head), formats: [...(/\breel\b|\bMP4\b/i.test(text) ? ['reel' as const] : []), ...(/carousel|slides/i.test(text) ? ['carousel' as const] : []), ...(/\bposter|single post|\bcover\b/i.test(text) ? ['static' as const] : [])] })
    return out
  }
  // Long documents are split by their own headings so a request loads one section, not the file.
  const parts = file.endsWith('.md') ? text.split(/^(?=##\s)/m) : [text]
  const title = text.match(/^#\s+(.+)$/m)?.[1] ?? file.replace(/\.\w+$/, '').replace(/ \(\d\)$/, '')
  if (parts.length < 3) add(title, text, 'whole document')
  else for (const p of parts) { const h = p.match(/^##\s+(.+)$/m)?.[1]; if (h && p.length > 200) add(`${title}: ${h}`, p, `section "${h}"`) }
  return out
}
const definition = (d: Draft, doc: Row) => ({
  id: d.slug, name: d.name, description: d.description, category: d.category, subcategory: null, purpose: d.description, formats: d.formats,
  recommended: d.description, inappropriate: d.never ?? 'Not stated in the source.', inputs: { required: d.requires, optional: [] }, outputs: d.formats, tools: ['claude', 'remotion', 'chrome', 'ffmpeg'],
  references: d.requires, constraints: d.constraints, dependencies: [], source: { document: doc.path, checksum: doc.checksum, locator: d.locator }, procedure: d.procedure, checks: ['SENTINEL deterministic checks', 'SENTINEL creative review'],
  failure: ['A required input is missing', 'The deliverable scores below the gate'], recovery: ['Targeted correction, two attempts at most', 'Change the method, then block'], kind: d.kind, body: d.text,
  examples: { input: `Create a ${d.formats[0] ?? 'post'} using ${d.name}`, output: null }, last_verified: null, limitations: d.kind === 'reference' ? ['Reference technique. No production run has verified it.'] : [],
})
export function ingest(s: Store, paths: string[]) {
  for (const [k, n] of Object.entries(CATEGORIES)) if (!s.get('select id from skill_categories where id=?', k)) s.insert('skill_categories', { id: k, name: n })
  const report = { files: 0, unchanged: 0, duplicates: [] as string[], newSkills: 0, updated: 0, unreadable: [] as string[] }
  const files = paths.flatMap((p) => statSync(p).isDirectory() ? readdirSync(p).map((f) => join(p, f)).filter((f) => statSync(f).isFile()) : [p])
  for (const path of files) {
    report.files++
    const raw = readFileSync(path), checksum = sha(raw)
    if (s.get('select id from skill_documents where path=? and checksum=? and active=1', path, checksum)) { report.unchanged++; continue }
    const twin = s.get('select path from skill_documents where checksum=? and active=1', checksum)
    if (twin) { report.duplicates.push(`${basename(path)} = ${basename(twin.path)}`); continue }
    const text = extract(path)
    if (!text) { report.unreadable.push(basename(path)); continue }
    s.tx(() => {
      s.run('update skill_documents set active=0 where path=?', path)
      const back = s.get('select * from skill_documents where path=? and checksum=?', path, checksum)
      const doc = back ?? s.insert('skill_documents', { id: id('doc'), path, checksum, title: basename(path), bytes: raw.length, body: text, indexed_at: now(), active: true })
      if (back) s.run('update skill_documents set active=1 where id=?', back.id)
      for (const d of drafts(path, text)) {
        const st = d.slug.match(/^(st\d+)-/)?.[1], known = st && s.get("select id,name,current_version v from skills where id like ? limit 1", st + '-%')
        if (known) {
          const old = JSON.parse(s.get('select definition from skill_versions where skill_id=? and version=?', known.id, known.v)!.definition)
          if (d.locator.startsWith('Styles!') && old.source.locator === 'Drive style file') continue // the sheet row never replaces the full style
          if (/replaces this card at first Drive sync/.test(d.text) && old.body.length > d.text.length) continue // nor does an early short card
          d.slug = known.id; d.name = known.name
        }
        const def = definition(d, doc), sum = sha(stable({ ...def, source: def.source.locator }))
        const cur = s.get('select * from skills where id=?', d.slug)
        const last = cur && s.get('select * from skill_versions where skill_id=? and version=?', d.slug, cur.current_version)
        if (last?.checksum === sum) continue
        const v = cur ? cur.current_version + 1 : 1
        if (!cur) { s.insert('skills', { id: d.slug, name: d.name, description: d.description, category_id: d.category, formats: d.formats, kind: d.kind, state: 'SPECIFIED', current_version: 1, enabled: true, quality: null }); report.newSkills++ }
        else { s.run('update skills set name=?,description=?,category_id=?,formats=?,current_version=?,state=? where id=?', d.name, d.description, d.category, d.formats, v, 'SPECIFIED', d.slug); report.updated++ }
        s.insert('skill_versions', { id: id('skv'), skill_id: d.slug, version: v, definition: def, document_id: doc.id, locator: d.locator, checksum: sum, approval: 'pending', created_at: now() })
      }
    })
  }
  s.event('ingest', report)
  return report
}
// LEVEL 1: names and descriptions. LEVEL 2: instructions. LEVEL 3: the full source. LEVEL 4: named execution resources.
const SHORT = 4000
export function load(s: Store, skillId: string, level: 1 | 2 | 3 | 4, version?: number, full = false) {
  const sk = s.get('select * from skills where id=?', skillId)
  if (!sk) throw new Error('unknown skill ' + skillId)
  const card = { id: sk.id, name: sk.name, description: sk.description, category: sk.category_id, formats: JSON.parse(sk.formats), state: sk.state, version: version ?? sk.current_version }
  if (level === 1) return card
  const v = s.get('select * from skill_versions where skill_id=? and version=?', skillId, card.version)
  if (!v) throw new Error('unknown version')
  const d = JSON.parse(v.definition)
  if (version) Object.assign(card, { name: d.name, description: d.description, category: d.category, formats: d.formats })
  if (level === 2) return { ...card, procedure: d.procedure.length ? d.procedure : [full ? d.body : d.body.slice(0, SHORT)], ...(!full && !d.procedure.length && d.body.length > SHORT ? { shortened: `First ${SHORT} of ${d.body.length} characters. Load level 3 for the rest.` } : {}), constraints: d.constraints, inappropriate: d.inappropriate, inputs: d.inputs, source: d.source }
  if (level === 4) return { ...card, references: d.references, source: d.source }
  return { ...card, definition: d, sourceText: s.get('select body from skill_documents where id=?', v.document_id)?.body }
}
export type Hit = { id: string; name: string; score: number; why: string }
export function search(s: Store, query: string, opt: { format?: Format; limit?: number; packs?: boolean } = {}): Hit[] {
  const rows = s.all("select k.*, v.definition from skills k join skill_versions v on v.skill_id=k.id and v.version=k.current_version where k.enabled=1 and k.state not in ('DEPRECATED','BLOCKED')" + (opt.packs ? '' : " and k.kind<>'technique'"))
  const own = new Set(tokens(query).filter((t) => !/^\d+$/.test(t))), craft = new Set([...tokens(expand(query)), ...[...own].filter((t) => CRAFT.has(t))])
  const q = [...new Set([...own, ...craft])]
  const docs = rows.map((r) => { const d = JSON.parse(r.definition); return { r, name: tokens(r.name + ' ' + r.description), body: tokens(d.body) } })
  const avg = docs.reduce((a, d) => a + d.body.length, 0) / (docs.length || 1)
  const df = new Map(q.map((t) => [t, docs.filter((d) => d.name.includes(t) || d.body.includes(t)).length]))
  return docs.map(({ r, name, body }) => {
    let score = 0; const hit: string[] = []
    for (const t of q) {
      const idf = Math.log(1 + (docs.length - df.get(t)! + 0.5) / (df.get(t)! + 0.5))
      const tf = body.filter((x) => x === t).length, nf = name.filter((x) => x === t).length
      if (tf + nf) hit.push(t)
      score += (craft.has(t) ? 1 : 0.3) * idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * body.length / avg)) + 1.5 * Math.min(nf, 2))
    }
    const formats = JSON.parse(r.formats) as string[]
    if (opt.format) score = formats.includes(opt.format) ? score * 1.35 + 0.4 : score * 0.3
    if (r.quality) score *= 0.8 + 0.4 * (r.quality / 100) // only ever set from measured reviews
    return { id: r.id, name: r.name, score: +score.toFixed(3), why: `matches ${hit.join(', ') || 'format only'}${opt.format && formats.includes(opt.format) ? `; supports ${opt.format}` : ''}` }
  }).filter((h) => h.score > 0.5).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, opt.limit ?? 10)
}
// Skills brought over from Claude in one pack. They advise, and never crowd out the owner's own styles.
export const CLAUDE_PACK = 'claude-creative-skills.skill'
export const fromClaude = (s: Store, skillId: string) => !!s.get('select 1 x from skills k join skill_versions v on v.skill_id=k.id and v.version=k.current_version join skill_documents d on d.id=v.document_id where k.id=? and d.path like ?', skillId, '%' + CLAUDE_PACK)
// Smallest sufficient set: drop a candidate that mostly repeats one already chosen.
export function select(s: Store, query: string, format: Format, max: number): Hit[] {
  const hits = search(s, query, { format, limit: 20 }), top = hits[0]?.score ?? 0, chosen: (Hit & { t: Set<string> })[] = []
  for (const h of hits) {
    if (chosen.length >= max || h.score < top * 0.35) break
    const t = new Set(tokens(load(s, h.id, 2) && JSON.stringify(load(s, h.id, 2))))
    if (chosen.some((c) => [...t].filter((x) => c.t.has(x)).length / Math.min(t.size, c.t.size) > 0.7)) continue
    chosen.push({ ...h, t })
  }
  return chosen.map(({ t, ...h }) => h)
}
export function setState(s: Store, skillId: string, state: (typeof LIFECYCLE)[number], evidence: { toolsConnected?: boolean; testsPassed?: boolean; approvedBy?: string } = {}) {
  if (state === 'ACTIVE' && !(evidence.toolsConnected && evidence.testsPassed && evidence.approvedBy)) throw new Error('ACTIVE needs connected tools, passing tests and owner approval')
  if (!s.run('update skills set state=? where id=?', state, skillId)) throw new Error('unknown skill')
  s.event('skill_state', { skillId, state, ...evidence })
}
export function exportSkill(s: Store, skillId: string, dir: string) {
  const { definition: d, version } = load(s, skillId, 3) as any, out = join(dir, skillId)
  mkdirSync(out, { recursive: true })
  const { body, ...manifest } = d
  writeFileSync(join(out, 'manifest.json'), JSON.stringify({ ...manifest, version }, null, 2))
  writeFileSync(join(out, 'SKILL.md'), `---\nname: ${skillId}\ndescription: ${JSON.stringify(d.description)}\n---\n\n# ${d.name}\n\nVersion ${version}. Kind: ${d.kind}. Source: ${d.source.document} (${d.source.locator}).\n\n${d.procedure.length ? '## Procedure\n\n' + d.procedure.map((p: string, i: number) => `${i + 1}. ${p}`).join('\n') : body}\n\n## Do not use for\n\n${d.inappropriate}\n`)
}
// A new server starts with an empty vault. This brings back the skills exported with this copy; a later sync of the originals adds new versions on top.
export function restoreSkills(s: Store, dir: string) {
  for (const [k, n] of Object.entries(CATEGORIES)) if (!s.get('select id from skill_categories where id=?', k)) s.insert('skill_categories', { id: k, name: n })
  let restored = 0
  for (const name of readdirSync(dir)) {
    const m = join(dir, name, 'manifest.json'), t = join(dir, name, 'SKILL.md')
    if (!existsSync(m) || !existsSync(t)) continue
    const { version: _v, ...d } = JSON.parse(readFileSync(m, 'utf8')), text = readFileSync(t, 'utf8')
    if (s.get('select id from skills where id=?', d.id)) continue
    const body = d.procedure.length ? d.procedure.join('\n') : text.replace(/^---[\s\S]*?\n---\n+# .*\n+Version .*\n+/, '').replace(/\n+## Do not use for\n[\s\S]*$/, ''), def = { ...d, body }
    s.tx(() => {
      const doc = s.insert('skill_documents', { id: id('doc'), path: t, checksum: sha(text), title: basename(d.source.document), bytes: Buffer.byteLength(text), body: text, indexed_at: now(), active: true })
      s.insert('skills', { id: d.id, name: d.name, description: d.description, category_id: d.category, formats: d.formats, kind: d.kind, state: 'SPECIFIED', current_version: 1, enabled: true, quality: null })
      s.insert('skill_versions', { id: id('skv'), skill_id: d.id, version: 1, definition: def, document_id: doc.id, locator: d.source.locator, checksum: sha(stable({ ...def, source: d.source.locator })), approval: 'pending', created_at: now() })
    })
    restored++
  }
  if (restored) s.event('skills_restored', { restored })
  return restored
}
export function atlas(s: Store) {
  return s.all('select * from skills order by category_id,name').map((r) => {
    const d = JSON.parse(s.get('select definition from skill_versions where skill_id=? and version=?', r.id, r.current_version)!.definition)
    return { id: r.id, name: r.name, category: CATEGORIES[r.category_id], formats: JSON.parse(r.formats), needs: d.inputs.required, tools: d.tools, state: r.state, kind: r.kind, tested: ['TESTED', 'APPROVED', 'ACTIVE'].includes(r.state), operational: r.state === 'ACTIVE', source: `${basename(d.source.document)} (${d.source.locator})`, example: d.examples.input }
  })
}

// Everything the owner can pick from, with the complete prompt text exactly as it is in the source file.
export function library(s: Store) {
  return s.all("select k.id,k.name,k.description,k.category_id,k.formats,v.definition from skills k join skill_versions v on v.skill_id=k.id and v.version=k.current_version where k.enabled=1 and k.kind<>'technique' order by k.name").map((r) => {
    const d = JSON.parse(r.definition), code = r.id.match(/^(st\d+(?:-st\d+)?|p\d+)-/)?.[1].toUpperCase() ?? null
    return { id: r.id, code, name: r.name.replace(/^(ST\d+(-ST\d+)?|P\d+)\s+/, ''), description: r.description, category: CATEGORIES[r.category_id], formats: JSON.parse(r.formats), kind: code ? 'style' : 'method', source: basename(d.source.document), needs: d.inputs.required, never: d.inappropriate, text: d.body, complete: !(d.inputs.required ?? []).includes('Full prompt file in Google Drive') }
  }).sort((a, b) => Number(!a.code) - Number(!b.code) || (a.code ?? '').localeCompare(b.code ?? '', 'en', { numeric: true }) || a.name.localeCompare(b.name))
}
// The Account Research tab: 188 layouts the owner studied. Ideas for structure only, never something to copy.
export type Ref = { id: string; type: string; format: 'reel' | 'carousel' | 'static'; what: string; use: string; prompt: string; recipe: string; industry: string; link: string; views: string }
export function references(s: Store): Ref[] {
  const doc = s.all("select body from skill_documents where active=1 and path like '%.xlsx'").find((d) => (d.body as string).includes('"Account Research"')); if (!doc) return []
  return (doc.body as string).split('\n').filter((l) => l.startsWith('{"sheet": "Account Research"')).map((l) => { const c = JSON.parse(l).cells, t = String(c.Type ?? ''); return { id: c.ID, type: t, format: /^caro/i.test(t) ? 'carousel' : /^post/i.test(t) ? 'static' : 'reel', what: c['What it is'] ?? '', use: c['Use it for'] ?? '', prompt: c['Prompt (adapted to Trinity Ad)'] ?? '', recipe: c.Recipe ?? '', industry: c.Industry ?? 'Any', link: c.Link ?? '', views: String(c.Views ?? '') } as Ref }).filter((r) => r.id)
}
export function matchReferences(s: Store, query: string, format: Format, n = 2, skip = new Set<string>()): Ref[] {
  const q = new Set(tokens(query)), named: string[] = query.match(/\bR\d{3}\b/g) ?? [], f = ['reel', 'carousel'].includes(format) ? format : 'static'
  return references(s).map((r) => ({ r, k: named.includes(r.id) ? 1e6 : r.format !== f || skip.has(r.id) ? 0 : new Set(tokens(`${r.use} ${r.what} ${r.industry}`).filter((t) => q.has(t))).size })).filter((x) => x.k >= 2).sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.r)
}
// The files that ship with the studio, then the owner's own library folder. Unchanged files are skipped.
export function ingestBundled(s: Store, extra?: string) {
  const root = join(import.meta.dirname, '../library'), isDir = (d: string) => { try { return statSync(d).isDirectory() } catch { return false } }
  return ingest(s, [join(root, 'files'), join(root, 'drive'), ...(extra ? [extra] : [])].filter(isDir))
}
