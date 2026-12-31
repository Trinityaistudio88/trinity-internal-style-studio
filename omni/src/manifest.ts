import { Store, type Row } from './db.ts'
import { DEFAULT_MODE, GATES, MODES, POLICY_VERSION, RETRY, TIMEZONE, CANON } from './policy.ts'
import { connected, rules, spent } from './budget.ts'
import { PROVIDERS } from './governance.ts'
export function manifest(s: Store, tools: string[] = []) {
  const con = new Map(s.all('select * from provider_connections').map((r) => [r.provider, r])), ent = new Map(s.all('select * from subscription_entitlements').map((r) => [r.provider, r]))
  return {
    schema: 'trinity.integration-manifest/1', policyVersion: POLICY_VERSION, generatedAt: new Date().toISOString(),
    providers: PROVIDERS.map((p) => ({ id: p.provider, plan: p.plan, authMethod: p.auth, tasks: p.tasks, unattended: p.unattended, billable: p.billable, status: (connected(s) as Row)[p.provider] ? 'CONNECTED' : con.get(p.provider)?.status, entitlementVerified: !!ent.get(p.provider)?.verified, suspended: !!ent.get(p.provider)?.suspended, restriction: p.note, allowance: p.allowance, lastVerified: con.get(p.provider)?.last_verified ?? null, source: p.source })),
    tools, productionModes: MODES, defaultMode: DEFAULT_MODE, videoMethods: { A: 'Programmatic motion', B: 'Animated images', C: 'Live shots from pictures (LTX, inside the monthly limit)', D: 'Hybrid of A and B' },
    skills: { total: s.get('select count(*) n from skills')!.n, byState: Object.fromEntries(s.all('select state,count(*) n from skills group by state').map((r) => [r.state, r.n])) },
    jobs: Object.fromEntries(s.all('select status,count(*) n from production_jobs group by status').map((r) => [r.status, r.n])),
    storage: { kind: 'content-addressed files', approvedAssets: s.get("select count(*) n from asset_versions where approval_status='approved'")!.n },
    approval: { publishing: 'Exact batch approval by the owner', gates: GATES, retry: RETRY }, canon: CANON, finance: { authorizedUsd: rules(s).limit, thisMonthUsd: spent(s), spentUsd: s.get('select coalesce(sum(cost_usd),0) n from spending_ledger')!.n, paidFallback: false }, timezone: TIMEZONE,
    blockers: PROVIDERS.filter((p) => p.billable ? !(connected(s) as Row)[p.provider] : !ent.get(p.provider)?.verified).map((p) => ({ provider: p.provider, reason: p.billable ? p.note : 'Waiting for sign-in on the real account' })),
    evidence: s.all('select kind,detail,created_at from system_events order by created_at desc limit 20').map((e) => ({ kind: e.kind, at: e.created_at })),
  }
}
// Every figure here is counted from records. Anything without data is null and shows as "no data yet".
export function efficiency(s: Store, f: { campaign?: string; provider?: string } = {}): Row {
  const w = `${f.campaign ? ' and campaign_id=:c' : ''}${f.provider ? ' and provider=:p' : ''}`.replace(':c', `'${(f.campaign ?? '').replace(/'/g, "''")}'`).replace(':p', `'${(f.provider ?? '').replace(/'/g, "''")}'`)
  const one = (q: string) => s.get(q)?.n as number, gen = one(`select count(*) n from asset_versions where provider<>'renderer' and provider<>'owner'${w}`), ok = one(`select count(*) n from asset_versions where approval_status='approved'${w}`), all = one(`select count(*) n from asset_versions where 1=1${w}`)
  const cor = one('select count(*) n from correction_requests'), reused = one("select count(*) n from system_events where kind='duplicate_prevented'"), reviewed = one(`select count(*) n from asset_versions where quality_status in ('passed','failed')${w}`), first = one(`select count(*) n from asset_versions where quality_status='passed' and version=1${w}`)
  return {
    firstPassRate: reviewed ? first / reviewed : null, generationsPerApproved: ok ? gen / ok : null, correctionsPerAsset: all ? cor / all : null, reuseRate: reused + gen ? reused / (reused + gen) : null, duplicatesPrevented: reused,
    failedJobs: one("select count(*) n from production_jobs where status='dead'"), spendDenied: one("select count(*) n from spending_ledger where decision like 'denied%'"), costUsd: one('select coalesce(sum(cost_usd),0) n from spending_ledger'),
    usage: s.all(`select provider,unit,sum(quantity) total,min(measured) measured from spending_ledger where decision='allowed'${w} group by provider,unit`), lowestReview: s.get("select min(score) n from quality_reviews where stage='creative'")?.n ?? null,
  }
}
