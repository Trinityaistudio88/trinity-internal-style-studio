// Real provider calls. Each one goes through authorize() first and none of them can fall back to a paid route.
import { start } from './run.ts'
import { mkdtempSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs'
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
export async function askClaude(s: Store, campaign: string | null, system: string, prompt: string, schema: Row, run: Exec = exec, opt: { model?: string; tools?: string; cwd?: string; dirs?: string[] } = {}) {
  authorize(s, 'claude-code', 'reason', campaign)
  const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--append-system-prompt', system, '--permission-mode', 'dontAsk', '--allowedTools', opt.tools ?? 'Read']
  if (opt.model) args.push('--model', opt.model)
  if (opt.dirs?.length) args.push('--add-dir', ...opt.dirs)
  const r = await run('claude', args, { cwd: opt.cwd ?? mkdtempSync(join(tmpdir(), 'tri-')), input: prompt, env: childEnv(['CLAUDE_CODE_OAUTH_TOKEN']), timeoutMs: 600_000 })
  let j: Row | null = null; try { j = JSON.parse(r.stdout) } catch { /* handled below */ }
  if (r.code || !j || j.is_error) {
    const m = String(j?.result ?? r.stderr ?? '').slice(0, 300)
    if (LIMIT.test(m)) { suspend(s, 'claude-code', 'allowance exhausted'); throw new AllowanceExhausted('Claude Pro limit reached. The job is kept.') }
    throw new Error('Claude run failed: ' + m)
  }
  for (const [k, u] of [['input_tokens', 'input tokens'], ['output_tokens', 'output tokens'], ['cache_read_input_tokens', 'cached tokens']]) if (j.usage?.[k] != null) record(s, campaign, 'claude-code', 'reason', j.usage[k], u, true)
  if (!j.structured_output) throw new Error('Claude returned no structured result')
  return j.structured_output as Row
}
export async function generateImage(s: Store, campaign: string, brief: { prompt: string; width: number; height: number; references?: string[] }, outDir: string, run: Exec = exec): Promise<{ file: string; provider: string }> {
  const r = route(s, 'image')
  if (!r) throw new NeedsHuman(`No image provider is verified. Make this image in ChatGPT or Gemini and upload it:\n${brief.prompt}`)
  if (!r.unattended) throw new NeedsHuman(`Make this image with ${r.provider.replace('human-', '')} and upload it:\n${brief.prompt}`)
  authorize(s, r.provider, 'image', campaign)
  const gemini = r.provider === 'gemini-image', refs = brief.references ?? [], ask = `Create exactly one image, ${brief.width}x${brief.height} aspect ratio, and save it as a PNG in the current folder. Make no variations. No text, letters, logos or watermarks.\n\n${brief.prompt}`
  const before = new Set(existsSync(outDir) ? readdirSync(outDir) : [])
  const args = ['exec', '--json', '--sandbox', 'workspace-write', '--skip-git-repo-check', ...(brief.references ?? []).flatMap((f) => ['--image', f]), '-']
  // Gemini's command line has no picture argument, so it is given the folders and the file names. It never skips its own permission checks.
  const x = gemini ? await run('agy', ['--sandbox', '--print-timeout', '14m', ...[...new Set([outDir, ...refs.map((f) => dirname(f))])].flatMap((d) => ['--add-dir', d]), '-p', `Use your image generation tool. ${ask}${refs.length ? `\n\nAttached reference pictures, in order. Open and use them:\n${refs.join('\n')}` : ''}`], { cwd: outDir, env: childEnv([]), timeoutMs: 900_000 })
    : await run('codex', args, { cwd: outDir, input: `$imagegen ${ask}`, env: childEnv(['CODEX_HOME']), timeoutMs: 900_000 })
  if (LIMIT.test(x.stderr) || (x.code && LIMIT.test(x.stdout))) { suspend(s, r.provider, 'allowance exhausted'); throw new AllowanceExhausted(`${gemini ? 'Google AI' : 'ChatGPT Plus'} image allowance reached. The job is kept.`) }
  const made = readdirSync(outDir).filter((f) => !before.has(f) && /\.(png|webp|jpe?g)$/i.test(f)).map((f) => join(outDir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  if (x.code || !made.length) throw new Error('Image tool produced no file: ' + x.stderr.slice(0, 300))
  record(s, campaign, r.provider, 'image', 1, 'image', true)
  return { file: made[0], provider: r.provider }
}
// Prepared for the day a budget is approved. It cannot run: authorize() refuses every billable provider at $0.
export async function openaiApiImage(s: Store, campaign: string, _prompt: string): Promise<never> { authorize(s, 'openai-api', 'image', campaign, 0.05); throw new SpendBlocked('OpenAI API adapter is disabled') }
export async function geminiApiImage(s: Store, campaign: string, _prompt: string): Promise<never> { authorize(s, 'gemini-api', 'image', campaign, 0.05); throw new SpendBlocked('Gemini API adapter is disabled') }
export const saveText = (f: string, t: string) => writeFileSync(f, t)
