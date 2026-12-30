import { join } from 'node:path'
import { Store } from './db.ts'
import { seedProviders } from './governance.ts'
import { handlers, DATA } from './handlers.ts'
import { runOne, wake } from './queue.ts'
import { control, seedBrain, tick } from './brain.ts'
const s = new Store(join(DATA, 'trinity.db')); seedProviders(s); seedBrain(s)
let stop = false; for (const g of ['SIGINT', 'SIGTERM'] as const) process.on(g, () => { stop = true })
console.log('worker ready')
let beat = 0
while (!stop) {
  wake(s)
  if (Date.now() - beat > 60_000) { beat = Date.now(); try { const x = tick(s); if (x?.started || x?.plan) console.log('autopilot', JSON.stringify(x)) } catch (e) { console.error(e) } }
  if (control(s).production !== 'on') { await new Promise((r) => setTimeout(r, 2000)); continue }
  const j = await runOne(s, handlers).catch((e) => { console.error(e); return null }); if (j) console.log(j.type, j.id, j.status, j.error ?? ''); else await new Promise((r) => setTimeout(r, 2000)) }
