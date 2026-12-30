// What each production taught us. Suggestions appear only after enough comparable work exists.
import { Store, id, now, type Row } from './db.ts'
export function learn(s: Store, campaign: string, gate: { lowest: number; publish: boolean; problems: string[] }) {
  const p = JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', campaign)!.plan), n = (q: string) => s.get(q, campaign)?.n as number
  const record = { format: p.brief.format, mode: p.brief.mode, method: p.brief.method ?? null, skills: (p.skills as Row[]).map((k) => k.id), lowest: gate.lowest, passed: gate.publish, problems: gate.problems.slice(0, 10), corrections: n("select count(*) n from production_jobs where type='correct' and campaign_id=?"), generated: n("select count(*) n from asset_versions where kind='image' and provider<>'owner' and campaign_id=?") }
  s.insert('learning_registry', { id: id('lrn'), campaign_id: campaign, version: (s.get('select max(version) v from learning_registry where campaign_id=?', campaign)?.v ?? 0) + 1, record, created_at: now() })
  for (const k of record.skills) s.run('update skill_execution_logs set accepted=?,attempts=? where campaign_id=? and skill_id=?', gate.publish, 1 + record.corrections, campaign, k)
  // Search ranking uses measured acceptance only, and only from five uses on.
  for (const k of record.skills) { const h = s.get('select count(*) n, avg(accepted)*100 q from skill_execution_logs where skill_id=? and accepted is not null', k)!; if (h.n >= 5) s.run('update skills set quality=? where id=?', h.q, k) }
}
export function insights(s: Store, min = 5) {
  const rows = s.all('select record from learning_registry l where version=(select max(version) from learning_registry m where m.campaign_id=l.campaign_id)').map((r) => JSON.parse(r.record) as Row), by = new Map<string, Row[]>()
  for (const r of rows) by.set(r.format, [...(by.get(r.format) ?? []), r])
  return { samples: rows.length, needed: min, formats: [...by].map(([format, v]) => ({ format, samples: v.length, passRate: v.length >= min ? v.filter((x) => x.passed).length / v.length : null, averageCorrections: v.length >= min ? v.reduce((a, x) => a + x.corrections, 0) / v.length : null })), posts: s.all('select j.platform, p.metric, count(*) samples, avg(p.value) average from performance_metrics p join publication_jobs j on j.id=p.publication_id group by j.platform,p.metric').map((r) => ({ ...r, average: r.samples >= min ? r.average : null })) }
}
export function addMetrics(s: Store, rows: Row[]) {
  let n = 0
  for (const r of rows) { if (!s.get('select id from publication_jobs where id=?', r.publicationId) || !Number.isFinite(+r.value) || !r.metric || !r.source) throw new Error('each metric needs a known publicationId, metric, value and source'); s.insert('performance_metrics', { id: id('met'), publication_id: r.publicationId, metric: String(r.metric), value: +r.value, source: String(r.source), captured_at: now() }); n++ }
  return { added: n }
}
