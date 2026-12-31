// A complete website plan that follows every rule. The simulated Claude gives the same one.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
export const goodSite = (): any => JSON.parse(readFileSync(join(import.meta.dirname, 'bin/site-plan.json'), 'utf8'))
