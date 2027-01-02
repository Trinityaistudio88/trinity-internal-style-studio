// The only place that starts other programs. Each one has a time limit, and at the limit it is really gone, with everything it started.
import { spawn, spawnSync } from 'node:child_process'
const MIN = 60_000, said = (ms: number) => (ms >= MIN ? `${Math.round(ms / MIN)} minutes` : `${+(ms / 1000).toFixed(1)} seconds`)
type Limits = { cwd?: string; env?: Record<string, string | undefined>; input?: string; timeoutMs: number; quietMs?: number; graceMs?: number; onOutput?: () => void; keep?: number }
export type Ended = { code: number; stdout: string; stderr: string; stopped: string | null }
const live = new Set<number>(), kill = (pid: number, how: NodeJS.Signals) => { try { process.kill(-pid, how) } catch { /* it has already ended */ } }
process.on('exit', () => { for (const p of live) kill(p, 'SIGKILL') })
// Long programs. Asked to stop first, killed after a short grace. The answer never waits for a leftover that keeps the output open.
export const start = (cmd: string, args: string[], o: Limits) => new Promise<Ended>((ok, no) => {
  const c = spawn(cmd, args, { cwd: o.cwd, env: o.env as NodeJS.ProcessEnv, stdio: ['pipe', 'pipe', 'pipe'], detached: true }), keep = o.keep ?? 5e7; let stdout = '', stderr = '', stopped: string | null = null, last: NodeJS.Timeout | undefined, quiet: NodeJS.Timeout | undefined
  const end = (code: number) => { clearTimeout(total); clearTimeout(quiet); clearTimeout(last); if (c.pid) live.delete(c.pid); ok({ code, stdout, stderr: stopped ? `${stderr}\n${stopped}`.trim() : stderr, stopped }) }
  const stop = (why: string) => { if (stopped || !c.pid) return; stopped = `${cmd} was stopped: ${why}`; kill(c.pid, 'SIGTERM'); last = setTimeout(() => { kill(c.pid!, 'SIGKILL'); end(124) }, o.graceMs ?? 5000) }
  const total = setTimeout(() => stop(`it took longer than ${said(o.timeoutMs)}`), o.timeoutMs), listen = () => { clearTimeout(quiet); if (o.quietMs) quiet = setTimeout(() => stop(`it gave no sign of life for ${said(o.quietMs!)}`), o.quietMs) }
  if (c.pid) live.add(c.pid); listen()
  c.stdout.on('data', (d) => { stdout = (stdout + d).slice(-keep); listen(); o.onOutput?.() }); c.stderr.on('data', (d) => { stderr = (stderr + d).slice(-keep); listen(); o.onOutput?.() })
  c.stdin.on('error', () => {}) // a program that ends early closes its input
  c.on('error', (e) => { clearTimeout(total); clearTimeout(quiet); no(e) }); c.on('close', (code) => { if (!stopped) end(code ?? 1) })
  c.stdin.end(o.input ?? '')
})
// The same, for work where a failure is an error with the program's last words.
export async function program(cmd: string, args: string[], o: Limits) { const r = await start(cmd, args, { keep: 1500, ...o }); if (r.code || r.stopped) throw new Error(r.stopped ?? ((r.stderr + r.stdout).trim().split('\n').slice(-3).join(' ') || `${cmd} ended with code ${r.code}`)); return r }
// Short helpers that answer at once, such as ffprobe. One minute unless more is asked for.
export function capture(cmd: string, args: string[], o?: { timeout?: number; env?: NodeJS.ProcessEnv; errors?: boolean }): string
export function capture(cmd: string, args: string[], o: { timeout?: number; raw: true }): Buffer
export function capture(cmd: string, args: string[], o: { timeout?: number; env?: NodeJS.ProcessEnv; errors?: boolean; raw?: boolean } = {}): string | Buffer {
  const timeout = o.timeout ?? MIN, r = spawnSync(cmd, args, { env: o.env, timeout, killSignal: 'SIGKILL', maxBuffer: 1e8 })
  if ((r.error as NodeJS.ErrnoException)?.code === 'ETIMEDOUT') throw new Error(`${cmd} took longer than ${said(timeout)} and was stopped`)
  if (r.error) throw r.error
  if (r.status) throw new Error(`${cmd} failed: ${r.stderr.toString().trim().slice(-600)}`)
  return o.raw ? r.stdout : (o.errors ? r.stderr : r.stdout).toString()
}
// Work inside a library, such as a render. It must report progress within the limit, or it is given up and its stop is called.
export async function limited<T>(what: string, quietMs: number, work: (beat: () => void) => Promise<T>, stop: () => unknown = () => {}): Promise<T> {
  let over = false, t: NodeJS.Timeout | undefined, give: (e: Error) => void = () => {}
  const beat = () => { clearTimeout(t); if (over) return; t = setTimeout(() => { give(new Error(`${what} made no progress for ${said(quietMs)} and was stopped`)); void Promise.resolve().then(stop).catch(() => {}) }, quietMs) }
  const late = new Promise<never>((_, no) => { give = no }); beat()
  try { return await Promise.race([work(beat), late]) } finally { over = true; clearTimeout(t) }
}
