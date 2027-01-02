// One table definition, two dialects: SQLite for the worker host, Postgres for Supabase.
import { writeFileSync, mkdirSync } from 'node:fs'
type Col = string // "name type [mods]"
const T: Record<string, { cols: Col[]; unique?: string[]; index?: string[] }> = {
  skill_categories: { cols: ['id text pk', 'name text!', 'parent_id text >skill_categories'] },
  skills: { cols: ['id text pk', 'name text!', 'description text!', 'category_id text >skill_categories', 'formats json', 'kind text!', 'state text!', 'current_version int!', 'enabled bool!', 'quality real'], index: ['state'] },
  skill_documents: { cols: ['id text pk', 'path text!', 'checksum text!', 'title text!', 'bytes int!', 'body text!', 'indexed_at text!', 'active bool!'], unique: ['path,checksum'] },
  skill_versions: { cols: ['id text pk', 'skill_id text! >skills', 'version int!', 'definition json!', 'document_id text >skill_documents', 'locator text', 'checksum text!', 'approval text!', 'created_at text!'], unique: ['skill_id,version'] },
  skill_dependencies: { cols: ['id text pk', 'skill_id text! >skills', 'requires text!', 'kind text!'], unique: ['skill_id,requires'] },
  skill_examples: { cols: ['id text pk', 'skill_id text! >skills', 'input text!', 'output text'] },
  skill_execution_logs: { cols: ['id text pk', 'skill_id text! >skills', 'campaign_id text', 'reason text', 'accepted bool', 'attempts int', 'created_at text!'], index: ['skill_id'] },
  style_templates: { cols: ['id text pk', 'name text!', 'definition json', 'source text!', 'version int!', 'locked bool!'] },
  style_references: { cols: ['id text pk', 'template_id text >style_templates', 'title text!', 'restrictions text'] },
  brand_profiles: { cols: ['id text pk', 'name text!', 'definition json!', 'version int!', 'approval text!'] },
  creative_briefs: { cols: ['id text pk', 'instruction text!', 'inferred json!', 'created_at text!'] },
  campaigns: { cols: ['id text pk', 'name text!', 'brief_id text >creative_briefs', 'mode text!', 'status text!', 'publish_at text', 'created_at text!'], index: ['status'] },
  production_plans: { cols: ['id text pk', 'campaign_id text! >campaigns', 'version int!', 'plan json!', 'preflight json', 'created_at text!'], unique: ['campaign_id,version'] },
  production_jobs: { cols: ['id text pk', 'campaign_id text >campaigns', 'type text!', 'input json!', 'output json', 'status text!', 'attempts int!', 'max_attempts int!', 'idempotency_key text!', 'lease_until int', 'run_after int!', 'error text', 'created_at text!', 'updated_at text!'], unique: ['idempotency_key'], index: ['status,run_after'] },
  job_dependencies: { cols: ['id text pk', 'job_id text! >production_jobs', 'depends_on text! >production_jobs'], unique: ['job_id,depends_on'] },
  asset_versions: { cols: ['id text pk', 'asset_key text!', 'version int!', 'campaign_id text >campaigns', 'kind text!', 'prompt text', 'prompt_version int', 'provider text!', 'reference_ids json', 'style text', 'params json', 'width int', 'height int', 'quality_status text!', 'approval_status text!', 'usage_rights text!', 'checksum text!', 'location text!', 'usage_count int!', 'tags text', 'invalidated bool!', 'created_at text!'], unique: ['asset_key,version'], index: ['checksum'] },
  generated_images: { cols: ['id text pk', 'asset_id text! >asset_versions', 'provider text!', 'attempt int!', 'deficiency text'] },
  generated_videos: { cols: ['id text pk', 'asset_id text! >asset_versions', 'method text!', 'seconds real'] },
  carousel_projects: { cols: ['id text pk', 'campaign_id text! >campaigns', 'slide_count int!', 'caption text', 'manifest json'] },
  carousel_slides: { cols: ['id text pk', 'project_id text! >carousel_projects', 'position int!', 'content json!', 'asset_id text >asset_versions'], unique: ['project_id,position'] },
  static_posts: { cols: ['id text pk', 'campaign_id text! >campaigns', 'content json!', 'asset_id text >asset_versions'] },
  website_projects: { cols: ['id text pk', 'campaign_id text! >campaigns', 'design_system json', 'components json'] },
  website_builds: { cols: ['id text pk', 'project_id text! >website_projects', 'version int!', 'location text!', 'report json'], unique: ['project_id,version'] },
  quality_reviews: { cols: ['id text pk', 'asset_checksum text!', 'unit text!', 'stage text!', 'score real', 'findings json!', 'reviewer text!', 'rubric_version text!', 'created_at text!'], unique: ['asset_checksum,unit,stage,rubric_version'] },
  correction_requests: { cols: ['id text pk', 'asset_id text! >asset_versions', 'deficiency text!', 'method text!', 'attempt int!', 'status text!', 'created_at text!'] },
  owner_approvals: { cols: ['id text pk', 'batch_hash text!', 'asset_checksums json!', 'publications json!', 'decision text!', 'approved_by text!', 'created_at text!'], unique: ['batch_hash'] },
  content_calendar: { cols: ['id text pk', 'source text!', 'publish_at text!', 'topic text!', 'hook text', 'objective text', 'product text', 'audience text', 'platforms json!', 'format text!', 'refs text', 'cta text', 'priority int!', 'status text!', 'campaign_id text >campaigns', 'raw json!'], unique: ['source,publish_at,topic'], index: ['status,publish_at'] },
  platform_destinations: { cols: ['id text pk', 'platform text!', 'account_id text!', 'label text!', 'verified_at text'], unique: ['platform,account_id'] },
  publication_jobs: { cols: ['id text pk', 'campaign_id text! >campaigns', 'platform text!', 'account_id text!', 'content_type text!', 'caption text!', 'title text', 'hashtags json', 'media json!', 'cover text', 'publish_at text!', 'timezone text!', 'batch_hash text', 'status text!', 'provider_post_id text', 'dedupe_key text!', 'error text', 'created_at text!'], unique: ['dedupe_key'], index: ['status'] },
  publication_results: { cols: ['id text pk', 'publication_id text! >publication_jobs', 'status text!', 'permalink text', 'raw json', 'checked_at text!'] },
  provider_connections: { cols: ['id text pk', 'provider text!', 'auth text!', 'status text!', 'last_verified text', 'evidence text'], unique: ['provider'] },
  provider_capabilities: { cols: ['id text pk', 'provider text!', 'task text!', 'supported bool!', 'unattended bool!', 'evidence text'], unique: ['provider,task'] },
  subscription_entitlements: { cols: ['id text pk', 'provider text!', 'plan text!', 'verified bool!', 'billable bool!', 'allowance text', 'suspended bool!', 'suspend_reason text', 'checked_at text'], unique: ['provider'] },
  spending_ledger: { cols: ['id text pk', 'campaign_id text', 'provider text!', 'operation text!', 'quantity real!', 'unit text!', 'measured bool!', 'cost_usd real!', 'decision text!', 'created_at text!'], index: ['campaign_id', 'provider'] },
  performance_metrics: { cols: ['id text pk', 'publication_id text >publication_jobs', 'metric text!', 'value real!', 'source text!', 'captured_at text!'] },
  learning_registry: { cols: ['id text pk', 'campaign_id text >campaigns', 'version int!', 'record json!', 'created_at text!'], unique: ['campaign_id,version'] },
  // Master Prompt 07. New tables only, so a studio that is already running upgrades by itself.
  studio_settings: { cols: ['id text pk', 'value json!', 'updated_at text!'] },
  content_series: { cols: ['id text pk', 'name text!', 'version int!', 'definition json!', 'active bool!'] },
  content_concepts: { cols: ['id text pk', 'series_id text >content_series', 'format text!', 'topic text!', 'definition json!', 'fingerprint json!', 'nearest text', 'similarity real', 'score real', 'status text!', 'calendar_id text >content_calendar', 'created_at text!'], index: ['status', 'series_id'] },
  innovation_items: { cols: ['id text pk', 'title text!', 'source_url text!', 'published_at text', 'found_at text!', 'claims json!', 'treatment text', 'expires_at text!', 'status text!'], unique: ['source_url'], index: ['status'] },
  // Paid requests inside the monthly limit. Only the gateway carries them out.
  paid_calls: { cols: ['id text pk', 'provider text!', 'campaign_id text', 'input json!', 'status text!', 'month text!', 'reserved_usd real!', 'cost_usd real', 'external_id text', 'output json', 'error text', 'created_at text!', 'updated_at text!'], index: ['status', 'month'] },
  // Research: what other accounts posted, and the owner's own new ideas that came out of it.
  research_posts: { cols: ['id text pk', 'source text!', 'permalink text!', 'kind text!', 'caption text', 'posted_at text!', 'likes int', 'comments int', 'views int', 'median real', 'ratio real', 'study json', 'status text!', 'seen_at text!'], unique: ['permalink'], index: ['status'] },
  research_ideas: { cols: ['id text pk', 'series_id text!', 'format text!', 'topic text!', 'hook text!', 'definition json!', 'status text!', 'created_at text!'], index: ['status'] },
  commercial_products: { cols: ['id text pk', 'name text!', 'state text!', 'claims json!', 'never json!', 'url text', 'updated_at text!'] },
  system_events: { cols: ['id text pk', 'kind text!', 'detail json!', 'created_at text!'], index: ['kind,created_at'] },
}
export const TABLES = Object.keys(T)
const TY = {
  sqlite: { text: 'TEXT', int: 'INTEGER', real: 'REAL', bool: 'INTEGER', json: 'TEXT' },
  pg: { text: 'text', int: 'bigint', real: 'double precision', bool: 'boolean', json: 'jsonb' },
} as Record<string, Record<string, string>>
export const COLUMNS: Record<string, Record<string, string>> = Object.fromEntries(TABLES.map((n) => [n, Object.fromEntries(T[n].cols.map((c) => c.match(/^(\w+) (\w+)/)!.slice(1, 3)))]))
// Parents before children, so foreign keys always resolve.
export const ORDER: string[] = (() => { const o: string[] = [], seen = new Set<string>(), visit = (n: string) => { if (seen.has(n)) return; seen.add(n); for (const c of T[n].cols) { const r = c.match(/>(\w+)/); if (r && r[1] !== n) visit(r[1]) } o.push(n) }; TABLES.forEach(visit); return o })()
// Ids repeat between installs (skills, series, settings), so in Supabase an id belongs to its owner: every key and every link includes owner_id.
const BRAIN = ['studio_settings', 'content_series', 'content_concepts', 'innovation_items', 'commercial_products']
const column = (n: string, c: string) => { const m = c.match(/^(\w+) (\w+)(!)?( pk)?(?: >(\w+))?$/); if (!m) throw new Error(`bad column ${n}.${c}`); return { name: m[1], type: m[2], required: !!m[3], key: !!m[4], to: m[5] as string | undefined } }
const links = (n: string) => T[n].cols.map((c) => column(n, c)).filter((c) => c.to)
const link = (n: string, c: { name: string; to?: string }) => `constraint ${n}_${c.name}_fkey foreign key (owner_id, ${c.name}) references trinity_omni.${c.to} (owner_id, id)`
function table(d: 'sqlite' | 'pg', n: string): string[] {
  const pg = d === 'pg', p = pg ? 'trinity_omni.' : '', t = T[n], out: string[] = []
  const cols = t.cols.map((x) => { const c = column(n, x); return `  ${c.name} ${TY[d][c.type]}${c.key ? (pg ? ' not null' : ' primary key') : ''}${c.required ? ' not null' : ''}${c.to && !pg ? ` references ${c.to}(id)` : ''}` })
  if (pg) cols.push('  owner_id uuid not null default auth.uid()', `  constraint ${n}_pkey primary key (owner_id, id)`, ...links(n).map((c) => '  ' + link(n, c)))
  for (const u of t.unique ?? []) cols.push(`  unique (${pg ? 'owner_id,' : ''}${u})`)
  out.push(`create table if not exists ${p}${n} (\n${cols.join(',\n')}\n);`)
  for (const i of t.index ?? []) out.push(`create index if not exists ${n}_${i.replace(/,/g, '_')}_idx on ${p}${n} (${i});`)
  if (pg) out.push(`alter table ${p}${n} enable row level security;`, `drop policy if exists ${n}_owner on ${p}${n};`, `create policy ${n}_owner on ${p}${n} for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));`)
  return out
}
const GRANT = 'grant usage on schema trinity_omni to authenticated, service_role;\ngrant select, insert, update, delete on all tables in schema trinity_omni to authenticated, service_role;'
export function ddl(d: 'sqlite' | 'pg', names = ORDER): string {
  return [...(d === 'pg' ? ['create schema if not exists trinity_omni;'] : []), ...names.flatMap((n) => table(d, n)), ...(d === 'pg' ? [GRANT] : [])].join('\n') + '\n'
}
// Databases made before owner_id was part of the key. Does nothing where the key is already right.
function ownerKeys(): string {
  const drop = ORDER.flatMap((n) => links(n).map((c) => `  alter table trinity_omni.${n} drop constraint if exists ${n}_${c.name}_fkey;`))
  const key = ORDER.map((n) => `  alter table trinity_omni.${n} drop constraint if exists ${n}_pkey, add constraint ${n}_pkey primary key (owner_id, id);`)
  const add = ORDER.flatMap((n) => links(n).map((c) => `  alter table trinity_omni.${n} add ${link(n, c)};`))
  return `do $$\nbegin\n  if not exists (\n    select 1 from pg_constraint c join pg_namespace s on s.oid = c.connamespace\n    where s.nspname = 'trinity_omni' and c.contype = 'p' and array_length(c.conkey, 1) = 1\n  ) then\n    return;\n  end if;\n${[...drop, ...key, ...add].join('\n')}\nend $$;\n`
}
const HEAD = '-- Generated by src/schema.ts with npm run schema:build. Safe to run again. Touches only the trinity_omni schema.\n'
export const migrations = (): Record<string, string> => ({
  '0001_trinity_omni.sql': HEAD + '-- Review before running on a new project. Server writes with the service role must set owner_id.\n' + ddl('pg', ORDER.filter((n) => !BRAIN.includes(n))),
  '0002_brain.sql': HEAD + '-- Five tables for the series, ideas, radar, products and autopilot settings.\n' + ddl('pg', ORDER.filter((n) => BRAIN.includes(n))),
  '0003_owner_keys.sql': HEAD + '-- Makes every id belong to its owner, so one studio can never overwrite the rows of another. Existing rows are kept.\n' + ownerKeys(),
})
if (import.meta.main) {
  mkdirSync('deploy/supabase', { recursive: true })
  for (const [f, t] of Object.entries(migrations())) writeFileSync('deploy/supabase/' + f, t)
}
