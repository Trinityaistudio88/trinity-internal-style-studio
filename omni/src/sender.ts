// Sends approved posts by itself, day and night, from the server. It cannot approve anything: only the owner's yes on the exact batch does that.
import { now, type Store } from './db.ts'
import { publishAlertOnce, runApproved, verifyPublished, type Ghl } from './publishing.ts'
export const EVERY = 2 * 60_000, RETRY = 15 * 60_000, CHECK = 30 * 60_000
// A restart in the middle of a send leaves no answer. The post may be in GoHighLevel, so it is shown to the owner and never sent again blindly.
export function recoverSends(s: Store) {
  const error = 'The studio restarted while sending this. Look in GoHighLevel before sending it again.', left = s.all("select id from publication_jobs where status='SUBMITTING'")
  for (const p of left) { s.run("update publication_jobs set status='UNCERTAIN',error=? where id=?", error, p.id); s.event('publish_alert', { id: p.id, status: 'UNCERTAIN', error }) }
  return left.length
}
export function sender(s: Store, ghl: Ghl) {
  let busy = false, checked = 0
  return async (t = Date.now()) => {
    if (busy) return null
    busy = true
    try {
      const sent = await runApproved(s, ghl, RETRY); let live: Awaited<ReturnType<typeof verifyPublished>> = []
      if (t - checked >= CHECK) { checked = t; try { live = await verifyPublished(s, ghl, true) } catch (e: any) { publishAlertOnce(s, e.message) } }
      return { sent, live }
    } finally { busy = false }
  }
}
export function startSender(s: Store, ghl: Ghl) {
  const lost = recoverSends(s); if (lost) console.log('sends to look at after the restart:', lost)
  const send = sender(s, ghl), go = () => send().then((r) => { for (const x of [...(r?.sent ?? []), ...(r?.live ?? [])]) console.log(now(), 'post', x.id ?? x.batch ?? '', x.platform ?? '', x.status ?? '', x.error ?? '') }, (e) => console.error('sending: ' + e.message))
  void go(); return setInterval(go, EVERY)
}
