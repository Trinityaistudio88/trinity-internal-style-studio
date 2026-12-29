import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Store } from './db.ts'
import { seedProviders } from './governance.ts'
import { atlas, exportSkill, ingest } from './skills.ts'
const [cmd, ...a] = process.argv.slice(2), s = new Store(join(process.env.TRI_DATA ?? 'data', 'trinity.db')); seedProviders(s)
if (cmd === 'ingest') console.log(ingest(s, a))
else if (cmd === 'skills') { for (const k of s.all('select id from skills')) exportSkill(s, k.id, a[0] ?? 'skills'); console.log('exported', s.get('select count(*) n from skills')!.n) }
else if (cmd === 'atlas') {
  const rows = atlas(s), out = a[0] ?? 'docs', cats = [...new Set(rows.map((r) => r.category))], q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`, c = (t: unknown) => String(t).replace(/\|/g, '/').replace(/\s+/g, ' ')
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'capability-atlas.csv'), ['Skill,Category,Formats,Needs,State,Kind,Source,Example', ...rows.map((r) => [r.name, r.category, r.formats.join(' '), r.needs.join('; '), r.state, r.kind, r.source, r.example].map(q).join(','))].join('\n'))
  writeFileSync(join(out, 'capability-atlas.md'), `# TRINITY Creative Capability Atlas\n\n${rows.length} skills in ${cats.length} categories, taken from the uploaded library. SPECIFIED means the method is documented but no production has verified it yet.\n\n` + cats.map((k) => `## ${k}\n\n| Skill | Formats | State | Source |\n|---|---|---|---|\n${rows.filter((r) => r.category === k).map((r) => `| ${c(r.name)} | ${r.formats.join(', ')} | ${r.state} | ${c(r.source)} |`).join('\n')}\n`).join('\n'))
  console.log(rows.length, 'skills,', cats.length, 'categories')
} else { console.error('Use: ingest <paths> | skills [dir] | atlas [dir]'); process.exit(1) }
