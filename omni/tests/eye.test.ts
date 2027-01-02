// The plan critic, the motion inspector and the studio's memory. Claude is simulated, so tests use no allowance.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const D = mkdtempSync(join(tmpdir(), 'tri-eye-')); process.env.TRI_DATA = D; process.env.HOME = D
delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY
// A stand-in for Claude that answers from a list and writes down what it was asked.
const bin = join(D, 'bin'); mkdirSync(bin); writeFileSync(join(bin, 'package.json'), '{}')
writeFileSync(join(bin, 'claude'), `#!/usr/bin/env node
const fs=require('fs'),a=process.argv.slice(2),sys=a[a.indexOf('--append-system-prompt')+1],who=(sys.match(/TREATMENT CRITIC|MOTION INSPECTOR|TRINITY executive/)||['?'])[0],f=process.env.HOME+'/answers.json',l=JSON.parse(fs.readFileSync(f)),n=l[who].shift()
fs.appendFileSync(process.env.HOME+'/asked.log',JSON.stringify({who,sys,x:JSON.parse(fs.readFileSync(0,'utf8'))})+'\\n');fs.writeFileSync(f,JSON.stringify(l))
process.stdout.write(JSON.stringify(n==='limit'||n===undefined?{is_error:true,result:n?'usage limit reached':'no answer left for '+who}:{is_error:false,structured_output:n}));process.exit(n==='limit'||n===undefined?1:0)`); chmodSync(join(bin, 'claude'), 0o755); process.env.PATH = bin + ':' + process.env.PATH
const { Store } = await import('../src/db.ts'), { createCampaign } = await import('../src/director.ts'), { AllowanceExhausted, seedProviders, verify } = await import('../src/governance.ts'), { handlers, liveShots } = await import('../src/handlers.ts'), eye = await import('../src/eye.ts'), { register } = await import('../src/assets.ts'), { saveReview } = await import('../src/sentinel.ts')
const answers = (l: any) => { writeFileSync(join(D, 'answers.json'), JSON.stringify({ 'TREATMENT CRITIC': [], 'MOTION INSPECTOR': [], 'TRINITY executive': [], ...l })); writeFileSync(join(D, 'asked.log'), '') }
const asked = () => readFileSync(join(D, 'asked.log'), 'utf8').trim().split('\n').filter(Boolean).map((x) => JSON.parse(x))
const store = () => { const s = new Store(); seedProviders(s); verify(s, 'claude-code', 't'); verify(s, 'codex-image', 't'); return s }, ctx = (s: any) => ({ store: s, job: { attempts: 1 }, heartbeat() {} }) as any
const BRIEF = { subject: 'a glass honey jar', composition: 'centred', camera: '85mm', lighting: 'one lamp from above', materials: 'wet glass', palette: 'amber and black', aspect: '4:5', negative: 'CGI' }
const plan = (concept: string, more: any = {}) => ({ concept, direction: 'Quiet', hierarchy: 'One line', captions: {}, copy: [{ title: concept, body: 'x', images: ['jar'] }], assets: [{ key: 'jar', description: 'honey jar', synthetic: true }], images: { jar: BRIEF }, look: { light: 'window light from the left', lens: '85mm macro', grade: 'deep blacks', place: 'a slate table' }, ...more })
const post = (s: any, mode?: any) => createCampaign(s, 'A product post about honey', { format: 'product', mode }).campaign, current = (s: any, c: string) => JSON.parse(s.get('select plan from production_plans where campaign_id=? order by version desc', c).plan)
test('Plan: a weak idea is rewritten once before any picture is made, and every picture gets the same look', async () => {
  const s = store(), c = post(s); answers({ 'TRINITY executive': [plan('First idea'), plan('Better idea')], 'TREATMENT CRITIC': [{ score: 70, findings: ['The opening is only a sentence'] }] })
  await handlers.direct({ campaign: c }, ctx(s)); const l = asked(); assert.deepEqual(l.map((x) => x.who), ['TRINITY executive', 'TREATMENT CRITIC', 'TRINITY executive']); assert.deepEqual(l[2].x.problems, ['The opening is only a sentence']); assert.equal(l[2].x.previous.concept, 'First idea')
  const p = current(s, c); assert.equal(p.creative.concept, 'Better idea'); assert.equal(p.draft, undefined); const job = JSON.parse(s.get("select input from production_jobs where type='image'")!.input); assert.match(job.brief.look, /window light from the left; 85mm macro/)
})
test('Plan: a strong idea goes straight on, and the economical mode skips the critic', async () => {
  const s = store(), a = post(s); answers({ 'TRINITY executive': [plan('Strong'), plan('Quick')], 'TREATMENT CRITIC': [{ score: 93, findings: [] }] }); await handlers.direct({ campaign: a }, ctx(s)); assert.equal(asked().length, 2)
  await handlers.direct({ campaign: post(s, 'EFFICIENT') }, ctx(s)); assert.equal(asked().length, 3)
})
test('Plan: a limit during the check keeps the first plan, and a rewrite that breaks the rules is not used', async () => {
  const s = store(), c = post(s); answers({ 'TRINITY executive': [plan('Kept'), plan('Broken', { images: {} })], 'TREATMENT CRITIC': ['limit', { score: 80, findings: ['Too dark'] }] })
  await assert.rejects(handlers.direct({ campaign: c }, ctx(s)), AllowanceExhausted); s.run("update subscription_entitlements set suspended=0 where provider='claude-code'"); await handlers.direct({ campaign: c }, ctx(s))
  assert.deepEqual(asked().map((x) => x.who), ['TRINITY executive', 'TREATMENT CRITIC', 'TREATMENT CRITIC', 'TRINITY executive']); assert.equal(current(s, c).creative.concept, 'Kept')
})
test('Plan: a plan that breaks a rule is corrected with the exact problem instead of starting again', async () => {
  const s = store(), c = post(s, 'EFFICIENT'); answers({ 'TRINITY executive': [plan('No light', { images: { jar: { ...BRIEF, lighting: '' } } }), plan('Fixed')] }); await handlers.direct({ campaign: c }, ctx(s)); assert.match(asked()[1].x.problems.join(), /lacks lighting/); assert.equal(current(s, c).creative.concept, 'Fixed')
})
// A six second shot that was already paid for.
const shot = (s: any, c: string, color = 'red') => {
  const f = join(D, color + '.mp4'), pic = join(D, color + '.png'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${color}:s=108x192:d=2:r=12`, '-pix_fmt', 'yuv420p', f]); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${color}:s=108x192`, '-frames:v', '1', pic])
  const add = (key: string, kind: string, file: string, refs: string[] = []) => register(s, { key: `${c}/${key}`, campaign: c, kind, provider: 'x', file, prompt: 'p', references: refs, rights: 'own' } as any, join(D, 'media')); const p = add('jar', 'image', pic); return { p, m: add('motion/jar', 'motion', f, [p.id]) }
}
const SCENES = [{ start: 0, end: 5, images: ['jar'], motion: { prompt: 'x' } }], JOB = (c: string) => ({ campaign: c, image: 'jar', prompt: 'honey pours', camera: 'static' })
test('Live shots: an unchecked shot is never used, a good one is, and it is not bought again', async () => {
  const s = store(), c = post(s), { m } = shot(s, c); assert.equal(liveShots(s, c, SCENES)[0].live, undefined); answers({ 'MOTION INSPECTOR': ['limit', { score: 94, findings: [] }] })
  await assert.rejects(handlers.clip(JOB(c), ctx(s)), AllowanceExhausted); s.run("update subscription_entitlements set suspended=0 where provider='claude-code'")
  assert.deepEqual(await handlers.clip(JOB(c), ctx(s)), { asset: m.id }); assert.equal(asked()[1].x.sheets.length, 1); assert.equal(liveShots(s, c, SCENES)[0].live, m.location); assert.equal(s.get('select count(*) n from paid_calls')!.n, 0)
})
test('Live shots: a warped one is refused, the still picture stays, and after three refusals no more money goes there', async () => {
  const s = store(); for (const color of ['blue', 'green', 'white']) { const c = post(s); shot(s, c, color); answers({ 'MOTION INSPECTOR': [{ score: 60, findings: ['The lid melts at second 3'] }] }); assert.match((await handlers.clip(JOB(c), ctx(s)) as any).skipped, /still picture/); assert.equal(liveShots(s, c, SCENES)[0].live, undefined) }
  assert.equal(eye.clipsRest(s), true); assert.equal(eye.lessons(s).avoid[0].kind, 'Shapes that cannot exist'); s.run("update quality_reviews set created_at='2020-01-01'"); assert.equal(eye.clipsRest(s), false)
})
test('Memory: defects that come back reach the next plan, and pictures the owner approved lead the examples', async () => {
  const s = store(); assert.deepEqual(eye.eyeFor(s), {}); const add = (n: number, ok: boolean, findings: string[], approval = 'pending') => { s.insert('asset_versions', { id: 'a' + n, asset_key: 'k' + n, version: 1, kind: 'image', provider: 'x', prompt: 'prompt ' + n, reference_ids: [], params: {}, quality_status: ok ? 'passed' : 'failed', approval_status: approval, usage_rights: 'own', checksum: 'c' + n, location: '/x', usage_count: 0, tags: '', invalidated: !ok, created_at: 'x' }); saveReview(s, 'c' + n, 'creative', 'picture-inspector', [{ unit: 'picture', score: ok ? 95 + n : 60, findings }], true) }
  add(1, true, [], 'approved'); add(2, true, []); add(3, false, ['The jar looks like plastic']); add(4, false, ['Waxy CGI surface']); add(5, false, ['An extra spoon'])
  const e = eye.eyeFor(s).eye; assert.deepEqual(e.avoid.map((x: any) => [x.kind, x.times]), [['Looks like plastic or 3D', 2]]); assert.equal(e.worked[0].prompt, 'prompt 1')
  answers({ 'TRINITY executive': [plan('With memory')] }); await handlers.direct({ campaign: post(s, 'EFFICIENT') }, ctx(s)); assert.equal(asked()[0].x.eye.avoid[0].times, 2); assert.match(asked()[0].sys, /eye holds what this studio learned/)
})
