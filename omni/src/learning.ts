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
const METRICS = ['views', 'reach', 'likes', 'comments', 'saves', 'shares', 'watch_seconds', 'clicks', 'follows', 'leads', 'sales']
export function addMetrics(s: Store, rows: Row[]) {
  for (const r of rows) if (!s.get("select id from publication_jobs where id=? and status in ('PUBLISHED','SCHEDULED')", r.publicationId) || r.value === '' || r.value == null || !Number.isFinite(+r.value) || +r.value < 0 || !METRICS.includes(r.metric) || !r.source) throw new Error('Each result needs a post that was sent, a known measure, a number of zero or more, and where it was read')
  return s.tx(() => { for (const r of rows) s.insert('performance_metrics', { id: id('met'), publication_id: r.publicationId, metric: r.metric, value: +r.value, source: String(r.source).slice(0, 80), captured_at: now() }); return { added: rows.length } })
}
// Account totals from GoHighLevel. They belong to the whole account, so they are never credited to a single post.
export type AccountStats = { from: string; to: string; readAt: string; source: string; totals: Record<string, number>; platforms: Record<string, Record<string, number>>; days: number[]; grouping: string }
export function saveAccountStats(s: Store, r: Row, from: string, to: string): AccountStats {
  const n = (v: any) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : undefined), d = r.results ?? r, b = d.breakdowns ?? {}, platforms: AccountStats['platforms'] = {}, totals: Record<string, number> = {}
  const put = (o: Record<string, number>, k: string, v: any) => { const x = n(v); if (x !== undefined) o[k] = x }
  for (const k of ['posts', 'impressions', 'likes', 'comments', 'followers']) put(totals, k, d.totals?.[k])
  put(totals, 'reach', b.reach?.total)
  for (const k of ['posts', 'impressions', 'reach']) for (const [p, v] of Object.entries((b[k]?.platforms ?? {}) as Row)) put(platforms[p] ??= {}, k, v?.value)
  for (const [p, v] of Object.entries((b.engagement ?? {}) as Row)) for (const k of ['likes', 'comments', 'shares']) put(platforms[p] ??= {}, k, v?.[k])
  const sh = Object.values(platforms).map((p) => p.shares).filter((x) => x !== undefined); if (sh.length) totals.shares = sh.reduce((x, y) => x + y, 0)
  const v: AccountStats = { from, to, readAt: now(), source: 'GoHighLevel', totals, platforms, days: Array.isArray(d.postPerformance?.impressions) ? d.postPerformance.impressions.map(Number) : [], grouping: d.grouping ?? 'daily' }
  if (!Object.keys(v.totals).length) throw new Error('GoHighLevel sent no totals for these days')
  for (const k of ['results', 'results:' + to]) s.run('insert into studio_settings(id,value,updated_at) values(?,?,?) on conflict(id) do update set value=excluded.value,updated_at=excluded.updated_at', k, v, now())
  return v
}
const mid = (a: number[]) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : 0 }
// How strongly people reacted, per person who saw it. A save or a share says more than a like.
const WEIGHT: Record<string, number> = { likes: 1, comments: 2, saves: 3, shares: 3 }
// What each posted piece was made of, next to how it did. A post is compared only with posts on the same platform.
export function genomes(s: Store) {
  const rows = s.all("select j.id,j.platform,j.publish_at,j.campaign_id,c.name from publication_jobs j join campaigns c on c.id=j.campaign_id where j.status='PUBLISHED'").flatMap((j) => {
    const m = Object.fromEntries(s.all('select metric,value from performance_metrics where publication_id=? order by captured_at, rowid', j.id).map((x) => [x.metric, x.value as number])), seen = m.reach ?? m.views; if (!seen) return []
    const p = JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', j.campaign_id)!.plan), series = s.get('select raw from content_calendar where campaign_id=?', j.campaign_id), h = new Date(+new Date(j.publish_at) - 5 * 3600_000)
    const reaction = Object.entries(WEIGHT).reduce((n, [k, w]) => n + (m[k] ?? 0) * w, 0) / seen
    return [{ post: j.id as string, campaign: j.campaign_id as string, title: j.name as string, platform: j.platform as string, seen, reaction, metrics: m, dna: { look: p.brief.look, cover: p.brief.cover, style: p.brief.style, format: p.brief.format, length: p.creative?.scenes?.length ? (p.creative.scenes.at(-1).end <= 20 ? 'up to 20 s' : p.creative.scenes.at(-1).end <= 35 ? '21 to 35 s' : 'over 35 s') : undefined, series: series ? JSON.parse(series.raw).Series : undefined, hour: `${String(h.getUTCHours()).padStart(2, '0')}:00`, day: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][h.getUTCDay()] } as Record<string, string | undefined> }]
  })
  const base = new Map<string, { seen: number; reaction: number }>(); for (const p of new Set(rows.map((r) => r.platform))) { const v = rows.filter((r) => r.platform === p); base.set(p, { seen: mid(v.map((r) => r.seen)), reaction: mid(v.map((r) => r.reaction)) }) }
  // 1 is a normal post for that platform. Half counts how many people saw it, half how they reacted.
  return rows.map((r) => { const b = base.get(r.platform)!; return { ...r, index: +((Math.min(4, b.seen ? r.seen / b.seen : 1) + Math.min(4, b.reaction ? r.reaction / b.reaction : 1)) / 2).toFixed(3) } })
}
export const ENOUGH = { posts: 8, each: 3 }
// A pattern counts only when there are enough posts in all, enough with the trait and enough without it.
export function patterns(s: Store, g = genomes(s)) {
  if (g.length < ENOUGH.posts) return []
  const out: { trait: string; value: string; posts: number; gain: number }[] = []
  for (const trait of ['look', 'cover', 'style', 'format', 'length', 'series', 'hour', 'day']) for (const value of new Set(g.map((x) => x.dna[trait]).filter((v): v is string => !!v))) {
    const a = g.filter((x) => x.dna[trait] === value), b = g.filter((x) => x.dna[trait] && x.dna[trait] !== value); if (a.length < ENOUGH.each || b.length < ENOUGH.each) continue
    out.push({ trait, value, posts: a.length, gain: +(mid(a.map((x) => x.index)) / (mid(b.map((x) => x.index)) || 1) - 1).toFixed(2) })
  }
  return out.sort((x, y) => y.gain - x.gain)
}
// Nudges a choice. It is capped, so one lucky post never decides everything and new ideas still get their turn.
export const gains = (s: Store, trait: string): Record<string, number> => Object.fromEntries(patterns(s).filter((p) => p.trait === trait).map((p) => [p.value, Math.max(-0.5, Math.min(0.5, p.gain))]))
export const learned = (s: Store) => patterns(s).filter((p) => Math.abs(p.gain) >= 0.15).map((p) => `${p.trait} ${p.value}: ${p.gain > 0 ? '+' : ''}${Math.round(p.gain * 100)}% against the other posts, from ${p.posts} posts`).slice(0, 8)
// Results are due once a post has been out for two days.
export function growth(s: Store, t = Date.now()) {
  const g = genomes(s), have = new Set(g.map((x) => x.post)), get = (k: string) => { const r = s.get('select value from studio_settings where id=?', k); return r ? JSON.parse(r.value) as AccountStats : null }
  return { needed: ENOUGH, measured: g.length, posts: g.sort((a, b) => b.index - a.index), patterns: patterns(s, g), account: get('results'), history: s.all("select value from studio_settings where id like 'results:%' order by id desc limit 60").map((r) => JSON.parse(r.value) as AccountStats), due: s.all("select j.id,j.platform,j.publish_at,j.campaign_id campaign,c.name title from publication_jobs j join campaigns c on c.id=j.campaign_id where j.status='PUBLISHED' and j.publish_at<? order by j.publish_at desc limit 100", new Date(t - 2 * 864e5).toISOString()).filter((x) => !have.has(x.id)) }
}
