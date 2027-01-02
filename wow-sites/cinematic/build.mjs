// Builds index.html: one file with the gallery, the editor, the fonts and the 3D. Run: npm install && npm run build
import { build } from 'esbuild'
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
const here = (p) => new URL(p, import.meta.url)
const js = (await build({ entryPoints: [here('src/app.js').pathname], bundle: true, minify: true, format: 'iife', write: false, nodePaths: [here('node_modules').pathname] })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const mods = here('node_modules').pathname
const face = (name, pkg, w) => `@font-face{font-family:"${name}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(`${mods}/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`).toString('base64')}) format("woff2")}`
const fonts = [['Cormorant Garamond', 'cormorant-garamond', 700], ['Fraunces', 'fraunces', 700], ['Syne', 'syne', 700], ['Bebas Neue', 'bebas-neue', 400], ['Manrope', 'manrope', 400], ['Manrope', 'manrope', 700]].map((f) => face(...f)).join('')
const thumbs = existsSync(here('thumbs')) ? Object.fromEntries(readdirSync(here('thumbs')).map((f) => [f.replace('.jpg', ''), 'data:image/jpeg;base64,' + readFileSync(here('thumbs/' + f)).toString('base64')])) : {}
const css = fonts + readFileSync(here('src/style.css'), 'utf8')
writeFileSync(here('index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cinematic 3D templates</title><meta name="claude:search" content="A gallery of eight cinematic 3D website templates for different kinds of business. Open one, click the words to change them, change colours and fonts, add your own photos and download the finished website."><style id="css">${css}</style></head><body><div id="app"></div><script>window.THUMBS=${JSON.stringify(thumbs)}</script><script id="engine">${js}</script></body></html>`)
console.log('index.html', Math.round(readFileSync(here('index.html')).length / 1024), 'KB')
