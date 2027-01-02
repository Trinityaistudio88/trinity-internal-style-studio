// Durable jobs: unique idempotency keys, leases that survive a crash, bounded retries, dead letters.
import { Store, id, now, sha, stable, type Row } from './db.ts'
import { RETRY } from './policy.ts'
import { AllowanceExhausted, SpendBlocked, resume } from './governance.ts'
export type Handler = (input: any, ctx: { job: Row; store: Store; heartbeat: () => void }) => Promise<unknown>
export class NeedsHuman extends Error {}
// The work was judged and refused every time. Trying again by itself would only spend the allowance.
export class QualityStop extends Error {}
export function enqueue(s: Store, type: string, input: Row, opt: { campaign?: string | null; after?: string[]; key?: string; maxAttempts?: number } = {}) {
  const key = opt.key ?? sha(type + stable(input) + (opt.campaign ?? ''))
  return s.tx(() => {
    const dup = s.get('select * from production_jobs where idempotency_key=?', key)
    if (dup) return { id: dup.id as string, duplicate: true, status: dup.status as string }
    const j = id('job')
    s.insert('production_jobs', { id: j, campaign_id: opt.campaign ?? null, type, input, status: 'queued', attempts: 0, max_attempts: opt.maxAttempts ?? RETRY.jobAttempts, idempotency_key: key, run_after: 0, created_at: now(), updated_at: now() })
    for (const d of opt.after ?? []) s.insert('job_dependencies', { id: id('dep'), job_id: j, depends_on: d })
    return { id: j, duplicate: false, status: 'queued' }
  })
}
export function claim(s: Store, types: string[], leaseMs = 120_000, t = Date.now()): Row | null {
  // Later steps go first, so a month of work is finished one piece at a time in date order. A single piece asked for by hand goes before the calendar.
  return s.tx(() => {
    // A worker that died leaves an expired lease. Give the job back, or dead-letter it if it has used every attempt.
    s.run("update production_jobs set status=case when attempts>=max_attempts then 'dead' else 'queued' end, error=coalesce(error,'worker lost') where status='running' and lease_until<?", t)
    const j = s.get(`select * from production_jobs j where status='queued' and run_after<=? and type in (${types.map(() => '?').join(',')})
      and not exists (select 1 from job_dependencies d join production_jobs p on p.id=d.depends_on where d.job_id=j.id and p.status<>'done')
      order by case type when 'produce' then case when json_extract(input,'$.calendar') is null then 2 else 3 end when 'direct' then 1 when 'siteplan' then 1 else 0 end, created_at, rowid limit 1`, t, ...types)
    if (!j) return null
    s.run("update production_jobs set status='running',attempts=attempts+1,lease_until=?,updated_at=? where id=?", t + leaseMs, now(), j.id)
    return { ...j, attempts: j.attempts + 1, status: 'running' }
  })
}
export async function runOne(s: Store, handlers: Record<string, Handler>, leaseMs = 120_000): Promise<Row | null> {
  const j = claim(s, Object.keys(handlers), leaseMs)
  if (!j) return null
  const set = (status: string, more: Row = {}) => s.run('update production_jobs set status=?,output=coalesce(?,output),error=?,run_after=?,lease_until=null,updated_at=? where id=? and attempts=?', status, more.output, more.error ?? null, more.run_after ?? 0, now(), j.id, j.attempts)
  const beat = () => { s.run("update production_jobs set lease_until=? where id=? and status='running'", Date.now() + leaseMs, j.id) }
  const timer = setInterval(beat, leaseMs / 3)
  try {
    const output = await handlers[j.type](JSON.parse(j.input), { job: j, store: s, heartbeat: beat })
    set('done', { output: output ?? {} })
  } catch (e: any) {
    const error = String(e?.message ?? e).slice(0, 2000)
    if (e instanceof SpendBlocked || e instanceof QualityStop) set('blocked', { error })
    else if (e instanceof AllowanceExhausted) set('paused', { error })
    else if (e instanceof NeedsHuman) set('waiting_owner', { error })
    else if (j.attempts >= j.max_attempts) { set('dead', { error }); s.event('dead_letter', { job: j.id, type: j.type, error }) }
    else set('queued', { error, run_after: Date.now() + 2 ** j.attempts * 5000 })
  } finally { clearInterval(timer) }
  return s.get('select * from production_jobs where id=?', j.id)!
}
export const requeue = (s: Store, jobId: string) => s.run("update production_jobs set status='queued',attempts=0,run_after=0,error=null where id=? and status in ('dead','paused','blocked','waiting_owner')", jobId)
// A plan limit resets by itself. Look again after an hour at the earliest and carry on with what was kept. Nothing paid is ever switched on.
export function wake(s: Store, t = Date.now(), waitMs = 3_600_000) {
  let n = 0
  for (const p of s.all("select provider from subscription_entitlements where suspended=1 and billable=0 and suspend_reason like 'allowance%'")) {
    const last = s.get("select created_at from system_events where kind='provider_suspended' and json_extract(detail,'$.provider')=? order by created_at desc, rowid desc", p.provider)
    if (last && t - +new Date(last.created_at) < waitMs) continue
    resume(s, p.provider); n++
  }
  return n ? s.run("update production_jobs set status='queued',attempts=0,run_after=0,error=null where status='paused'") : 0
}
