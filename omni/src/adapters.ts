// Real provider calls. Subscriptions go through authorize() first; a paid fallback runs only through budget.ts, inside the owner's monthly limit.
import { start } from './run.ts'
import { ask, helpers, takeFile, unusable, usable } from './budget.ts'
import { mkdirSync, mkdtempSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { Store, type Row } from './db.ts'
import { authorize, record, route, suspend, AllowanceExhausted, SpendBlocked } from './governance.ts'
import { NeedsHuman } from './queue.ts'
export type Exec = (cmd: string, args: string[], o: { cwd: string; input?: string; env: Record<string, string | undefined>; timeoutMs: number; graceMs?: number }) => Promise<{ code: number; stdout: string; stderr: string }>
export const exec: Exec = start
// Only what the child needs. API keys never reach a subscription tool.
const childEnv = (extra: string[]) => Object.fromEntries(['PATH', 'HOME', 'LANG', 'HTTPS_PROXY', 'NODE_EXTRA_CA_CERTS', ...extra].map((k) => [k, process.env[k]]))
const LIMIT = /RESOURCE_EXHAUSTED|\b429\b|usage limit|rate.?limit|limit reached|quota|too many requests/i
export async function askClaude(s: Store, campaign: string | null, system: string, prompt: string, schema: Row, run: Exec = exec, opt: { model?: string; tools?: string; cwd?: string; dirs?: string[]; task?: string; backup?: boolean } = {}): Promise<Row> {
  try { return await claude(s, campaign, system, prompt, schema, run, opt) } catch (e) {
    if (!(e instanceof AllowanceExhausted) || !opt.backup || system.length + prompt.length > 24_000) throw e
    // Only small text jobs without files may leave for a paid service, and only while Claude rests.
    // The manager tries the best value first and at most three different models.
    for (const h of helpers(s, system.length + prompt.length, opt.task).slice(0, 3)) { const input = { model: h.model, system, prompt, schema: JSON.stringify(schema) }, a = (await ask(s, h.provider, campaign, input))?.answer; if (a && fits(a, schema)) { s.event('backup_text', { provider: h.provider, model: h.model, task: opt.task }); return a } if (a) unusable(s, h.provider, input) }
    throw e
  }
}
// A paid answer has to have the exact shape that was asked for.
export function fits(v: any, k: Row): boolean {
  if (k.enum) return k.enum.includes(v)
  if (k.type === 'object') return !!v && typeof v === 'object' && !Array.isArray(v) && (k.required ?? []).every((n: string) => n in v) && Object.entries(k.properties ?? {}).every(([n, x]) => !(n in v) || fits(v[n], x as Row))
  if (k.type === 'array') return Array.isArray(v) && v.every((x) => fits(x, k.items ?? {}))
  return !k.type || (k.type === 'integer' ? Number.isInteger(v) : typeof v === k.type)
}
async function claude(s: Store, campaign: string | null, system: string, prompt: string, schema: Row, run: Exec, opt: { model?: string; tools?: string; cwd?: string; dirs?: string[]; task?: string }) {
  const task = opt.task ?? 'other'; authorize(s, 'claude-code', task, campaign)
  const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--append-system-prompt', system, '--permission-mode', 'dontAsk', '--allowedTools', opt.tools ?? 'Read',
    // Only the tools this job uses are loaded. Measured on 2026-12-31: about 10,000 tokens of overhead a call instead of 43,000.
    '--tools', opt.tools ?? 'Read', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '']
  if (opt.model) args.push('--model', opt.model)
  if (opt.dirs?.length) args.push('--add-dir', ...opt.dirs)
  const r = await run('claude', args, { cwd: opt.cwd ?? mkdtempSync(join(tmpdir(), 'tri-')), input: prompt, env: childEnv(['CLAUDE_CODE_OAUTH_TOKEN']), timeoutMs: 600_000 })
  let j: Row | null = null; try { j = JSON.parse(r.stdout) } catch { /* handled below */ }
  if (r.code || !j || j.is_error) {
    const m = String(j?.result ?? r.stderr ?? '').slice(0, 300)
    if (LIMIT.test(m)) { suspend(s, 'claude-code', 'allowance exhausted'); throw new AllowanceExhausted('Claude Pro limit reached. The job is kept.') }
    throw new Error('Claude run failed: ' + m)
  }
  for (const [k, u] of [['input_tokens', 'input tokens'], ['output_tokens', 'output tokens'], ['cache_creation_input_tokens', 'new cached tokens'], ['cache_read_input_tokens', 'cached tokens']]) if (j.usage?.[k] != null) record(s, campaign, 'claude-code', task, j.usage[k], u, true)
  if (!j.structured_output) throw new Error('Claude returned no structured result')
  return j.structured_output as Row
}
export async function generateImage(s: Store, campaign: string, brief: { prompt: string; width: number; height: number; references?: string[] }, outDir: string, run: Exec = exec): Promise<{ file: string; provider: string }> {
  const RULE = 'Make no variations. No text, letters, logos or watermarks.', r = route(s, 'image')
  // Gemini steps in only while a signed-in ChatGPT is resting. A missing sign-in is something to fix, not a reason to spend.
  const backup = async () => { if (!usable(s, 'gemini-api') || !s.get("select id from subscription_entitlements where provider='codex-image' and verified=1 and suspended=1")) return null; const g = await ask(s, 'gemini-api', campaign, { prompt: `Create exactly one image. ${RULE}\n\n${brief.prompt}`, width: brief.width, height: brief.height, references: brief.references ?? [] }); if (!g?.file) return null; mkdirSync(outDir, { recursive: true }); return { file: takeFile(g, outDir), provider: 'gemini-api' } }
  if (!r?.unattended) { const g = await backup(); if (g) return g }
  if (!r) throw new NeedsHuman(`No image provider is verified. Make this image in ChatGPT or Gemini and upload it:\n${brief.prompt}`)
  if (!r.unattended) throw new NeedsHuman(`Make this image with ${r.provider.replace('human-', '')} and upload it:\n${brief.prompt}`)
  authorize(s, r.provider, 'image', campaign)
  const gemini = r.provider === 'gemini-image', refs = brief.references ?? [], promptText = `Create exactly one image, ${brief.width}x${brief.height} aspect ratio, and save it as a PNG in the current folder. ${RULE}\n\n${brief.prompt}`
  const before = new Set(existsSync(outDir) ? readdirSync(outDir) : [])
  const args = ['exec', '--json', '--sandbox', 'workspace-write', '--skip-git-repo-check', ...(brief.references ?? []).flatMap((f) => ['--image', f]), '-']
  // Gemini's command line has no picture argument, so it is given the folders and the file names. It never skips its own permission checks.
  const x = gemini ? await run('agy', ['--sandbox', '--print-timeout', '14m', ...[...new Set([outDir, ...refs.map((f) => dirname(f))])].flatMap((d) => ['--add-dir', d]), '-p', `Use your image generation tool. ${promptText}${refs.length ? `\n\nAttached reference pictures, in order. Open and use them:\n${refs.join('\n')}` : ''}`], { cwd: outDir, env: childEnv([]), timeoutMs: 900_000 })
    : await run('codex', args, { cwd: outDir, input: `$imagegen ${promptText}`, env: childEnv(['CODEX_HOME']), timeoutMs: 900_000 })
  if (LIMIT.test(x.stderr) || (x.code && LIMIT.test(x.stdout))) { suspend(s, r.provider, 'allowance exhausted'); const g = await backup(); if (g) return g; throw new AllowanceExhausted(`${gemini ? 'Google AI' : 'ChatGPT Plus'} image allowance reached. The job is kept.`) }
  const made = readdirSync(outDir).filter((f) => !before.has(f) && /\.(png|webp|jpe?g)$/i.test(f)).map((f) => join(outDir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  if (x.code || !made.length) throw new Error('Image tool produced no file: ' + x.stderr.slice(0, 300))
  record(s, campaign, r.provider, 'image', 1, 'image', true)
  return { file: made[0], provider: r.provider }
}
// Switched off: OpenAI's paid service is not one of the four the owner allowed.
export async function openaiApiImage(s: Store, campaign: string, _prompt: string): Promise<never> { authorize(s, 'openai-api', 'image', campaign, 0.05); throw new SpendBlocked('OpenAI API adapter is disabled') }
export const saveText = (f: string, t: string) => writeFileSync(f, t)
