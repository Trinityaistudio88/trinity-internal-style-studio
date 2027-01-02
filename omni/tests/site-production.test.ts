// A whole cinematic website with the real builder and real checks. Claude, ChatGPT and LTX are simulated, so nothing is spent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHmac } from 'node:crypto'
const home = mkdtempSync(join(tmpdir(), 'tri-site-prod-')); Object.assign(process.env, { TRI_DATA: home, HOME: home, PATH: join(import.meta.dirname, 'bin') + ':' + process.env.PATH }); for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CODEX_API_KEY']) delete process.env[k]
const { Store } = await import('../src/db.ts'), { seedProviders, verify } = await import('../src/governance.ts'), { handlers } = await import('../src/handlers.ts'), { enqueue, runOne } = await import('../src/queue.ts'), { keysFrom, serveOne, spent, startPaid } = await import('../src/budget.ts'), { seedBrain } = await import('../src/brain.ts'), { gateway } = await import('../src/gateway.ts'), { askChange, pieces } = await import('../src/month.ts'), { uploadImage } = await import('../src/images.ts')
const make = (name: string) => { const s = new Store(join(home, name + '.db')); seedProviders(s); seedBrain(s); verify(s, 'claude-code', 'test'); verify(s, 'codex-image', 'test'); return s }
const drain = async (s: InstanceType<typeof Store>) => { const done: any[] = []; for (let j; (j = await runOne(s, handlers)); ) { done.push(j); if (!['done', 'queued'].includes(j.status)) break; s.run("update production_jobs set run_after=0 where status='queued'") } return done.map((j) => `${j.type} ${j.status}${j.error ? ' ' + j.error : ''}`) }
test('Cinematic website: planned, pictured, filmed, built, checked, previewed, downloaded and changed by itself', { timeout: 300_000 }, async () => {
  const s = make('a'), sent: any[] = [], mp4 = join(home, 'v.mp4'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=24:d=6', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', mp4])
  const K = keysFrom({ LTX_API_KEY: 'k' } as any), http = (async (u: any, r: any = {}) => { if (r.method === 'POST') { sent.push(JSON.parse(r.body)); return new Response(JSON.stringify({ id: 'j' + sent.length }), { status: 202 }) } return /googleapis/.test(String(u)) ? new Response(new Uint8Array(readFileSync(mp4))) : new Response(JSON.stringify({ status: 'completed', result: { video_url: 'https://storage.googleapis.com/v.mp4' } })) }) as typeof fetch
  clearInterval(startPaid(s, { LTX_API_KEY: 'k' } as any, home, 1e9, http)); const pay = setInterval(() => void serveOne(s, K, home, { http, pause: 1 }), 50)
  const pic = join(home, 'own.png'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=0x884422:s=900x700', '-frames:v', '1', pic]); const own = await uploadImage(s, home, 'Our shop.png', readFileSync(pic).toString('base64'))
  try {
    enqueue(s, 'produce', { instruction: 'Scroll website for a car detailing shop, bad-first-plan', format: 'website3d', images: [{ id: own.id, use: 'show' }], site: { business: 'Rosa Detailing', whatsapp: '+57 300 123 4567' } })
    const jobs = await drain(s); assert.deepEqual(jobs.filter((x) => !x.endsWith(' done')), []); assert.deepEqual(jobs.map((x) => x.split(' ')[0]).sort(), ['image', 'image', 'image', 'image', 'produce', 'render', 'review', 'siteclip', 'siteclip', 'siteclip', 'siteplan'])
    // Shots run from one picture to the next in landscape. Three were bought; the one the inspector refused became a dissolve.
    assert.equal(sent.length, 3); for (const b of sent) { assert.equal(b.resolution, '1920x1080'); assert.match(b.last_frame_uri, /^data:image\/jpeg/); assert.notEqual(b.last_frame_uri, b.image_uri); assert.equal(b.duration, 6) } assert.equal(spent(s), 2.34)
    assert.equal(s.get("select count(*) n from asset_versions where kind='motion' and quality_status='passed'")!.n, 2)
    // The first picture looks at the owner's photo, the others at the pictures before them.
    const refs = readFileSync(join(home, 'codex-calls.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).length); assert.deepEqual(refs, [1, 1, 2, 2])
    const p = pieces(s, s.get('select id from campaigns')!.id)[0]; assert.equal(p.state, 'finished', JSON.stringify(p.problems)); assert.equal(p.site, true); const html = () => readFileSync(join(home, 'work', p.id, 'site/index.html'), 'utf8')
    assert.match(html(), /wa\.me\/573001234567/); assert.match(html(), /Rosa Detailing/); assert.ok(!html().includes('An invented brand')); assert.match(html(), /photos\/1\.webp/)

    const owner = 'o'.repeat(32), g = gateway(s, { service: 's'.repeat(32), owner, web: join(import.meta.dirname, '../web'), data: home }); await new Promise<void>((r) => g.listen(0, '127.0.0.1', () => r())); const base = `http://127.0.0.1:${(g.address() as any).port}`, link = (t: string, c = p.id) => fetch(`${base}/api/site/link?campaign=${c}`, { headers: { authorization: 'Bearer ' + t } })
    try {
      assert.equal((await link('x')).status, 401); assert.equal((await link('s'.repeat(32))).status, 403); assert.equal((await link(owner, 'nothing')).status, 404)
      const l: any = await (await link(owner)).json(), a = await fetch(base + l.preview); assert.equal(a.status, 200); assert.match(a.headers.get('content-security-policy')!, /^sandbox allow-scripts allow-popups/); assert.ok(!/allow-same-origin/.test(a.headers.get('content-security-policy')!))
      const root = l.preview.replace('index.html', ''), sig = root.split('/')[4], fake = createHmac('sha256', 'guess').update('x').digest('hex')
      for (const u of [l.preview.replace(sig, fake), root.replace(/\/\d{10}\//, '/9999999999/') + 'index.html', root + '..%2f..%2fa.db', root + 'film/../../../a.db', root + 'secret.txt']) assert.equal((await fetch(base + u)).status >= 400, true, u)
      // Opened in a real browser: the sandboxed film still loads and plays.
      const { chromium } = await import('playwright-core'), b = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS_SHELL ?? '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' }); try { const t = await b.newPage(), bad: string[] = []; t.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()) }); t.on('pageerror', (e) => bad.push(e.message)); await t.goto(base + l.preview); await t.waitForFunction(() => document.documentElement.dataset.film === 'ready', null, { timeout: 30_000 }); assert.deepEqual(bad, []) } finally { await b.close() }
      const zip = join(home, 'w.zip'); writeFileSync(zip, Buffer.from(await (await fetch(base + l.download)).arrayBuffer())); const names = execFileSync('python3', ['-c', 'import zipfile,sys;print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', zip], { encoding: 'utf8' }); assert.match(names, /^index\.html$/m); assert.match(names, /^film\/w\/143\.webp$/m)
    } finally { g.close() }
    // A change request rebuilds the page and buys nothing.
    askChange(s, p.id, 'Say our price: $300'); assert.deepEqual(await drain(s), ['sitefix done', 'render done', 'review done']); assert.match(html(), /Your way, for \$300/); assert.equal(sent.length, 3)
  } finally { clearInterval(pay) }
})
