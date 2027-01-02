// Subscriptions pass through authorize(). Paid services never do: they run only in the gateway, inside the monthly limit in budget.ts.
// LTX needs more: a piece that asks for it, and the owner-set monthly limit in src/ltx.ts. No other paid fallback exists.
import { Store, id, now } from './db.ts'
import { SPEND_AUTHORIZED_USD } from './policy.ts'
export type Provider = { provider: string; plan: string; auth: string; billable: boolean; unattended: boolean; tasks: string[]; allowance: string; note: string; source: string }
// "verified" starts false for every account: documentation says what is possible, only a live check says what is true.
export const PROVIDERS: Provider[] = [
  { provider: 'claude-code', plan: 'Claude Pro', auth: 'claude setup-token (subscription)', billable: false, unattended: true, tasks: ['direct', 'write', 'review', 'code'], allowance: 'Shares the Claude Pro usage limits. No balance is exposed.', note: 'Run without --bare. ANTHROPIC_API_KEY must be unset or usage is billed.', source: 'https://code.claude.com/docs/en/authentication' },
  { provider: 'codex-image', plan: 'ChatGPT Plus', auth: 'codex login (ChatGPT account) on a trusted private worker', billable: false, unattended: true, tasks: ['image', 'image-edit'], allowance: 'Counts toward Codex limits, about 3 to 5 times faster than text turns.', note: 'One auth.json, one job at a time. OPENAI_API_KEY must be unset or usage is billed.', source: 'https://learn.chatgpt.com/docs/image-generation.md' },
  { provider: 'gemini-image', plan: 'Google AI Pro', auth: 'agy sign-in (Google account) on a trusted private worker', billable: false, unattended: true, tasks: ['image', 'image-edit'], allowance: 'Google AI plan limits for Antigravity.', note: 'Backup for ChatGPT. Google\'s own unmodified command line. GEMINI_API_KEY must be unset, and useG1Credits must stay false.', source: 'https://antigravity.google/docs/cli/reference/' },
  { provider: 'openai-api', plan: 'none', auth: 'API key', billable: true, unattended: true, tasks: ['image', 'image-edit'], allowance: 'none', note: 'Prepared and switched off. ChatGPT Plus does not include API credit.', source: 'https://learn.chatgpt.com/docs/image-generation.md' },
  { provider: 'gemini-api', plan: 'Paid per picture', auth: 'AI Studio key, on the gateway only', billable: true, unattended: true, tasks: ['image', 'image-edit'], allowance: 'Inside the monthly limit', note: 'Steps in when ChatGPT reaches its limit. About $0.10 a picture.', source: 'https://ai.google.dev/pricing' },
  { provider: 'ltx-video', plan: 'Paid per second', auth: 'LTX console key, on the gateway only', billable: true, unattended: true, tasks: ['video'], allowance: 'Inside the monthly limit and the owner-set LTX limit (LTX_MONTHLY_USD)', note: 'Real motion between two approved pictures. Runs only for a piece that asks for LTX, and only through src/ltx.ts. $0.78 for 6 seconds.', source: 'https://docs.ltx.io/pricing' },
  { provider: 'relaymodels', plan: 'Paid per use', auth: 'API key, on the gateway only', billable: true, unattended: true, tasks: ['text'], allowance: 'Inside the monthly limit', note: 'Small text jobs while Claude rests.', source: 'https://api.relaymodels.com' },
  { provider: 'neokens', plan: 'Paid per use', auth: 'API key, on the gateway only', billable: true, unattended: true, tasks: ['text'], allowance: 'Inside the monthly limit', note: 'Small text jobs while Claude rests.', source: 'owner' },
  { provider: 'human-gemini', plan: 'Google AI Pro', auth: 'Owner uses the Gemini app', billable: false, unattended: false, tasks: ['image', 'image-edit'], allowance: 'Gemini app limits', note: 'Human-assisted: the system writes the prompt and waits for an upload.', source: 'https://ai.google.dev/pricing' },
  { provider: 'human-chatgpt', plan: 'ChatGPT Plus', auth: 'Owner uses ChatGPT', billable: false, unattended: false, tasks: ['image', 'image-edit'], allowance: 'ChatGPT image limits', note: 'Human-assisted fallback when the Codex sign-in is unavailable.', source: 'https://help.openai.com/en/articles/11369540' },
  { provider: 'renderer', plan: 'own hardware', auth: 'local', billable: false, unattended: true, tasks: ['render', 'composite', 'type', 'encode'], allowance: 'CPU time', note: 'Remotion, Chrome, Sharp, FFmpeg.', source: 'local' },
]
export function seedProviders(s: Store) {
  for (const p of PROVIDERS) {
    if (s.get('select id from subscription_entitlements where provider=?', p.provider)) continue
    const local = p.provider === 'renderer'
    s.insert('subscription_entitlements', { id: id('ent'), provider: p.provider, plan: p.plan, verified: local, billable: p.billable, allowance: p.allowance, suspended: p.billable, suspend_reason: p.billable ? 'No spending is authorized' : null, checked_at: local ? now() : null })
    s.insert('provider_connections', { id: id('con'), provider: p.provider, auth: p.auth, status: local ? 'CONNECTED' : p.billable ? 'BLOCKED' : 'IMPLEMENTED', last_verified: local ? now() : null, evidence: p.source })
    for (const t of p.tasks) s.insert('provider_capabilities', { id: id('cap'), provider: p.provider, task: t, supported: true, unattended: p.unattended, evidence: p.source })
  }
}
export class SpendBlocked extends Error {}
export class AllowanceExhausted extends Error {}
export function authorize(s: Store, provider: string, operation: string, campaign: string | null, estUsd = 0, env: Record<string, string | undefined> = process.env) {
  const e = s.get('select * from subscription_entitlements where provider=?', provider)
  const deny = (why: string): never => {
    s.insert('spending_ledger', { id: id('led'), campaign_id: campaign, provider, operation, quantity: 0, unit: 'call', measured: true, cost_usd: 0, decision: 'denied: ' + why, created_at: now() })
    throw new SpendBlocked(`${provider} ${operation}: ${why}`)
  }
  if (!e) return deny('unknown provider')
  if (e.billable && SPEND_AUTHORIZED_USD <= 0) return deny('billable and spending authorization is $0')
  if (estUsd > SPEND_AUTHORIZED_USD) return deny(`estimated $${estUsd} exceeds $${SPEND_AUTHORIZED_USD}`)
  if (e.suspended) { if (/allowance/i.test(e.suspend_reason ?? '')) throw new AllowanceExhausted(e.suspend_reason); return deny('suspended: ' + e.suspend_reason) }
  if (!e.verified) return deny('entitlement has not been verified on the real account')
  // A stray key would silently turn subscription use into paid API use.
  if (provider === 'claude-code' && env.ANTHROPIC_API_KEY) return deny('ANTHROPIC_API_KEY is set')
  if (provider === 'codex-image' && (env.OPENAI_API_KEY || env.CODEX_API_KEY)) return deny('an OpenAI API key is set')
  if (provider === 'gemini-image' && (env.GEMINI_API_KEY || env.GOOGLE_API_KEY)) return deny('a Google API key is set')
  return true
}
export const suspend = (s: Store, provider: string, reason: string) => { s.run('update subscription_entitlements set suspended=1,suspend_reason=? where provider=?', reason, provider); s.event('provider_suspended', { provider, reason }) }
export const resume = (s: Store, provider: string) => {
  if (s.get('select billable from subscription_entitlements where provider=?', provider)?.billable) throw new SpendBlocked('A billable provider cannot be resumed without spending authorization')
  s.run('update subscription_entitlements set suspended=0,suspend_reason=null where provider=?', provider)
}
export const verify = (s: Store, provider: string, evidence: string) => { s.run('update subscription_entitlements set verified=1,checked_at=? where provider=?', now(), provider); s.run("update provider_connections set status='CONNECTED',last_verified=?,evidence=? where provider=?", now(), evidence, provider) }
export const record = (s: Store, campaign: string | null, provider: string, operation: string, quantity: number, unit: string, measured: boolean) =>
  s.insert('spending_ledger', { id: id('led'), campaign_id: campaign, provider, operation, quantity, unit, measured, cost_usd: 0, decision: 'allowed', created_at: now() })
// With equal results ChatGPT goes first and Gemini steps in when its allowance is used up.
const rank = (p: string) => PROVIDERS.findIndex((x) => x.provider === p)
// Pictures can be made, now or as soon as an allowance resets.
export const pictureProvider = (s: Store) => { const all = s.all("select e.suspended,e.suspend_reason from subscription_entitlements e join provider_capabilities c on c.provider=e.provider where c.task='image' and e.billable=0 and e.verified=1"); return all.some((x) => !x.suspended) ? 'ready' as const : all.some((x) => /allowance/i.test(x.suspend_reason ?? '')) ? 'later' as const : null }
// One suitable provider, never a broadcast. Acceptance history decides only once there is enough of it.
export function route(s: Store, task: string, opt: { unattended?: boolean } = {}) {
  const c = s.all("select c.*, e.verified, e.suspended, e.billable from provider_capabilities c join subscription_entitlements e on e.provider=c.provider where c.task=? and c.supported=1 and e.billable=0 and e.suspended=0 and e.verified=1", task)
    .filter((r) => !opt.unattended || r.unattended)
    .map((r) => { const h = s.get("select count(*) n, sum(quality_status='passed') ok from asset_versions where provider=?", r.provider)!; return { provider: r.provider as string, unattended: !!r.unattended, samples: h.n as number, acceptance: h.n >= 5 ? h.ok / h.n : null } })
    .sort((a, b) => Number(b.unattended) - Number(a.unattended) || (b.acceptance ?? 0.5) - (a.acceptance ?? 0.5) || rank(a.provider) - rank(b.provider))
  if (c[0]) return { ...c[0], reason: c[0].acceptance === null ? 'Capability and entitlement match; too little history to compare acceptance.' : `Best measured acceptance: ${(c[0].acceptance * 100).toFixed(0)}% of ${c[0].samples}.` }
  return null
}
