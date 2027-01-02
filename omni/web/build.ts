// Joins web/src into one page: node web/build.ts. With --demo it writes a preview that uses sample data and no server.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const r = (f: string) => readFileSync(join(import.meta.dirname, 'src', f), 'utf8'), demo = process.argv.includes('--demo'), out = demo ? process.argv.at(-1)! : import.meta.dirname
const head = () => `@font-face{font-family:TriHead;font-weight:800;src:url(data:font/woff2;base64,${readFileSync(join(import.meta.dirname, '../workers/remotion/fonts/archivo-latin-800-normal.woff2')).toString('base64')})}\n`
const js = [...(demo ? [r('demo.js')] : []), r('base.js'), ...(demo ? ['tok="demo"'] : []), r('pages.js'), r('studio.js'), r('app.js')].join('\n')
const about = demo ? '<meta name="claude:search" content="Preview of a content studio: paste prompts, choose reel, carousel, post, ad or website, plan a month on a calendar, and approve finished pieces. Black, white and orange. Uses sample data.">' : ''
mkdirSync(out, { recursive: true })
// The animation page is its own file: the same look as the main page, its own script and styles. Demo has no animation page.
if (!demo) writeFileSync(join(out, 'animation.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Animation studio</title><style>${head()}${r('fonts.css')}\n${r('style.css')}\n${readFileSync(join(import.meta.dirname, 'src', 'toon.css'), 'utf8')}</style></head><body><div id="root"></div><div id="msg" role="status"></div><script>\n${[r('base.js'), r('toon.js')].join('\n')}\n</script></body></html>\n`)
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trinity Omni studio</title>${about}<style>${head()}${r('fonts.css')}\n${r('style.css')}</style></head><body><div id="root"></div><div id="msg" role="status"></div><script>\n${js}\n</script></body></html>\n`)
