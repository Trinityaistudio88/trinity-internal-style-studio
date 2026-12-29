import { DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { ddl, TABLES } from './schema.ts'
export type Row = Record<string, any>
export const id = (p: string) => `${p}_${randomUUID().slice(0, 13)}`
export const now = () => new Date().toISOString()
export const sha = (v: string | Uint8Array) => createHash('sha256').update(v).digest('hex')
export const stable = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable((v as Row)[k])).join(',')}}`
  : JSON.stringify(v ?? null)
const enc = (v: unknown) => v === undefined ? null : typeof v === 'boolean' ? Number(v) : v !== null && typeof v === 'object' ? JSON.stringify(v) : (v as any)
const table = (t: string) => { if (!TABLES.includes(t)) throw new Error('unknown table ' + t); return t }
export class Store {
  db: DatabaseSync
  constructor(path = ':memory:') {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    this.db.exec('pragma journal_mode=wal; pragma foreign_keys=on; pragma busy_timeout=5000;')
    this.db.exec(ddl('sqlite'))
  }
  all(sql: string, ...a: any[]): Row[] { return this.db.prepare(sql).all(...a.map(enc)) as Row[] }
  get(sql: string, ...a: any[]): Row | undefined { return this.db.prepare(sql).get(...a.map(enc)) as Row | undefined }
  run(sql: string, ...a: any[]) { return Number(this.db.prepare(sql).run(...a.map(enc)).changes) }
  insert(t: string, r: Row): Row {
    const k = Object.keys(r)
    this.db.prepare(`insert into ${table(t)} (${k.join(',')}) values (${k.map(() => '?').join(',')})`).run(...k.map((c) => enc(r[c])))
    return r
  }
  tx<T>(f: () => T): T {
    this.db.exec('begin immediate')
    try { const r = f(); this.db.exec('commit'); return r } catch (e) { this.db.exec('rollback'); throw e }
  }
  event(kind: string, detail: Row) { this.insert('system_events', { id: id('evt'), kind, detail, created_at: now() }) }
}
