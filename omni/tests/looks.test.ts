import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
const root = mkdtempSync(join(tmpdir(), 'looks-')); process.env.TRI_DATA ??= root
const { LOOKS, askedLook, finish, lookRules } = await import('../src/looks.ts'), { optimizePrompt } = await import('../src/director.ts'), { cutProblems } = await import('../src/images.ts')
const svg = async (n: string, inner: string) => { const f = join(root, n + '.png'); await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000">${inner}</svg>`)).png().toFile(f); return f }
test('Looks: every picture gets its studio set, its frame and the same finish', () => {
  for (const [k, l] of Object.entries(LOOKS)) { const t = finish({ look: k }, 1080, 1350); assert.ok(t.includes(l.set) && t.includes(l.light) && /real photograph/.test(t)); assert.ok(optimizePrompt({ subject: l.set, setting: l.light, palette: l.palette }).problems.length === 0, k) }
  assert.match(finish({}, 1080, 1920), /Tall frame/); assert.match(finish({}, 1920, 1080), /Wide frame/); assert.match(finish({}, 1080, 1350), /Feed frame/)
  const cut = finish({ look: 'clear-water' }, 1080, 1350, true); assert.match(cut, /neutral grey/); assert.ok(!cut.includes(LOOKS['clear-water'].set), 'a cut-out has no scene')
  assert.ok(!/look:/.test(optimizePrompt({ subject: 'a jar', look: 'clear-water' }).prompt)); assert.match(optimizePrompt({ subject: 'a jar', look: 'space' }).problems.join(), /look must be one of/)
})
test('Looks: the owner can name one, and otherwise the feed keeps changing', () => {
  assert.equal(askedLook('A post for my serum in the Clear Water look'), 'clear-water'); assert.equal(askedLook('Bottles of clear water'), undefined)
  assert.match(lookRules('post in the sunlit stone style', ['dark-studio']), /owner asked for sunlit-stone/); assert.match(lookRules('a post', ['dark-studio']), /last pieces used dark-studio/)
})
test('Looks: a picture that cannot be cut out is found before it is used', async () => {
  assert.deepEqual(await cutProblems(await svg('good', '<rect width="800" height="1000" fill="#c8c8c8"/><rect x="250" y="200" width="300" height="600" rx="30" fill="#f3efe4"/>')), [])
  assert.match((await cutProblems(await svg('edge', '<rect width="800" height="1000" fill="#c8c8c8"/><rect x="0" y="480" width="800" height="60" fill="#204030"/>'))).join(), /touches the edge|no plain background/)
  assert.match((await cutProblems(await svg('busy', '<rect width="400" height="1000" fill="#fff"/><rect x="400" width="400" height="1000" fill="#111"/>'))).join(), /no plain background.*flat even grey/)
})
