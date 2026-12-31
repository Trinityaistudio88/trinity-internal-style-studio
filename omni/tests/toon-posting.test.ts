// When an animated video may go out.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { control } from '../src/brain.ts'
import { currentBatch } from '../src/month.ts'
import { runApproved } from '../src/publishing.ts'
import * as T from '../src/toon/studio.ts'
import { make, model, studio, yes } from './toon-kit.ts'
test('Animation: nothing posts before five yeses; the sixth posts by itself, a failed one never does', async () => {
  let bad = false; const x = await studio({ final: () => (bad ? { clean: false, findings: ['A third arm at second 4'] } : {}) }), { t, main, G } = x; model(t); await T.claim(main, t, G, { instagram: 'ig-toon', youtube: 'yt-toon' }); yes(t, 4)
  const [a, b] = await make(x, 2); console.log('WHY', JSON.stringify(T.view(main, t).episodes.map((e) => [e.status, e.why, e.title]))); if (T.status(t, a) !== 'READY') console.log('WHY', T.view(main, t).episodes.map((e) => [e.status, e.why])); assert.equal(T.status(t, a), 'READY'); await runApproved(t, G); assert.equal(G.posts.length, 0)
  assert.throws(() => T.approveEpisode(t, a, 'wrong'), /changed/); T.approveEpisode(t, a, currentBatch(t, a)!.batch); await runApproved(t, G); await runApproved(t, G); assert.equal(G.posts.length, 2)
  assert.match(G.posts[0].summary, /Made with AI/); assert.deepEqual(new Set(G.posts.map((p) => p.accountIds[0])), new Set(['ig-toon', 'yt-toon'])); assert.equal(G.posts.find((p) => p.youtubePostDetails)!.youtubePostDetails.title, 'She ate the pepper')
  assert.equal(T.autoOn(t), true); assert.equal(T.status(t, b), 'READY') // it was already waiting, so it keeps waiting
  const [c] = await make(x); assert.equal(T.status(t, c), 'AUTO_OK'); await runApproved(t, G); assert.equal(G.posts.length, 4)
  bad = true; const [d] = await make(x); assert.equal(T.status(t, d), 'HELD'); await runApproved(t, G); assert.equal(G.posts.length, 4); assert.match(T.view(main, t).episodes.find((e) => e.id === d)!.why, /third arm/)
  assert.throws(() => T.approveEpisode(t, d, currentBatch(t, d)!.batch), /did not pass/); T.approveEpisode(t, d, currentBatch(t, d)!.batch, true); await runApproved(t, G); assert.equal(G.posts.length, 6)
  bad = false; T.setSettings(t, { askMe: true }); const [e] = await make(x); console.log('WHY2', JSON.stringify(T.view(main, t).episodes.slice(0, 3).map((q) => [q.status, q.why, q.video])), JSON.stringify(t.all("select checksum,quality_status from asset_versions where kind='video'"))); assert.equal(T.status(t, e), 'READY')
  T.setSettings(t, { askMe: false }); T.stop(t); const y = T.newEpisode(t, { title: 'S', gag: 's' }, { model: 'ltx-2-3-fast' }); assert.equal(control(t).production, 'paused'); assert.equal(control(main).production, 'on'); T.drop(t, y)
  assert.throws(() => T.approveEpisode(t, e, currentBatch(t, e)!.batch), /stopped/)
})
