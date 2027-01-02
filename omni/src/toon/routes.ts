// The doors of the animation studio. Everything that changes something is for the owner only; anyone with the service key may stop it.
import type { Store, Row } from '../db.ts'
import { setControl } from '../brain.ts'
import { uploadImage } from '../images.ts'
import type { Ghl } from '../publishing.ts'
import { requeue } from '../queue.ts'
import { accounts, addViews, approveEpisode, choose, claim, drop, remake, removeCharacter, saveCharacter, setSettings, setTogether, start, startTest, stop, toonDir, view } from './studio.ts'
export function toonRoutes(main: Store, t: Store, o: { data: string; ghl: () => Ghl }): Record<string, { owner?: boolean; run: (a: Row, u: URL) => unknown }> {
  const mine = (run: (a: Row) => unknown) => ({ owner: true, run })
  return {
    'GET /api/toon': { run: () => view(main, t) },
    'POST /api/toon/stop': { run: () => stop(t) },
    'POST /api/toon/start': mine(() => start(t)),
    'POST /api/toon/autopilot': mine((a) => { if (typeof a.on !== 'boolean') throw new Error('Say on or off'); return setControl(t, { autopilot: a.on }) }),
    'POST /api/toon/settings': mine((a) => setSettings(t, a)),
    'POST /api/toon/pictures': mine((a) => uploadImage(t, toonDir(o.data), a.name, a.base64)),
    'POST /api/toon/cast': mine((a) => saveCharacter(t, a)),
    'POST /api/toon/cast/remove': mine((a) => removeCharacter(t, a.id)),
    'POST /api/toon/together': mine((a) => setTogether(t, a.image ?? null)),
    'POST /api/toon/test': mine(() => startTest(main, t)),
    'POST /api/toon/choose': mine((a) => choose(t, String(a.id))),
    'POST /api/toon/approve': mine((a) => approveEpisode(t, String(a.id), String(a.batch), a.anyway === true)),
    'POST /api/toon/remake': mine((a) => remake(t, String(a.id))),
    'POST /api/toon/drop': mine((a) => drop(t, String(a.id))),
    'POST /api/toon/retry': mine((a) => ({ changed: requeue(t, a.id) })),
    'POST /api/toon/views': mine((a) => addViews(t, a)),
    'GET /api/toon/accounts': mine(() => accounts(main, t, o.ghl())),
    'POST /api/toon/accounts': mine((a) => claim(main, t, o.ghl(), a)),
  }
}
