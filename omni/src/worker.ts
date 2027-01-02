import { join } from 'node:path'
import { Store } from './db.ts'
import { seedProviders } from './governance.ts'
import { handlers, DATA } from './handlers.ts'
import { runOne, wake } from './queue.ts'
import { control, seedBrain, tick } from './brain.ts'
import { openToon, tick as toonTick, toonWake } from './toon/studio.ts'
import { toonHandlers } from './toon/make.ts'
const s = new Store(join(DATA, 'trinity.db')); seedProviders(s); seedBrain(s)
const t = openToon(DATA), toon = toonHandlers(s, DATA)
let stop = false; for (const g of ['SIGINT', 'SIGTERM'] as const) process.on(g, () => { stop = true })
console.log('worker ready')
let beat = 0
while (!stop) {
  wake(s); toonWake(s, t)
  if (Date.now() - beat > 60_000) { beat = Date.now(); try { const x = tick(s); if (x?.started || x?.plan) console.log('autopilot', JSON.stringify(x)) } catch (e) { console.error(e) }
    try { const x = toonTick(s, t); if (x?.started || x?.planned) console.log('animation', JSON.stringify(x)) } catch (e) { console.error(e) } }
  // One job of each studio in turn. They share one ChatGPT sign-in, which can only do one thing at a time.
  let did = false
  for (const [db, work] of [[s, handlers], [t, toon]] as const) if (!stop && control(db).production === 'on') { const j = await runOne(db, work).catch((e) => { console.error(e); return null }); if (j) { did = true; console.log(j.type, j.id, j.status, j.error ?? '') } }
  if (!did) await new Promise((r) => setTimeout(r, 2000)) }
