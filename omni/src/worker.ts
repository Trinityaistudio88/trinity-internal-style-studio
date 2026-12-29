import { join } from 'node:path'
import { Store } from './db.ts'
import { seedProviders } from './governance.ts'
import { handlers, DATA } from './handlers.ts'
import { runOne, wake } from './queue.ts'
const s = new Store(join(DATA, 'trinity.db')); seedProviders(s)
let stop = false; for (const g of ['SIGINT', 'SIGTERM'] as const) process.on(g, () => { stop = true })
console.log('worker ready')
while (!stop) { wake(s); const j = await runOne(s, handlers).catch((e) => { console.error(e); return null }); if (j) console.log(j.type, j.id, j.status, j.error ?? ''); else await new Promise((r) => setTimeout(r, 2000)) }
