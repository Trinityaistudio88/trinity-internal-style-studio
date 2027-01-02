import { readFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'
import { Store, id, now, sha, type Row } from './db.ts'
import { tokens } from './skills.ts'
import { RETRY } from './policy.ts'
export type AssetIn = { key: string; campaign?: string | null; kind: string; provider: string; file: string; width?: number; height?: number; prompt?: string; promptVersion?: number; style?: string; params?: Row; references?: string[]; rights: string; tags?: string }
export function register(s: Store, a: AssetIn, mediaDir: string): Row {
  const buf = readFileSync(a.file), sum = sha(buf), dest = join(mediaDir, sum.slice(0, 2), sum + extname(a.file))
  mkdirSync(join(mediaDir, sum.slice(0, 2)), { recursive: true })
  if (!existsSync(dest)) copyFileSync(a.file, dest)
  if (sha(readFileSync(dest)) !== sum) throw new Error('stored file does not match its checksum')
  const last = s.get('select * from asset_versions where asset_key=? order by version desc', a.key)
  if (last?.checksum === sum) { if (last.invalidated) s.run('update asset_versions set invalidated=0 where id=?', last.id); return last }
  const v = (s.get('select max(version) v from asset_versions where asset_key=?', a.key)?.v ?? 0) + 1
  return s.insert('asset_versions', { id: id('ast'), asset_key: a.key, version: v, campaign_id: a.campaign ?? null, kind: a.kind, prompt: a.prompt, prompt_version: a.promptVersion, provider: a.provider, reference_ids: a.references ?? [], style: a.style, params: a.params ?? {}, width: a.width, height: a.height, quality_status: 'unreviewed', approval_status: 'pending', usage_rights: a.rights, checksum: sum, location: dest, usage_count: 0, tags: a.tags ?? '', invalidated: false, created_at: now() })
}
// Reuse needs an approved, still-valid asset of the right kind and shape that covers the request. Otherwise generate.
export function findReusable(s: Store, need: { kind: string; description: string; width?: number; height?: number; style?: string }): Row | null {
  const want = new Set(tokens(need.description))
  const best = s.all("select * from asset_versions where kind=? and approval_status='approved' and quality_status='passed' and invalidated=0", need.kind)
    .filter((a) => (!need.width || !need.height || !a.width || Math.abs(a.width / a.height - need.width / need.height) < 0.02) && (!need.style || a.style === need.style))
    .map((a) => { const have = new Set(tokens(`${a.prompt ?? ''} ${a.tags ?? ''}`)); return { a, cover: [...want].filter((t) => have.has(t)).length / (want.size || 1) } })
    .sort((x, y) => y.cover - x.cover)[0]
  if (!best || best.cover < 0.7) return null
  s.run('update asset_versions set usage_count=usage_count+1 where id=?', best.a.id)
  s.event('duplicate_prevented', { asset: best.a.id, coverage: +best.cover.toFixed(2) })
  return best.a
}
// Changing a master reference invalidates what was built from it.
export function invalidate(s: Store, assetId: string, reason: string): number {
  let n = s.run('update asset_versions set invalidated=1 where id=? and invalidated=0', assetId)
  for (const a of s.all('select id,reference_ids from asset_versions where invalidated=0')) if ((JSON.parse(a.reference_ids ?? '[]') as string[]).includes(assetId)) n += invalidate(s, a.id, reason)
  if (n) s.event('asset_invalidated', { assetId, reason })
  return n
}
const METHOD: Record<string, string> = {
  typography: 'deterministic', readability: 'deterministic', 'wrong aspect ratio': 'deterministic', color: 'deterministic', 'audio sync': 'deterministic', responsiveness: 'deterministic', 'safe area': 'deterministic', loudness: 'deterministic',
  artifact: 'localized-edit', 'product inconsistency': 'reference-edit', material: 'reference-edit', lighting: 'reference-edit', composition: 'regenerate-asset', narrative: 'regenerate-sequence',
}
export function correct(s: Store, assetId: string, deficiency: string): { method: string; attempt: number } | { blocked: string } {
  const method = METHOD[deficiency.toLowerCase()]
  if (!method) return { blocked: `No documented correction for "${deficiency}". Diagnose it first.` }
  const past = s.all('select * from correction_requests where asset_id=? order by attempt', assetId)
  if (past.length >= RETRY.corrections) return { blocked: 'Two corrections used. Change the method or revise the diagnosis.' }
  const attempt = past.length + 1
  s.insert('correction_requests', { id: id('cor'), asset_id: assetId, deficiency, method, attempt, status: 'open', created_at: now() })
  return { method, attempt }
}
