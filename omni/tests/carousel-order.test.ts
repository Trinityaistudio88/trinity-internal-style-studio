import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Store, id, now } from '../src/db.ts'
import { createCampaign } from '../src/director.ts'
import { prepare } from '../src/publishing.ts'
test('Publishing: a ten-slide carousel goes out in slide order, with slide 10 last', () => {
  const s = new Store(), c = createCampaign(s, '10-slide carousel about agents', { platforms: ['instagram'], publishAt: '2027-03-01T14:00:00.000Z' }).campaign
  s.insert('platform_destinations', { id: id('dst'), platform: 'instagram', account_id: 'acc1', label: 'IG', verified_at: now() })
  for (let n = 1; n <= 10; n++) s.insert('asset_versions', { id: id('ast'), asset_key: `${c}/carousel/${n}`, version: 1, campaign_id: c, kind: 'slide', provider: 'renderer', width: 1080, height: 1350, quality_status: 'passed', approval_status: 'pending', usage_rights: 'own', checksum: 'slide' + n, location: '/none', usage_count: 0, invalidated: false, created_at: now() })
  const { publications: [p] } = prepare(s, c, { base: 'https://studio.test', secret: 'm'.repeat(32) })
  assert.deepEqual(p.media.map((m) => m.checksum), Array.from({ length: 10 }, (_, i) => 'slide' + (i + 1)))
})
